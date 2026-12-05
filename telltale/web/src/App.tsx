import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  fetchHistory,
  fetchLedger,
  fetchState,
  sendControl,
  verifyLedger,
} from './api';
import { DetectionsPanel } from './components/DetectionsPanel';
import { DriverView } from './components/DriverView';
import { OwnerPhoneMock, type CloudAppObservation } from './components/OwnerPhoneMock';
import { ProofCard } from './components/ProofCard';
import { ReceiptsLedger } from './components/ReceiptsLedger';
import {
  type CrashTelemetry,
  type RestartTelemetry,
  SosGuardianPanel,
} from './components/SosGuardianPanel';
import { TelltaleControl } from './components/TelltaleControl';
import { type DashboardView, TopBar } from './components/TopBar';
import {
  type FlowActivityState,
  XRayStage,
} from './components/XRayStage';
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

function createInitialActivity(): Record<ClientId, FlowActivityState> {
  return {
    navigation: {
      lastDisclosureAt: 0,
      disclosureCount: 0,
      lastRefusalAt: 0,
      refusalCount: 0,
      lastRefusalReason: null,
    },
    cloud: {
      lastDisclosureAt: 0,
      disclosureCount: 0,
      lastRefusalAt: 0,
      refusalCount: 0,
      lastRefusalReason: null,
    },
    insurer: {
      lastDisclosureAt: 0,
      disclosureCount: 0,
      lastRefusalAt: 0,
      refusalCount: 0,
      lastRefusalReason: null,
    },
    sos: {
      lastDisclosureAt: 0,
      disclosureCount: 0,
      lastRefusalAt: 0,
      refusalCount: 0,
      lastRefusalReason: null,
    },
  };
}

function toPrecisionLevel(p: string, fallback: PrecisionLevel): PrecisionLevel {
  if (p === 'exact' || p === 'city' || p === 'speed' || p === 'none') {
    return p;
  }
  return fallback;
}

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

function parseCoordsFromLedgerData(data: string): { lat: number; lon: number } | null {
  const parts = data.split(',');
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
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
  const [verifyState, setVerifyState] = useState<LedgerVerifyResult | null>(null);
  const [liveVerify, setLiveVerify] = useState<LedgerVerifyResult | null>(null);
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);
  const [historySynthetic, setHistorySynthetic] = useState<boolean>(false);
  const [_sseStatus, setSseStatus] = useState<ConnectionStatus>('connecting');
  const [apiError, setApiError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<ControlAction | null>(null);
  const [lastEventTsByClient, setLastEventTsByClient] = useState<Partial<Record<ClientId, number>>>(
    {},
  );

  const [activity, setActivity] = useState<Record<ClientId, FlowActivityState>>(
    createInitialActivity,
  );
  const [unknownRefusals, setUnknownRefusals] = useState<{ count: number; lastAt: number }>({
    count: 0,
    lastAt: 0,
  });
  const [cloudObs, setCloudObs] = useState<CloudAppObservation>({
    lastDisclosedAtMs: null,
    lastPrecision: 'exact',
    exactLat: null,
    exactLon: null,
    cityLat: null,
    cityLon: null,
  });
  const [crashInfo, setCrashInfo] = useState<CrashTelemetry>({
    latencyUs: null,
    e2eLatencyUs: null,
    tsMs: null,
  });
  const [restartInfo, setRestartInfo] = useState<RestartTelemetry>({
    modeRestored: null,
    atMs: null,
  });

  const stateRef = useRef<TelltaleState | null>(null);
  stateRef.current = state;
  const ledgerFetchTimerRef = useRef<number | null>(null);

  const syncLedger = useCallback(async () => {
    try {
      const res = await fetchLedger();
      setLedger(res.entries);
      // Keep intact entry count live as new signed disclosures append to the ledger.
      setVerifyState((prev) =>
        prev && prev.ok
          ? { ok: true, entries: res.entries.length, bad_entry: null }
          : prev,
      );

      // Seed cloud phone observation from latest recorded cloud receipt if not yet observed live.
      const lastCloud = [...res.entries].reverse().find((e) => e.client === 'cloud');
      if (lastCloud) {
        const coords = parseCoordsFromLedgerData(lastCloud.data);
        if (coords) {
          setCloudObs((prev) => ({
            lastDisclosedAtMs: prev.lastDisclosedAtMs ?? lastCloud.ts_ms,
            lastPrecision: toPrecisionLevel(lastCloud.precision, prev.lastPrecision),
            exactLat:
              lastCloud.precision === 'exact' ? coords.lat : prev.exactLat ?? coords.lat,
            exactLon:
              lastCloud.precision === 'exact' ? coords.lon : prev.exactLon ?? coords.lon,
            cityLat: lastCloud.precision === 'city' ? coords.lat : prev.cityLat,
            cityLon: lastCloud.precision === 'city' ? coords.lon : prev.cityLon,
          }));
        }
      }
    } catch {
      // Retain existing ledger view on transient error.
    }
  }, []);

  const scheduleLedgerSync = useCallback(() => {
    if (ledgerFetchTimerRef.current !== null) return;
    ledgerFetchTimerRef.current = window.setTimeout(() => {
      ledgerFetchTimerRef.current = null;
      void syncLedger();
    }, 280);
  }, [syncLedger]);

  const syncStateAndHistory = useCallback(async (includeHistory = false) => {
    try {
      const nextState = await fetchState();
      setState(nextState);
      setApiError(null);
      if (includeHistory) {
        const hist = await fetchHistory(168);
        setHistoryRecords(hist.records);
        setHistorySynthetic(hist.synthetic === true);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach /api/state');
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        // W22: fetch /api/state first so the dashboard renders immediately without
        // saturating QEMU user-mode networking with 5+ simultaneous requests.
        const st = await fetchState();
        if (!active) return;
        setState(st);
        setApiError(null);

        const led = await fetchLedger();
        if (!active) return;
        setLedger(led.entries);

        const ver = await verifyLedger();
        if (!active) return;
        setVerifyState(ver);
        setLiveVerify(ver);

        const hist = await fetchHistory(168);
        if (!active) return;
        setHistoryRecords(hist.records);
        setHistorySynthetic(hist.synthetic === true);

        const lastCloud = [...led.entries].reverse().find((e) => e.client === 'cloud');
        if (lastCloud) {
          const coords = parseCoordsFromLedgerData(lastCloud.data);
          setCloudObs({
            lastDisclosedAtMs: lastCloud.ts_ms,
            lastPrecision: toPrecisionLevel(lastCloud.precision, 'exact'),
            exactLat: coords?.lat ?? st.position.lat,
            exactLon: coords?.lon ?? st.position.lon,
            cityLat:
              lastCloud.precision === 'city' && coords
                ? coords.lat
                : Number(st.position.lat.toFixed(1)),
            cityLon:
              lastCloud.precision === 'city' && coords
                ? coords.lon
                : Number(st.position.lon.toFixed(1)),
          });
        } else if (st.mode === 'sharing') {
          setCloudObs({
            lastDisclosedAtMs: Date.now(),
            lastPrecision: 'exact',
            exactLat: st.position.lat,
            exactLon: st.position.lon,
            cityLat: Number(st.position.lat.toFixed(1)),
            cityLon: Number(st.position.lon.toFixed(1)),
          });
        }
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
          setLastEventTsByClient((prev) => ({
            ...prev,
            [ev.client]: typeof ev.ts_ms === 'number' ? ev.ts_ms : eventLocalNow,
          }));
          setActivity((prev) => ({
            ...prev,
            [ev.client]: {
              ...prev[ev.client],
              lastDisclosureAt: eventLocalNow,
              disclosureCount: prev[ev.client].disclosureCount + 1,
            },
          }));
          setState((prev) => {
            if (!prev) return prev;
            const nextFlows: ClientFlow[] = prev.flows.map((f) =>
              f.client === ev.client
                ? { ...f, precision: ev.precision, served: f.served + 1 }
                : f,
            );
            return { ...prev, flows: nextFlows };
          });

          if (ev.client === 'cloud') {
            const curPos = stateRef.current?.position;
            setCloudObs((prev) => ({
              lastDisclosedAtMs: eventLocalNow,
              lastPrecision: ev.precision,
              exactLat:
                ev.precision === 'exact' && curPos ? curPos.lat : prev.exactLat,
              exactLon:
                ev.precision === 'exact' && curPos ? curPos.lon : prev.exactLon,
              cityLat:
                ev.precision === 'city' && curPos
                  ? Number(curPos.lat.toFixed(1))
                  : prev.cityLat,
              cityLon:
                ev.precision === 'city' && curPos
                  ? Number(curPos.lon.toFixed(1))
                  : prev.cityLon,
            }));
          }

          if (ev.client !== 'navigation') {
            scheduleLedgerSync();
          }
          break;
        }

        case 'refusal': {
          const ev = payload as SSEEventMap['refusal'];
          if (
            ev.client === 'navigation' ||
            ev.client === 'cloud' ||
            ev.client === 'insurer' ||
            ev.client === 'sos'
          ) {
            const cid = ev.client;
            setActivity((prev) => ({
              ...prev,
              [cid]: {
                ...prev[cid],
                lastRefusalAt: eventLocalNow,
                refusalCount: prev[cid].refusalCount + 1,
                lastRefusalReason: ev.reason,
              },
            }));
            setState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                flows: prev.flows.map((f) =>
                  f.client === cid ? { ...f, refused: f.refused + 1 } : f,
                ),
              };
            });
          } else {
            setUnknownRefusals((prev) => ({
              count: prev.count + 1,
              lastAt: eventLocalNow,
            }));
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
          setRestartInfo({ modeRestored: ev.mode_restored, atMs: eventLocalNow });
          setState((prev) => {
            if (!prev) return prev;
            const nextMode =
              typeof ev.mode_restored === 'string' ? ev.mode_restored : prev.mode;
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
          setVerifyState(ev);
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

    // Poll /api/state every 1.5s to keep live GNSS coordinates, speed, and uptime crisp.
    const statePoll = window.setInterval(() => {
      void syncStateAndHistory(false);
    }, 1500);

    // Local 250ms UI frame clock for smooth pulse decay & stale-age counters.
    const uiTick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);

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
        if (res.verifyResult) {
          setVerifyState(res.verifyResult);
        }
        if (action === 'reset_demo') {
          setCrashInfo({ latencyUs: null, e2eLatencyUs: null, tsMs: null });
          setRestartInfo({ modeRestored: null, atMs: null });
          setActivity(createInitialActivity());
          setUnknownRefusals({ count: 0, lastAt: 0 });
          const st = await fetchState();
          const led = await fetchLedger();
          const ver = await verifyLedger();
          const hist = await fetchHistory(168);
          setState(st);
          setLedger(led.entries);
          setVerifyState(ver);
          setLiveVerify(ver);
          setHistoryRecords(hist.records);
          setHistorySynthetic(hist.synthetic === true);
          setCloudObs({
            lastDisclosedAtMs: Date.now(),
            lastPrecision: 'exact',
            exactLat: st.position.lat,
            exactLon: st.position.lon,
            cityLat: Number(st.position.lat.toFixed(1)),
            cityLon: Number(st.position.lon.toFixed(1)),
          });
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
      setVerifyState(ver);
      setLiveVerify(ver);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Ledger verification failed');
    }
  }, []);

  const handleInspectLedger = useCallback(() => {
    const el = document.getElementById('receipts-ledger');
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);

  const historySummary = useMemo(
    () => analyzeHistoryRecords(historyRecords),
    [historyRecords],
  );

  if (!state) {
    return (
      <div class="loading-shell">
        <div class="loading-card">
          <div class="loading-title">Connecting to Telltale QNX Bridge (/api/state)…</div>
          {apiError && <div class="loading-error">{apiError}</div>}
        </div>
      </div>
    );
  }

  const cloudFlow = state.flows.find((f) => f.client === 'cloud') ?? {
    client: 'cloud' as const,
    precision: 'none' as const,
    served: 0,
    refused: 0,
    leaves_car: true,
  };

  const bleFlagged = state.ble.some((b) => !b.known && b.status === 'flagged');
  const obdSummaryStatus: 'none' | 'known' | 'flagged' | 'blocked' = state.obd.some(
    (d) => d.status === 'flagged',
  )
    ? 'flagged'
    : state.obd.some((d) => d.status === 'blocked')
      ? 'blocked'
      : state.obd.length > 0
        ? 'known'
        : 'none';

  const guardianRestartRecent =
    restartInfo.atMs !== null && nowMs - restartInfo.atMs < 60_000;

  return (
    <div class="cockpit-shell ll-shell" data-mode={state.mode} data-view={view}>
      {/* Shared Lampline Top Bar (pixel-identical geometry across Driver and QNX X-ray) */}
      <TopBar
        state={state}
        view={view}
        onViewChange={setView}
        liveVerify={liveVerify}
        guardianRestartRecent={guardianRestartRecent}
      />

      <div key={view} class="ll-view-stage">
        {view === 'driver' ? (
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
        ) : (
          /* QNX X-ray view (Phase 1 preserves live X-ray panels under the shared Lampline shell; Phase 2 upgrades to full Lampline X-ray schematic) */
          <main class="cockpit-grid" data-testid="xray-view">
            <div class="col-left">
              <TelltaleControl mode={state.mode} onControl={handleControl} />
              {state.mode === 'unfollow' && state.proof && (
                <ProofCard
                  proof={state.proof}
                  verifyState={verifyState}
                  nowMs={nowMs}
                  onInspectLedger={handleInspectLedger}
                />
              )}
              <DetectionsPanel
                ble={state.ble}
                obd={state.obd}
                historySummary={historySummary}
                historySynthetic={historySynthetic}
                onControl={handleControl}
              />
            </div>

            <div class="col-center">
              <XRayStage
                mode={state.mode}
                sosReleased={state.sos_released}
                position={state.position}
                flows={state.flows}
                activity={activity}
                unknownRefusals={unknownRefusals}
                bleFlagged={bleFlagged}
                obdStatus={obdSummaryStatus}
                nowMs={nowMs}
              />
              <ReceiptsLedger
                entries={ledger}
                verifyState={verifyState}
                onVerify={handleManualVerify}
                onControl={handleControl}
              />
            </div>

            <div class="col-right">
              <OwnerPhoneMock
                mode={state.mode}
                cloudFlowPrecision={cloudFlow.precision}
                cloudRefusedCount={cloudFlow.refused}
                actualPosition={state.position}
                observation={cloudObs}
                nowMs={nowMs}
              />
              <SosGuardianPanel
                source={state.source}
                mode={state.mode}
                sosReleased={state.sos_released}
                position={state.position}
                crashInfo={crashInfo}
                guardian={state.guardian}
                restartInfo={restartInfo}
                onControl={handleControl}
              />
            </div>
          </main>
        )}
      </div>

      {/* Shared Honest-Scope & Prior-Art Footer (ARCHITECTURE §6, COMPLIANCE C8, DESIGN-SPEC v0.3) */}
      <footer class="ll-footer">
        <span class="ll-footer-primary">
          BLE, OBD and GNSS are simulated · QEMU timings are emulated · Values are illustrative ·
          Prior art: carmaker privacy modes, US10531341B1, US12696094, IETF DULT
        </span>
        <span class="ll-footer-hint">
          {view === 'driver'
            ? 'Press X for the QNX X-ray of this moment'
            : 'Press X for the Driver view of this moment'}
        </span>
      </footer>
    </div>
  );
}
