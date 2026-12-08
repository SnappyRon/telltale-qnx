import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  fetchFacts,
  fetchHistory,
  fetchInsights,
  fetchLedger,
  fetchState,
  postInsight,
  sendControl,
  verifyLedger,
} from './api';
import { DriverView } from './components/DriverView';
import { STRIP_WINDOW_MS, type StripEvent } from './components/EventStrip';
import { type MockConsoleResult, MockConsoleStrip } from './components/MockConsole';
import { type DashboardView, TopBar } from './components/TopBar';
import {
  type XrayCrashInfo,
  type XrayDisclosurePulse,
  type XrayRestartInfo,
  XrayView,
} from './components/XrayView';
import { LINK_LOST_REASON, LINK_LOST_REASON_ID } from './format';
import { type ConnectionStatus, TelltaleSSEClient } from './sse';
import type {
  ClientFlow,
  ClientId,
  ControlAction,
  Fact,
  Insight,
  LedgerEntry,
  LedgerVerifyResult,
  PrecisionLevel,
  PrivacyMode,
  SSEEventMap,
  SSEEventType,
  TelltaleState,
} from './types';
import { BAD_AI_ANSWER_TEMPLATE, historyHasSynthetic } from './types';
import { RESTART_EXPIRY_NOTICE, TIMEOUT_EXPIRY_NOTICE, expiredBeforeTimeout } from './requests';

const CONTROL_LABEL: Record<ControlAction | 'bad_ai_answer' | 'mock_confirm' | 'verify', string> = {
  unfollow_on: 'Unfollow',
  unfollow_discreet: 'Discreet',
  unfollow_off: 'Sharing',
  cancel_request: 'Cancel request',
  crash: 'Crash pulse',
  kill_guardian: 'Kill guardian',
  cloud_noncompliant_on: 'Retry cloud',
  obd_block: 'Block port device',
  obd_unblock: 'Unblock port device',
  tamper_demo: 'Tamper test',
  reset_demo: 'Reset',
  bad_ai_answer: 'Try a bad AI answer',
  mock_confirm: 'In-car confirm (mock)',
  verify: 'Verify Chain',
};

/** DQ X2 (Architect NEW-1): a failed control is never silent. Names the control and the HTTP status. */
function failureNotice(control: keyof typeof CONTROL_LABEL, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const http = /HTTP (\d{3})/.exec(msg);
  const status = http ? `HTTP ${http[1]}` : /refused:/.test(msg) ? msg : 'no response';
  return `Couldn't reach QNX: ${CONTROL_LABEL[control]} not applied (${status}). Nothing changed.`;
}

/** DQ-2 SHOULD 1: which SSE events become a strip mark, and where. */
function stripMarkFor(type: SSEEventType, ev: Record<string, unknown>): Omit<StripEvent, 'id' | 't'> | null {
  const client = String(ev.client ?? '');
  const offCar = client === 'cloud' || client === 'insurer' || client === 'sos';
  switch (type) {
    case 'disclosure':
      return offCar
        ? { row: client as StripEvent['row'], kind: 'sent', label: `sent #${String(ev.seq ?? '?')} · ${String(ev.precision ?? '')}` }
        : null;
    case 'refusal':
      if (offCar) return { row: client as StripEvent['row'], kind: 'refused', label: `refused (${String(ev.reason ?? '')})` };
      if (ev.reason === 'not-in-car') return { row: 'car', kind: 'request', label: `confirm refused: ${client}` };
      return null;
    case 'mode':
      return { row: 'car', kind: 'mode', label: `mode: ${String(ev.mode ?? '')}` };
    case 'mode_request':
      return { row: 'car', kind: 'request', label: `request #${String(ev.seq ?? '?')}: ${String(ev.status ?? '')}` };
    case 'obd_request':
      return { row: 'car', kind: 'request', label: `port unblock #${String(ev.seq ?? '?')}: ${String(ev.status ?? '')}` };
    case 'guardian_restart':
      return { row: 'car', kind: 'restart', label: `guardian restarted (pid ${String(ev.pid ?? '?')})` };
    case 'crash':
      return { row: 'sos', kind: 'crash', label: 'crash pulse' };
    default:
      return null;
  }
}

/** A short, calm notice (CONFIRM-WORKFLOW W-3): shown in the hero's second line, never over a headline. */
export interface AppNotice {
  text: string;
  tsMs: number;
}

/** The latest verdict the QNX referee gave against an AI answer (shown live in the X-ray). */
export interface RefereeRejection {
  /** The template that was posted (known when this dashboard posted it), else null */
  text: string | null;
  reasons: string[];
  tsMs: number;
  /** Rejections coalesced into this refusal event (other writers, e.g. the explainer) */
  count: number;
  /** Browser time it arrived (orders the X-ray's headline moments; ts from QNX may differ) */
  localMs: number;
}

/** G1-C6: an OBD unblock held in locd until the in-car (uid 205) confirm. */
export interface ObdUnblockPending {
  uid: number;
  sinceMs: number;
  seq: number | null;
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
  // DQ W2: the last GET /api/ledger/verify failed (no result), so the Receipts lamp says "Unknown".
  const [verifyError, setVerifyError] = useState(false);
  const [verifiedHeadSeq, setVerifiedHeadSeq] = useState<number | null>(null);
  const ledgerHeadRef = useRef<number | null>(null);
  const verifyTimerRef = useRef<number | null>(null);
  const lastVerifyAttemptMsRef = useRef(0);
  const [tamperVerify, setTamperVerify] = useState<LedgerVerifyResult | null>(null);
  // G2-D2: local times of the X-ray's "moments" (tamper test, crash) so the newest one wins the headline.
  const [tamperAtMs, setTamperAtMs] = useState<number | null>(null);
  const [crashAtMs, setCrashAtMs] = useState<number | null>(null);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [lastRejection, setLastRejection] = useState<RefereeRejection | null>(null);
  const [rejectedTotal, setRejectedTotal] = useState(0);
  const [obdUnblockPending, setObdUnblockPending] = useState<ObdUnblockPending | null>(null);
  // CONFIRM-WORKFLOW W-3/W-4: a short, calm notice (no countdown, no nag); clears itself.
  const [notice, setNotice] = useState<AppNotice | null>(null);
  // DQ-2 SHOULD 1: real SSE events of the last 60 s for the Screen's event strip.
  const [stripEvents, setStripEvents] = useState<StripEvent[]>([]);
  const stripSeqRef = useRef(0);
  // DQ W3 (ARCH-04): name the cause when a held request ends because locd restarted.
  const lastPendingRef = useRef<{ seq: number; since_ts_ms: number } | null>(null);
  const lastRestartLocalMsRef = useRef(0);
  const lastExpiryNoticeMsRef = useRef(0);
  const [mockConsoleResult, setMockConsoleResult] = useState<MockConsoleResult | null>(null);
  const [confirmRefusal, setConfirmRefusal] = useState<{ client: string; tsMs: number } | null>(null);
  const [historySynthetic, setHistorySynthetic] = useState<boolean>(false);
  const [sseStatus, setSseStatus] = useState<ConnectionStatus>('connecting');
  // DQ W1: browser time of the last successful GET /api/state (freshness of everything on screen).
  const [lastStateOkMs, setLastStateOkMs] = useState<number | null>(null);
  const sseRef = useRef<TelltaleSSEClient | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<ControlAction | 'bad_ai_answer' | null>(null);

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

  // DQ-3b 3: when the mode last changed (from SSE or a poll), so a stale AI rejection yields to it.
  const [modeChangedAtMs, setModeChangedAtMs] = useState<number | null>(null);
  const prevModeRef = useRef<PrivacyMode | null>(null);
  const currentMode = state?.mode ?? null;
  useEffect(() => {
    if (currentMode === null) return;
    if (prevModeRef.current !== null && prevModeRef.current !== currentMode) setModeChangedAtMs(Date.now());
    prevModeRef.current = currentMode;
  }, [currentMode]);

  const stateRef = useRef<TelltaleState | null>(null);
  stateRef.current = state;
  if (state?.pending) lastPendingRef.current = state.pending;
  const liveVerifyRef = useRef<LedgerVerifyResult | null>(null);
  liveVerifyRef.current = liveVerify;
  ledgerHeadRef.current = ledger.length > 0 ? ledger[ledger.length - 1].seq : null;
  const obdUnblockPendingRef = useRef<ObdUnblockPending | null>(null);
  obdUnblockPendingRef.current = obdUnblockPending;
  const ledgerFetchTimerRef = useRef<number | null>(null);
  const d7FetchTimerRef = useRef<number | null>(null);
  const lastLocalRejectionMsRef = useRef(0);

  // D7: every count shown comes from GET /api/facts and every insight text from GET /api/insights.
  const syncD7 = useCallback(async () => {
    try {
      const f = await fetchFacts();
      setFacts(f.facts);
      const i = await fetchInsights();
      setInsights(i.insights);
    } catch {
      // Older targets without D7 (or a transient hiccup): keep the last known facts and insights.
    }
  }, []);

  // DQ W2: the only path that may turn the Receipts lamp to "Verified" is a successful live verify.
  const refreshVerify = useCallback(async () => {
    lastVerifyAttemptMsRef.current = Date.now();
    // DQ X3: the newest receipt this screen had when the check started ("as of #n").
    const headAtRequest = ledgerHeadRef.current;
    try {
      const v = await verifyLedger();
      setLiveVerify(v);
      setVerifiedHeadSeq(headAtRequest);
      setVerifyError(false);
    } catch {
      setLiveVerify(null);
      setVerifyError(true);
    }
  }, []);

  const scheduleD7Sync = useCallback(() => {
    if (d7FetchTimerRef.current !== null) return;
    d7FetchTimerRef.current = window.setTimeout(() => {
      d7FetchTimerRef.current = null;
      void syncD7();
    }, 300);
  }, [syncD7]);

  // G2-D3: a reset can come from anywhere (another browser, `ttctl … reset` on the console). Clear the
  // X-ray's transient moments from what the shared state shows, not only after a local click.
  const clearTransientMoments = useCallback(() => {
    setCrashInfo({ latencyUs: null, e2eLatencyUs: null, tsMs: null });
    setRestartInfo({ modeRestored: null, prevPid: null, downtimeMs: null, atMs: null });
    setTamperVerify(null);
    setTamperAtMs(null);
    setCrashAtMs(null);
    setRecentCloudRefusals([]);
    setLastRejection(null);
    setRejectedTotal(0);
    setObdUnblockPending(null);
    setMockConsoleResult(null);
    setConfirmRefusal(null);
  }, []);
  const lastResetSeqRef = useRef<number | null>(null);
  const lastHeadSeqRef = useRef<number | null>(null);

  // DQ X3: one debounced live verify (at most one per 2 s). Its result records the newest receipt
  // on screen when it was requested, so the verify box can say "as of #n".
  const scheduleVerify = useCallback(() => {
    if (sseRef.current === null || verifyTimerRef.current !== null) return;
    const wait = Math.max(1_500, 2_000 - (Date.now() - lastVerifyAttemptMsRef.current));
    verifyTimerRef.current = window.setTimeout(() => {
      verifyTimerRef.current = null;
      void refreshVerify();
    }, wait);
  }, [refreshVerify]);

  const syncLedger = useCallback(async () => {
    try {
      const res = await fetchLedger();
      setLedger(res.entries);
      // A new signed driver|demo-reset receipt, or a ledger that went back (the mock re-seeds), is a reset.
      const resets = res.entries.filter((e) => e.client === 'driver' && e.precision === 'demo-reset');
      const resetSeq = resets.length > 0 ? resets[resets.length - 1].seq : -1;
      const headSeq = res.entries.length > 0 ? res.entries[res.entries.length - 1].seq : -1;
      const seen = lastResetSeqRef.current !== null && lastHeadSeqRef.current !== null;
      if (seen && (resetSeq > (lastResetSeqRef.current as number) || headSeq < (lastHeadSeqRef.current as number))) {
        clearTransientMoments();
      }
      lastResetSeqRef.current = resetSeq;
      // DQ X3: a new receipt re-checks the live chain (debounced; at most one verify per 2 s).
      if (seen && headSeq > (lastHeadSeqRef.current as number)) scheduleVerify();
      lastHeadSeqRef.current = headSeq;
    } catch {
      // Keep last known entries on transient poll hiccup.
    }
  }, [clearTransientMoments, scheduleVerify]);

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
      const prev = stateRef.current;
      if (
        prev &&
        ((prev.sos_released && !nextState.sos_released) || nextState.guardian.restarts < prev.guardian.restarts)
      ) {
        // Only a reset releases SOS back to armed or lowers the restart count.
        clearTransientMoments();
        void syncLedger();
      }
      setState(nextState);
      setApiError(null);
      setLastStateOkMs(Date.now());
      // DQ W2: no verify result yet (it failed or is pending): retry, at most every 5 s.
      if (!liveVerifyRef.current && Date.now() - lastVerifyAttemptMsRef.current > 5_000) {
        void refreshVerify();
      }
      // DQ W1: the hub answers again; don't wait out the SSE backoff to resume the event stream.
      sseRef.current?.reconnectNow();
      if (includeHistory) {
        const hist = await fetchHistory(168);
        setHistorySynthetic(historyHasSynthetic(hist));
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach Telltale API');
    }
  }, [clearTransientMoments, syncLedger, refreshVerify]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        // W22: staged bootstrap avoids saturating QEMU user-mode networking.
        const st = await fetchState();
        if (!active) return;
        setState(st);
        setApiError(null);
        setLastStateOkMs(Date.now());

        const led = await fetchLedger();
        if (!active) return;
        setLedger(led.entries);

        await refreshVerify();
        if (!active) return;

        const hist = await fetchHistory(168);
        if (!active) return;
        setHistorySynthetic(historyHasSynthetic(hist));

        await syncD7();
      } catch (err) {
        if (!active) return;
        setApiError(err instanceof Error ? err.message : 'Initial API bootstrap failed');
      }
    }

    void bootstrap();

    const handleSSEEvent = <K extends SSEEventType>(
      type: K,
      payload: SSEEventMap[K],
      eventId?: string,
    ) => {
      const eventLocalNow = Date.now();
      setNowMs(eventLocalNow);

      // DQ-2 SHOULD 1: one strip mark per real event (no synthetic filler, no simulator device chatter).
      const mark = stripMarkFor(type, payload as unknown as Record<string, unknown>);
      if (mark) {
        const id = eventId && eventId.length > 0 ? eventId : `local-${++stripSeqRef.current}`;
        setStripEvents((prev) =>
          [...prev.filter((e) => eventLocalNow - e.t <= STRIP_WINDOW_MS && e.id !== id), { id, t: eventLocalNow, ...mark }].slice(-400),
        );
      }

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
          if (ev.reason === 'not-in-car') {
            // A confirm from a uid other than the in-car control (205) was refused by locd.
            setConfirmRefusal({ client: ev.client, tsMs: ts });
            break;
          }
          if (ev.client === 'ai' && ev.reason === 'insight-rejected') {
            const n = typeof ev.count === 'number' && ev.count > 0 ? ev.count : 1;
            setRejectedTotal((prev) => prev + n);
            // A rejection this dashboard did not post (e.g. the Mac explainer): the event carries no
            // text or reasons (those stay in detect.log), so show the count only.
            if (eventLocalNow - lastLocalRejectionMsRef.current > 2_000) {
              setLastRejection({ text: null, reasons: [], tsMs: ts, count: n, localMs: eventLocalNow });
            }
            break;
          }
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
          if (ev.status === 'held') lastPendingRef.current = { seq: ev.seq, since_ts_ms: ev.ts_ms };
          if (ev.status === 'expired') {
            const held = lastPendingRef.current;
            const early = held !== null && held.seq === ev.seq && expiredBeforeTimeout(held.since_ts_ms, ev.ts_ms);
            const restartRecent = Date.now() - lastRestartLocalMsRef.current < 2_000;
            setNotice({ text: early || restartRecent ? RESTART_EXPIRY_NOTICE : TIMEOUT_EXPIRY_NOTICE, tsMs: Date.now() });
            lastExpiryNoticeMsRef.current = Date.now();
          }
          if (ev.status === 'committed') {
            // DQ W12 (UIUX-08, ruling 11): QNX's committed event, not the click's 200, closes the request.
            setNotice({
              text: `Confirmed by the in-car control. ${ev.mode === 'discreet' ? 'Discreet' : 'Sharing'} resumed.`,
              tsMs: Date.now(),
            });
          }
          if (ev.status === 'held') setMockConsoleResult(null);
          void syncStateAndHistory(false);
          scheduleLedgerSync();
          break;
        }

        case 'crash': {
          const ev = payload as SSEEventMap['crash'];
          setCrashAtMs(eventLocalNow);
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
          lastRestartLocalMsRef.current = eventLocalNow;
          // The restarted locd may sign and announce the expiry just before tt_super reports the restart.
          if (eventLocalNow - lastExpiryNoticeMsRef.current < 2_000) {
            setNotice((n) => (n && n.text === TIMEOUT_EXPIRY_NOTICE ? { ...n, text: RESTART_EXPIRY_NOTICE } : n));
          }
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
          // W-5: a held request lives only in locd's memory, so the restart dropped it (fail-closed).
          setObdUnblockPending(null);
          void syncStateAndHistory(false);
          setState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              mode: nextMode,
              pending: undefined,
              guardian: {
                pid: ev.pid,
                restarts: prev.guardian.restarts + 1,
                last_restart_ms: ev.downtime_ms,
              },
            };
          });
          break;
        }

        case 'obd':
        case 'ble': {
          // G2-D4: device events only update entries /api/state already lists, then refetch it.
          // ble_sim rotates tag addresses, so appending unknown keys inflated the Trackers lamp.
          if (type === 'obd') {
            const ev = payload as SSEEventMap['obd'];
            setState((prev) =>
              prev
                ? { ...prev, obd: prev.obd.map((d) => (d.device === ev.device ? { ...d, last_pid: ev.pid, status: ev.status } : d)) }
                : prev,
            );
          } else {
            const ev = payload as SSEEventMap['ble'];
            setState((prev) =>
              prev
                ? { ...prev, ble: prev.ble.map((b) => (b.tag === ev.tag ? { ...b, trips_seen: ev.trips_seen, status: ev.status } : b)) }
                : prev,
            );
          }
          void syncStateAndHistory(true);
          break;
        }

        case 'fact':
        case 'insight': {
          // G3a-10: event text is truncated and unauthenticated; treat it as a refetch trigger only.
          scheduleD7Sync();
          if (type === 'fact' && (payload as SSEEventMap['fact']).id === 'F1') {
            // F1 moves only when signed receipts are added: refresh the live chain check with it.
            void refreshVerify();
          }
          break;
        }

        case 'obd_request': {
          const ev = payload as SSEEventMap['obd_request'];
          if (ev.status === 'held') {
            setObdUnblockPending({ uid: ev.device_uid, sinceMs: ev.ts_ms, seq: ev.seq });
          } else {
            setObdUnblockPending(null);
          }
          if (ev.status === 'committed') {
            setNotice({ text: 'Confirmed by the in-car control. Port device unblocked.', tsMs: Date.now() });
          }
          if (ev.status === 'expired') {
            const held = obdUnblockPendingRef.current;
            const early = held !== null && held.seq === ev.seq && expiredBeforeTimeout(held.sinceMs, ev.ts_ms);
            setNotice({ text: early ? RESTART_EXPIRY_NOTICE : TIMEOUT_EXPIRY_NOTICE, tsMs: Date.now() });
          }
          void syncStateAndHistory(false);
          scheduleLedgerSync();
          scheduleD7Sync();
          break;
        }

        case 'ledger_verify': {
          const ev = payload as SSEEventMap['ledger_verify'];
          // F-12: copy-test tamper_demo emits ledger_verify with ok:false; keep liveVerify intact
          // unless GET /api/ledger/verify itself fails.
          if (!ev.ok) {
            setTamperVerify(ev);
            setTamperAtMs(Date.now());
          } else {
            // DQ X3: an OK event says nothing about which receipt it covers; re-check through the
            // debounced live verify instead of showing the event's count.
            scheduleVerify();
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
        void syncD7();
        void refreshVerify();
      },
    });
    sseRef.current = sse;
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
      sseRef.current = null;
      window.clearInterval(statePoll);
      window.clearInterval(uiTick);
      if (ledgerFetchTimerRef.current !== null) {
        window.clearTimeout(ledgerFetchTimerRef.current);
        ledgerFetchTimerRef.current = null;
      }
      if (d7FetchTimerRef.current !== null) {
        window.clearTimeout(d7FetchTimerRef.current);
        d7FetchTimerRef.current = null;
      }
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
        verifyTimerRef.current = null;
      }
    };
  }, [scheduleLedgerSync, scheduleD7Sync, syncD7, syncLedger, syncStateAndHistory, refreshVerify, scheduleVerify]);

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
        const res = await sendControl(action, () =>
          setNotice({ text: `No response from QNX for ${CONTROL_LABEL[action]}; retrying…`, tsMs: Date.now() }),
        );
        if (res.ok === false && !res.pending) {
          throw new Error(`refused: ${res.error ?? 'no reason given'}`);
        }
        if (action === 'tamper_demo' && res.verifyResult) {
          setTamperVerify(res.verifyResult);
          setTamperAtMs(Date.now());
        }
        if (action === 'obd_unblock' && res.pending) {
          // G1-C6: held in locd until the in-car confirm (the obd_request event carries the seq).
          const dev = stateRef.current?.obd.find((d) => d.status === 'blocked');
          setObdUnblockPending((prev) => prev ?? { uid: dev?.uid ?? 271, sinceMs: Date.now(), seq: null });
        }
        if (action === 'obd_block') {
          setObdUnblockPending(null);
        }
        if (action === 'reset_demo') {
          setCrashInfo({ latencyUs: null, e2eLatencyUs: null, tsMs: null });
          setRestartInfo({ modeRestored: null, prevPid: null, downtimeMs: null, atMs: null });
          setTamperVerify(null);
          setRecentCloudRefusals([]);
          setLastRejection(null);
          setRejectedTotal(0);
          setObdUnblockPending(null);
          setNotice(null);
          setMockConsoleResult(null);
          setConfirmRefusal(null);
          const st = await fetchState();
          const led = await fetchLedger();
          const hist = await fetchHistory(168);
          setState(st);
          setLedger(led.entries);
          await refreshVerify();
            setHistorySynthetic(historyHasSynthetic(hist));
          await syncD7();
          return;
        }
        await syncStateAndHistory(true);
        await syncLedger();
        await syncD7();
      } catch (err) {
        // W-4: locd allows one held request at a time (EBUSY). On QNX tt_httpd reports it as a
        // generic failure, so name the likely cause when this screen knows another request is held.
        const isLoosening = action === 'unfollow_off' || action === 'unfollow_discreet' || action === 'obd_unblock';
        const otherHeld =
          action === 'obd_unblock' ? Boolean(stateRef.current?.pending) : obdUnblockPendingRef.current !== null;
        if (isLoosening && otherHeld) {
          setNotice({ text: 'Another request is waiting for the in-car control.', tsMs: Date.now() });
        } else {
          setNotice({ text: failureNotice(action, err), tsMs: Date.now() });
        }
      } finally {
        setBusyAction(null);
      }
    },
    [syncD7, syncLedger, syncStateAndHistory, refreshVerify],
  );

  // "Try a bad AI answer" (X-ray demo control): post a hallucinated template to the QNX referee.
  const handleBadAiAnswer = useCallback(async () => {
    setBusyAction('bad_ai_answer');
    try {
      lastLocalRejectionMsRef.current = Date.now();
      const res = await postInsight(BAD_AI_ANSWER_TEMPLATE, () =>
        setNotice({ text: `No response from QNX for ${CONTROL_LABEL.bad_ai_answer}; retrying…`, tsMs: Date.now() }),
      );
      if (!res.accepted) {
        lastLocalRejectionMsRef.current = Date.now();
        setLastRejection({ text: BAD_AI_ANSWER_TEMPLATE, reasons: res.reasons, tsMs: Date.now(), count: 1, localMs: Date.now() });
      }
      await syncD7();
    } catch (err) {
      setNotice({ text: failureNotice('bad_ai_answer', err), tsMs: Date.now() });
    } finally {
      setBusyAction(null);
    }
  }, [syncD7]);

  // MOCK ONLY: the console-styled in-car button posts to /mock/in-car-confirm (never /api/*).
  const handleMockConfirm = useCallback(
    async (uid: 205 | 200) => {
      setBusyAction('bad_ai_answer');
      try {
        const res = await fetch('./mock/in-car-confirm', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Telltale-Driver': '1' },
          body: JSON.stringify({ uid }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { ok: boolean; refused?: boolean; error?: string; committed?: string };
        setMockConsoleResult(
          body.ok
            ? { text: `Confirmed by the in-car control (uid 205): ${body.committed === 'mode' ? 'mode switched' : 'port device unblocked'}.`, refused: false }
            : { text: body.refused ? `Refused: ${body.error ?? 'not the in-car control'}. Nothing changed.` : body.error ?? 'Nothing to confirm.', refused: Boolean(body.refused) },
        );
        await syncStateAndHistory(true);
        await syncLedger();
        await syncD7();
      } catch (err) {
        setNotice({ text: failureNotice('mock_confirm', err), tsMs: Date.now() });
      } finally {
        setBusyAction(null);
      }
    },
    [syncD7, syncLedger, syncStateAndHistory],
  );

  // Notices clear themselves after 4 s (CONFIRM-WORKFLOW W-3: no nag, no countdown).
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4_000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const handleManualVerify = useCallback(async () => {
    try {
      const led = await fetchLedger();
      setLedger(led.entries);
      await refreshVerify();
      setTamperVerify(null);
    } catch (err) {
      setNotice({ text: failureNotice('verify', err), tsMs: Date.now() });
    }
  }, [refreshVerify]);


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
  // DQ W1 (ARCH-01): no OK /api/state for more than 3 s, or the event stream is reconnecting.
  const linkLost =
    sseStatus === 'reconnecting' || (lastStateOkMs !== null && nowMs - lastStateOkMs > 3_000);

  return (
    <div
      class={`cockpit-shell ll-shell ${linkLost ? 'is-link-lost' : ''}`}
      data-mode={state.mode}
      data-view={view}
      data-link={linkLost ? 'lost' : 'ok'}
      data-sse={sseStatus}
      data-last-state-ms={lastStateOkMs ?? ''}
    >
      {linkLost && (
        <span id={LINK_LOST_REASON_ID} class="ll-visually-hidden">{LINK_LOST_REASON}</span>
      )}
      <TopBar
        state={state}
        view={view}
        onViewChange={setView}
        liveVerify={liveVerify}
        verifyError={verifyError}
        guardianRestartRecent={guardianRestartRecent}
        linkLost={linkLost}
        lastDataMs={lastStateOkMs}
      />

      <div key={view} class="ll-view-stage">
        {view === 'driver' ? (
          <>
            <DriverView
              state={state}
              ledger={ledger}
              liveVerify={linkLost ? null : liveVerify}
              facts={facts}
              insights={insights}
              historySynthetic={historySynthetic}
              obdUnblockPending={obdUnblockPending}
              lastEventTsByClient={lastEventTsByClient}
              stripEvents={stripEvents}
              nowMs={nowMs}
              notice={notice}
              linkLost={linkLost}
              busyAction={busyAction as ControlAction | null}
              onControl={handleControl}
              mockConsole={
                state.source === 'mock' && (state.pending || obdUnblockPending) && (
                <MockConsoleStrip
                  heldLabel={
                    state.pending
                      ? `turn ${state.pending.mode === 'sharing' ? 'sharing' : 'Discreet'} back on (request #${state.pending.seq})`
                      : `unblock the port device${obdUnblockPending?.seq != null ? ` (request #${obdUnblockPending.seq})` : ''}`
                  }
                  result={mockConsoleResult}
                  busy={busyAction !== null || linkLost}
                  linkLost={linkLost}
                  onConfirm={(uid) => void handleMockConfirm(uid)}
                />
                )
              }
            />
            <footer class="ll-footer">
              {/* DQ W5: the footer depends on the source; "illustrative" only for mock data. */}
              <span class="ll-footer-primary" data-testid="screen-footer-source">
                {state.source === 'qnx'
                  ? 'Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated · Applies where QNX owns GNSS'
                  : 'Mock data: values are illustrative · BLE, OBD and GNSS are simulated'}
                {/* DQ X5: patent numbers live in the X-ray footer only */}
              </span>
              <span class="ll-footer-hint" data-testid="screen-footer-note">
                Screen: the car's centre display (simulated in a browser) · Press X for the QNX X-ray
              </span>
            </footer>
          </>
        ) : (
          <>
            <section
              class="ll-xray-narrow-notice"
              role="status"
              data-testid="xray-narrow-notice"
            >
              <div class="ll-eyebrow">QNX X-RAY</div>
              <h1>Needs a wider screen</h1>
              <p>
                The QNX X-ray view shows every process, IPC lane and signed receipt side by side.
                Switch back to Screen view here, or open this address on a wider display.
              </p>
              <button
                type="button"
                class="ll-btn ll-btn--outline"
                data-testid="xray-narrow-back-btn"
                onClick={() => setView('driver')}
              >
                Back to Screen
              </button>
            </section>
            <XrayView
              state={state}
              ledger={ledger}
              liveVerify={linkLost ? null : liveVerify}
              verifiedHeadSeq={verifiedHeadSeq}
              tamperVerify={tamperVerify}
              facts={facts}
              insights={insights}
              lastRejection={lastRejection}
              rejectedTotal={rejectedTotal}
              obdUnblockPending={obdUnblockPending}
              confirmRefusal={confirmRefusal}
              tamperAtMs={tamperAtMs}
              crashAtMs={crashAtMs}
              onBadAiAnswer={handleBadAiAnswer}
              historySynthetic={historySynthetic}
              crashInfo={crashInfo}
              restartInfo={restartInfo}
              guardianRestartRecent={guardianRestartRecent}
              linkLost={linkLost}
              lastEventTsByClient={lastEventTsByClient}
              lastDisclosureByClient={lastDisclosureByClient}
              recentCloudRefusalTimestamps={recentCloudRefusals}
              modeChangedAtMs={modeChangedAtMs}
              nowMs={nowMs}
              notice={notice}
              busyAction={busyAction as ControlAction | null}
              onControl={handleControl}
              onVerify={handleManualVerify}
            />
          </>
        )}
      </div>
    </div>
  );
}
