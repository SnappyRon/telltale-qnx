import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  fetchHistory,
  fetchLedger,
  fetchState,
  sendControl,
  verifyLedger,
} from './api';
import { DriverView } from './components/DriverView';
import { type DashboardView, TopBar } from './components/TopBar';
import {
  type XrayCrashInfo,
  type XrayDisclosurePulse,
  type XrayRestartInfo,
  XrayView,
} from './components/XrayView';
import { analyzeHistoryRecords } from './historyAnalysis';
import { type ConnectionStatus, TelltaleSSEClient } from './sse';
import type {
  ClientFlow,
  ClientId,
  ControlAction,
  HistoryRecord,
  LedgerEntry,
  LedgerVerifyResult,
  PrecisionLevel,
  PrivacyMode,
  SSEEventMap,
  SSEEventType,
  TelltaleState,
} from './types';
import { historyHasSynthetic } from './types';

function precisionForClientInMode(
  client: ClientId,
  mode: PrivacyMode,
  sosReleased: boolean,
): PrecisionLevel {
  if (client === 'navigation') return 'exact';
  if (client === 'insurer') return 'speed';
  if (client === 'sos') return sosReleased ? 'exact' : 'none';
  return mode === 'sharing' ? 'exact' : mode === 'discreet' ? 'city' : 'none';
}

function getInitialView(): DashboardView {
  try {
    const param = new URLSearchParams(window.location.search).get('view');
    if (param === 'xray') return 'xray';
  } catch {
    // Ignore URL parse errors.
  }
  return 'driver';
}

export function App() {
  const [view, setView] = useState<DashboardView>(getInitialView);
  const [state, setState] = useState<TelltaleState | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [liveVerify, setLiveVerify] = useState<LedgerVerifyResult | null>(null);
  const [tamperVerify, setTamperVerify] = useState<LedgerVerifyResult | null>(null);
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);
  const [historySynthetic, setHistorySynthetic] = useState<boolean>(false);
  const [_sseStatus, setSseStatus] = useState<ConnectionStatus>('connecting');
  const [apiError, setApiError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<ControlAction | null>(null);

  const [lastEventTsByClient, setLastEventTsByClient] = useState<Partial<Record<ClientId, number>>>(
    {},
  );
  const [lastDisclosureByClient, setLastDisclosureByClient] = useState<
    Partial<Record<ClientId, XrayDisclosurePulse>>
  >({});
  const [recentCloudRefusals, setRecentCloudRefusals] = useState<number[]>([]);

  const [crashInfo, setCrashInfo] = useState<XrayCrashInfo>({
    latencyUs: null,
    e2eLatencyUs: null,
    tsMs: null,
  });
  const [restartInfo, setRestartInfo] = useState<XrayRestartInfo>({
    modeRestored: null,
    prevPid: null,
    downtimeMs: null,
    atMs: null,
  });

  const stateRef = useRef<TelltaleState | null>(null);
  stateRef.current = state;
  const ledgerFetchTimerRef = useRef<number | null>(null);

  const syncLedger = useCallback(async () => {
    try {
      const res = await fetchLedger();
      setLedger(res.entries);
    } catch {
      // Keep last known entries on transient poll hiccup.
    }
  }, []);

  const scheduleLedgerSync = useCallback(() => {
    if (ledgerFetchTimerRef.current !== null) return;
    ledgerFetchTimerRef.current = window.setTimeout(() => {
      ledgerFetchTimerRef.current = null;
      void syncLedger();
    }, 350);
  }, [syncLedger]);

  const syncStateAndHistory = useCallback(async (includeHistory: boolean) => {
    try {
      const nextState = await fetchState();
      setState(nextState);
      setApiError(null);
      if (includeHistory) {
        const hist = await fetchHistory(168);
        setHistoryRecords(hist.records);
        setHistorySynthetic(historyHasSynthetic(hist));
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach Telltale API');
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        // W22: staged bootstrap avoids saturating QEMU user-mode networking.
        const st = await fetchState();
        if (!active) return;
        setState(st);
        setApiError(null);

        const led = await fetchLedger();
        if (!active) return;
        setLedger(led.entries);

        const ver = await verifyLedger();
        if (!active) return;
        setLiveVerify(ver);

        const hist = await fetchHistory(168);
        if (!active) return;
        setHistoryRecords(hist.records);
        setHistorySynthetic(historyHasSynthetic(hist));
      } catch (err) {
        if (!active) return;
        setApiError(err instanceof Error ? err.message : 'Initial API bootstrap failed');
      }
    }

    void bootstrap();

    const handleSSEEvent = <K extends SSEEventType>(
      type: K,
      payload: SSEEventMap[K],
    ) => {
      const eventLocalNow = Date.now();
      setNowMs(eventLocalNow);

      switch (type) {
        case 'disclosure': {
          const ev = payload as SSEEventMap['disclosure'];
          const ts = typeof ev.ts_ms === 'number' ? ev.ts_ms : eventLocalNow;
          setLastEventTsByClient((prev) => ({ ...prev, [ev.client]: ts }));
          if (ev.client !== 'navigation') {
            setLastDisclosureByClient((prev) => ({
              ...prev,
              [ev.client]: { seq: ev.seq, tsMs: ts },
            }));
          }
          setState((prev) => {
            if (!prev) return prev;
            const nextFlows: ClientFlow[] = prev.flows.map((f) =>
              f.client === ev.client
                ? { ...f, precision: ev.precision, served: f.served + 1 }
                : f,
            );
            return { ...prev, flows: nextFlows };
          });
          if (ev.client !== 'navigation') {
            scheduleLedgerSync();
          }
          break;
        }

        case 'refusal': {
          const ev = payload as SSEEventMap['refusal'];
          const ts = typeof ev.ts_ms === 'number' ? ev.ts_ms : eventLocalNow;
          if (ev.client === 'cloud') {
            setLastEventTsByClient((prev) => ({ ...prev, cloud: ts }));
            setRecentCloudRefusals((prev) =>
              [...prev.filter((t) => eventLocalNow - t <= 10_000), eventLocalNow].slice(-30),
            );
          }
          if (
            ev.client === 'navigation' ||
            ev.client === 'cloud' ||
            ev.client === 'insurer' ||
            ev.client === 'sos'
          ) {
            const cid = ev.client;
            setState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                flows: prev.flows.map((f) =>
                  f.client === cid ? { ...f, refused: f.refused + 1 } : f,
                ),
              };
            });
          }
          break;
        }

        case 'mode': {
          const ev = payload as SSEEventMap['mode'];
          setState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              mode: ev.mode,
              pending: undefined,
              proof: ev.mode === 'unfollow' ? prev.proof : undefined,
              flows: prev.flows.map((f) => ({
                ...f,
                precision: precisionForClientInMode(f.client, ev.mode, prev.sos_released),
              })),
            };
          });
          void syncStateAndHistory(false);
          scheduleLedgerSync();
          break;
        }

        case 'mode_request': {
          const ev = payload as SSEEventMap['mode_request'];
          setState((prev) => {
            if (!prev) return prev;
            if (ev.status === 'held') {
              return {
                ...prev,
                pending: {
                  mode: ev.mode,
                  since_ts_ms: ev.ts_ms,
                  seq: ev.seq,
                },
              };
            }
            return { ...prev, pending: undefined };
          });
          void syncStateAndHistory(false);
          scheduleLedgerSync();
          break;
        }

        case 'crash': {
          const ev = payload as SSEEventMap['crash'];
          setCrashInfo((prev) => ({
            latencyUs:
              typeof ev.latency_us === 'number' && Number.isFinite(ev.latency_us)
                ? ev.latency_us
                : prev.latencyUs,
            e2eLatencyUs:
              typeof ev.e2e_latency_us === 'number' && Number.isFinite(ev.e2e_latency_us)
                ? ev.e2e_latency_us
                : prev.e2eLatencyUs,
            tsMs: typeof ev.ts_ms === 'number' ? ev.ts_ms : prev.tsMs,
          }));
          setState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              sos_released: true,
              flows: prev.flows.map((f) =>
                f.client === 'sos' ? { ...f, precision: 'exact' } : f,
              ),
            };
          });
          scheduleLedgerSync();
          break;
        }

        case 'guardian_restart': {
          const ev = payload as SSEEventMap['guardian_restart'];
          const prevPid = stateRef.current?.guardian.pid ?? null;
          const nextMode: PrivacyMode =
            typeof ev.mode_restored === 'string'
              ? ev.mode_restored
              : (stateRef.current?.mode ?? 'unfollow');
          setRestartInfo({
            modeRestored: nextMode,
            prevPid,
            downtimeMs: ev.downtime_ms,
            atMs: eventLocalNow,
          });
          setState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              mode: nextMode,
              guardian: {
                pid: ev.pid,
                restarts: prev.guardian.restarts + 1,
                last_restart_ms: ev.downtime_ms,
              },
            };
          });
          break;
        }

        case 'obd': {
          const ev = payload as SSEEventMap['obd'];
          setState((prev) => {
            if (!prev) return prev;
            const exists = prev.obd.some((d) => d.device === ev.device);
            const nextObd = exists
              ? prev.obd.map((d) =>
                  d.device === ev.device
                    ? { ...d, last_pid: ev.pid, status: ev.status, requests: d.requests + 1 }
                    : d,
                )
              : [
                  ...prev.obd,
                  {
                    device: ev.device,
                    uid: 271,
                    requests: 1,
                    last_pid: ev.pid,
                    status: ev.status,
                  },
                ];
            return { ...prev, obd: nextObd };
          });
          void syncStateAndHistory(true);
          break;
        }

        case 'ble': {
          const ev = payload as SSEEventMap['ble'];
          setState((prev) => {
            if (!prev) return prev;
            const exists = prev.ble.some((b) => b.tag === ev.tag);
            const nextBle = exists
              ? prev.ble.map((b) =>
                  b.tag === ev.tag
                    ? { ...b, trips_seen: ev.trips_seen, status: ev.status }
                    : b,
                )
              : [
                  ...prev.ble,
                  {
                    tag: ev.tag,
                    trips_seen: ev.trips_seen,
                    days: 1,
                    known: false,
                    status: ev.status,
                  },
                ];
            return { ...prev, ble: nextBle };
          });
          void syncStateAndHistory(true);
          break;
        }

        case 'ledger_verify': {
          const ev = payload as SSEEventMap['ledger_verify'];
          // F-12: copy-test tamper_demo emits ledger_verify with ok:false; keep liveVerify intact
          // unless GET /api/ledger/verify itself fails.
          if (!ev.ok) {
            setTamperVerify(ev);
          } else {
            setLiveVerify(ev);
          }
          void syncLedger();
          break;
        }
      }
    };

    const sse = new TelltaleSSEClient({
      onEvent: handleSSEEvent,
      onStatusChange: setSseStatus,
      onReconnectSync: () => {
        void syncStateAndHistory(true);
        void syncLedger();
      },
    });
    sse.connect();

    const statePoll = window.setInterval(() => {
      void syncStateAndHistory(false);
    }, 1500);

    const uiTick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);

    return () => {
      active = false;
      sse.close();
      window.clearInterval(statePoll);
      window.clearInterval(uiTick);
      if (ledgerFetchTimerRef.current !== null) {
        window.clearTimeout(ledgerFetchTimerRef.current);
      }
    };
  }, [scheduleLedgerSync, syncLedger, syncStateAndHistory]);

  // Keyboard shortcut 'X' switches between Driver and QNX X-ray views on the same moment.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== 'x' && e.key !== 'X') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      setView((prev) => (prev === 'driver' ? 'xray' : 'driver'));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleControl = useCallback(
    async (action: ControlAction) => {
      setBusyAction(action);
      try {
        const res = await sendControl(action);
        if (action === 'tamper_demo' && res.verifyResult) {
          setTamperVerify(res.verifyResult);
        }
        if (action === 'reset_demo') {
          setCrashInfo({ latencyUs: null, e2eLatencyUs: null, tsMs: null });
          setRestartInfo({ modeRestored: null, prevPid: null, downtimeMs: null, atMs: null });
          setTamperVerify(null);
          setRecentCloudRefusals([]);
          const st = await fetchState();
          const led = await fetchLedger();
          const ver = await verifyLedger();
          const hist = await fetchHistory(168);
          setState(st);
          setLedger(led.entries);
          setLiveVerify(ver);
          setHistoryRecords(hist.records);
          setHistorySynthetic(historyHasSynthetic(hist));
          return;
        }
        await syncStateAndHistory(true);
        await syncLedger();
      } catch (err) {
        setApiError(err instanceof Error ? err.message : `Control failed: ${action}`);
      } finally {
        setBusyAction(null);
      }
    },
    [syncLedger, syncStateAndHistory],
  );

  const handleManualVerify = useCallback(async () => {
    try {
      const led = await fetchLedger();
      const ver = await verifyLedger();
      setLedger(led.entries);
      setLiveVerify(ver);
      setTamperVerify(null);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Ledger verification failed');
    }
  }, []);

  const historySummary = useMemo(
    () => analyzeHistoryRecords(historyRecords),
    [historyRecords],
  );

  if (!state) {
    return (
      <div class="ll-loading-shell">
        <div class="ll-loading-card">
          <div class="ll-loading-title">Connecting to Telltale QNX Bridge (/api/state)…</div>
          {apiError && <div class="ll-loading-error">{apiError}</div>}
        </div>
      </div>
    );
  }

  const guardianRestartRecent =
    restartInfo.atMs !== null && nowMs - restartInfo.atMs < 60_000;

  return (
    <div class="cockpit-shell ll-shell" data-mode={state.mode} data-view={view}>
      <TopBar
        state={state}
        view={view}
        onViewChange={setView}
        liveVerify={liveVerify}
        guardianRestartRecent={guardianRestartRecent}
      />

      <div key={view} class="ll-view-stage">
        {view === 'driver' ? (
          <>
            <DriverView
              state={state}
              ledger={ledger}
              liveVerify={liveVerify}
              historySummary={historySummary}
              historySynthetic={historySynthetic}
              lastEventTsByClient={lastEventTsByClient}
              busyAction={busyAction}
              onControl={handleControl}
            />
            <footer class="ll-footer">
              <span class="ll-footer-primary">
                BLE, OBD and GNSS are simulated · QEMU timings are emulated · Values are
                illustrative · Prior art: carmaker privacy modes, US10531341B1, US12696094, IETF
                DULT
              </span>
              <span class="ll-footer-hint">Press X for the QNX X-ray of this moment</span>
            </footer>
          </>
        ) : (
          <XrayView
            state={state}
            ledger={ledger}
            liveVerify={liveVerify}
            tamperVerify={tamperVerify}
            historySummary={historySummary}
            historySynthetic={historySynthetic}
            crashInfo={crashInfo}
            restartInfo={restartInfo}
            guardianRestartRecent={guardianRestartRecent}
            lastEventTsByClient={lastEventTsByClient}
            lastDisclosureByClient={lastDisclosureByClient}
            recentCloudRefusalTimestamps={recentCloudRefusals}
            nowMs={nowMs}
            busyAction={busyAction}
            onControl={handleControl}
            onVerify={handleManualVerify}
          />
        )}
      </div>
    </div>
  );
}
