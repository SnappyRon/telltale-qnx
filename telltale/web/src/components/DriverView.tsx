import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { AppNotice, ObdUnblockPending } from '../App';
import { requestOutcomes, type RequestOutcome } from '../requests';
import { factById, pickDriverInsight } from '../insights';
import type {
  ClientId,
  ControlAction,
  Fact,
  Insight,
  LedgerEntry,
  LedgerVerifyResult,
  PrivacyMode,
  TelltaleState,
} from '../types';
import {
  BeaconIcon,
  ChainIcon,
  CheckCircleIcon,
  CityIcon,
  CloudIcon,
  ConsoleIcon,
  LockIcon,
  MoonIcon,
  NavArrowIcon,
  PinIcon,
  PinOffIcon,
  PortIcon,
  RadarIcon,
  SpeedometerIcon,
} from './Icons';
import { DriverInsightCard } from './AiInsights';
import { EventStrip, type StripEvent } from './EventStrip';
import {
  COUNT_SETTLE_MIN_MS,
  Count,
  Segs,
  flaggedDeviceCount,
  isSyntheticReceipt,
  lockAttrs,
  plural,
  useThrottledKey,
} from '../format';

interface DriverViewProps {
  state: TelltaleState;
  ledger: ReadonlyArray<LedgerEntry>;
  liveVerify: LedgerVerifyResult | null;
  facts: ReadonlyArray<Fact>;
  insights: ReadonlyArray<Insight>;
  historySynthetic: boolean;
  obdUnblockPending: ObdUnblockPending | null;
  lastEventTsByClient: Partial<Record<ClientId, number>>;
  /** DQ-2 SHOULD 1: real SSE events for the 60 s strip (1920 only). */
  stripEvents: ReadonlyArray<StripEvent>;
  nowMs: number;
  notice: AppNotice | null;
  /** DQ F1: no fresh data; no "verified" or live claim may stand (liveVerify arrives as null). */
  linkLost: boolean;
  busyAction: ControlAction | null;
  onControl: (action: ControlAction) => Promise<void>;
  /** DQ-3b 1: the mock car console sits in the right rail's flow (never over a control). */
  mockConsole?: ComponentChildren;
}

function formatHm(tsMs: number): string {
  const d = new Date(tsMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatHms(tsMs: number): string {
  const d = new Date(tsMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function modeTitle(mode: PrivacyMode): string {
  if (mode === 'unfollow') return 'Unfollow';
  if (mode === 'discreet') return 'Discreet';
  return 'Sharing';
}

function outcomeSuffix(o: RequestOutcome | undefined, held: boolean): string {
  if (held) return ' (awaiting the in-car control)';
  if (!o) return ' · not confirmed';
  if (o.kind === 'confirmed') return ' · confirmed';
  if (o.kind === 'cancelled') return ' · cancelled';
  return o.onRestart ? ' · expired on restart' : ' · expired';
}

function formatPlainRecord(
  entry: LedgerEntry,
  outcomes: Map<number, RequestOutcome>,
  heldSeqs: ReadonlyArray<number | null | undefined>,
): { actor: string; detail: string; isMode: boolean } {
  // DQ W3: a request record closes with its signed outcome instead of awaiting forever.
  const held = heldSeqs.includes(entry.seq);
  const outcome = outcomes.get(entry.seq);
  if (/^(?:mode|obd-unblock)-expired$/.test(entry.precision)) {
    return { actor: 'Your car', detail: 'Request expired. Nothing changed.', isMode: false };
  }
  if (/^(?:mode|obd-unblock)-cancel$/.test(entry.precision)) {
    return { actor: entry.client === 'driver' ? 'You' : 'Your car', detail: 'Request cancelled. Nothing changed.', isMode: false };
  }
  if (entry.client === 'driver' && entry.precision === 'mode') {
    const m = entry.data.trim();
    const label = m === 'unfollow' ? 'Unfollow' : m === 'discreet' ? 'Discreet' : 'Sharing';
    return { actor: 'You', detail: `Turned on ${label}`, isMode: true };
  }
  if (entry.client === 'driver' && entry.precision === 'mode-request') {
    const m = entry.data.trim();
    const label = m === 'discreet' ? 'Discreet' : 'Sharing';
    return { actor: 'You', detail: `Requested ${label}${outcomeSuffix(outcome, held)}`, isMode: false };
  }
  if (entry.client === 'in-car') {
    return {
      actor: 'In-car control',
      detail: entry.precision === 'obd-unblock-confirm' ? 'Confirmed the port device unblock' : 'Confirmed the mode change',
      isMode: entry.precision !== 'obd-unblock-confirm',
    };
  }
  if (entry.client === 'guardian' && entry.precision === 'seed-synthetic') {
    return { actor: 'Your car', detail: 'Synthetic demo week added (simulated)', isMode: false };
  }
  if (entry.client === 'driver' && entry.precision === 'obd-unblock-request') {
    return { actor: 'You', detail: `Asked to unblock the port device${outcomeSuffix(outcome, held)}`, isMode: false };
  }
  if (entry.client === 'guardian' && entry.precision === 'refused') {
    const match = entry.data.match(/^cloud:(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      return {
        actor: 'Your car',
        detail: `Refused the carmaker app ${n} ${n === 1 ? 'time' : 'times'}`,
        isMode: false,
      };
    }
    return { actor: 'Your car', detail: 'Refused an off-car location request', isMode: false };
  }
  if (entry.client === 'cloud') {
    if (entry.precision === 'city') {
      return { actor: 'Carmaker app', detail: 'City only (about 11 km)', isMode: false };
    }
    if (entry.precision === 'none') {
      return { actor: 'Carmaker app', detail: 'Nothing sent', isMode: false };
    }
    return { actor: 'Carmaker app', detail: 'Exact location', isMode: false };
  }
  if (entry.client === 'insurer') {
    const speedMatch = entry.data.match(/(\d+)\s*km\/h/i);
    const speedText = speedMatch ? `Speed ${speedMatch[1]} km/h` : 'Speed only';
    return { actor: 'Insurer', detail: speedText, isMode: false };
  }
  if (entry.client === 'sos') {
    return { actor: 'Emergency SOS', detail: 'Exact location', isMode: false };
  }
  return { actor: 'Your car', detail: 'Signed privacy record', isMode: false };
}

/** DQ-3b 1: laptop widths (the 1520 px CSS breakpoint) put the mock console under the mode control. */
const LAPTOP_QUERY = '(max-width: 1520px)';
function useLaptopWidth(): boolean {
  const [laptop, setLaptop] = useState(() => window.matchMedia(LAPTOP_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(LAPTOP_QUERY);
    const on = () => setLaptop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return laptop;
}

export function DriverView({
  state,
  ledger,
  liveVerify,
  facts,
  insights,
  historySynthetic,
  obdUnblockPending,
  lastEventTsByClient,
  stripEvents,
  nowMs,
  notice,
  linkLost,
  busyAction,
  onControl,
  mockConsole,
}: DriverViewProps) {
  const outcomes = requestOutcomes(ledger);
  // DQ X6: the refused count updates at once; its settle replays at most once per 5 s.
  const refusedSettleKey = useThrottledKey(state.proof?.refused, COUNT_SETTLE_MIN_MS);
  const heldSeqs = [state.pending?.seq, obdUnblockPending?.seq];
  const [reviewExpanded, setReviewExpanded] = useState(false);
  // DQ-3b 1: the mock console is in flow, in whichever column has room (never over a control).
  const laptop = useLaptopWidth();
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);

  const navFlow = state.flows.find((f) => f.client === 'navigation');
  const cloudFlow = state.flows.find((f) => f.client === 'cloud');

  const offCarNonSosActive = state.flows.filter(
    (f) => f.leaves_car && f.client !== 'sos' && f.precision !== 'none',
  ).length;

  // Headline & sub-headline by state (U1)
  // DQ X7 (ruling 1, spec §2c): glance-tier titles are at most 30 characters; detail goes below.
  let headline = `Location goes to ${offCarNonSosActive} ${offCarNonSosActive === 1 ? 'place' : 'places'}`;
  let subheadline = 'Outside the car: the carmaker app and your insurer. Navigation stays in the car.';

  if (state.sos_released) {
    headline = 'SOS has your exact location';
    subheadline =
      cloudFlow?.precision === 'none'
        ? 'The carmaker app stays cut off.'
        : 'Emergency SOS (simulated) received your exact location after the crash signal.';
  } else if (state.pending) {
    headline = state.mode === 'unfollow' ? 'Still cut off while waiting' : 'Still Discreet while waiting';
    // D8: the network screen can only ask; a control wired to the car grants it.
    subheadline =
      "Turning tracking back on needs the in-car control, so it can't be done through the car's app or web service.";
  } else if (state.mode === 'unfollow') {
    headline = 'Cut off from the carmaker app';
    subheadline = 'Navigation stays exact in the car. Your insurer gets speed only. SOS is ready.';
  } else if (state.mode === 'discreet') {
    headline = 'Carmaker app gets city only';
    subheadline = 'Discreet: about 11 km precision, so updates never stop suddenly. Navigation stays exact in the car.';
  }
  if (state.pending) {
    // D8: whatever else is on screen, a held loosening states the rule once, under the headline.
    subheadline =
      "Turning tracking back on needs the in-car control, so it can't be done through the car's app or web service.";
  }

  // Condition M1: derive tracker status strictly from ble.status / ble.known and obd.status
  const flaggedBle = state.ble.filter((b) => !b.known && b.status === 'flagged');
  const watchingBle = state.ble.filter((b) => !b.known && b.status === 'monitoring');
  const flaggedObd = state.obd.filter((d) => d.status === 'flagged');
  const blockedObd = state.obd.filter((d) => d.status === 'blocked');
  const flaggedDevices = flaggedDeviceCount(state);
  // G3a-10: counts come from GET /api/facts (QNX tt_detect), never computed in the browser.
  const f1 = factById(facts, 'F1');
  const f2 = factById(facts, 'F2');
  const f3 = factById(facts, 'F3');
  const f1Flagged = (f1?.count ?? 0) > 0;
  const bleTrips = (tag: { tag: string; trips_seen: number; days: number }) =>
    f2 && f2.tag === tag.tag ? { trips: f2.trips ?? tag.trips_seen, days: f2.days ?? tag.days } : { trips: tag.trips_seen, days: tag.days };
  const obdRequests = (dev: { device: string; requests: number }) =>
    f3 && f3.device === dev.device ? (f3.requests ?? dev.requests) : dev.requests;
  const totalFindings = (f1Flagged ? 1 : 0) + flaggedBle.length + flaggedObd.length;
  const driverInsight = pickDriverInsight(insights, state);
  // In the discovery alert the F1 insight replaces the F1 finding row (same fact, explained in words).
  const insightInline = (insight: Insight | null) =>
    insight !== null && insight.facts.split(',').includes('F1');

  const showFullDiscoveryAlert =
    totalFindings > 0 && (state.mode === 'sharing' || reviewExpanded);
  // DQ-3b 1: at laptop widths the full discovery alert fills the right rail, so the console goes
  // under the mode control instead.
  const consoleLeft = laptop && showFullDiscoveryAlert;
  const showCompactTrackerSummary =
    flaggedDevices > 0 && !showFullDiscoveryAlert;

  // Build recent records: pinned mode entry (if in unfollow or discreet) + latest entries
  const pinnedEntry =
    state.proof
      ? ledger.find((e) => e.seq === state.proof?.since_seq) ??
        [...ledger].reverse().find((e) => e.client === 'driver' && e.precision === 'mode')
      : state.mode === 'discreet'
        ? [...ledger].reverse().find((e) => e.client === 'driver' && e.precision === 'mode')
        : undefined;

  // DQ W6: synthetic-week receipts never pose as recent records with today's clock. If any are among
  // the newest receipts, one labelled summary row (no clock time) stands for all of them.
  const rowSlots = pinnedEntry ? 3 : 4;
  const newest = [...ledger].reverse();
  const syntheticRecent = newest.slice(0, rowSlots + 2).some(isSyntheticReceipt);
  const syntheticCount = f1?.count_synthetic ?? ledger.filter((e) => e.client === 'cloud' && isSyntheticReceipt(e)).length;
  const recentOthers = newest
    .filter((e) => e.seq !== pinnedEntry?.seq && !isSyntheticReceipt(e))
    .slice(0, syntheticRecent ? rowSlots - 1 : rowSlots);

  // Condition M2: non-hollow middle metadata per tile (bound to real API/SSE state)
  // DQ W4: meta lines wrap only between segments, never leaving a lone number on a line.
  const navMeta = <Segs parts={['Active in cabin', navFlow && navFlow.served > 0 ? `${state.position.kmh} km/h` : null]} />;

  const cloudLastTs =
    lastEventTsByClient.cloud ??
    [...ledger].reverse().find((e) => e.client === 'cloud')?.ts_ms;
  // DQ-3b 8: every count string agrees in number ("1 attempt", "2 attempts").
  const refusedNow = state.proof?.refused ?? cloudFlow?.refused ?? 0;
  const cloudMeta =
    state.mode === 'unfollow'
      ? <span class="ll-nw"><Count n={refusedNow} /> {plural(refusedNow, 'attempt', 'attempts')} refused</span>
      : cloudLastTs
        ? <span class="ll-nw">Last sent {formatHm(cloudLastTs)}</span>
        : 'Sending updates';

  const insurerLastTs =
    lastEventTsByClient.insurer ??
    [...ledger].reverse().find((e) => e.client === 'insurer')?.ts_ms;
  const insurerMeta = (
    <Segs parts={[`${state.position.kmh} km/h`, insurerLastTs ? `last record ${formatHm(insurerLastTs)}` : 'no coordinates']} />
  );

  const sosLastTs =
    lastEventTsByClient.sos ??
    [...ledger].reverse().find((e) => e.client === 'sos')?.ts_ms;
  const sosMeta = state.sos_released
    ? sosLastTs
      ? `Sent at ${formatHm(sosLastTs)}`
      : 'Crash signal active'
    : 'No location sent';

  const liveVerifyFailed = liveVerify !== null && !liveVerify.ok;
  // DQ W2: "verified" only after a successful live verify; no result yet reads as not checked.
  const liveVerifyOk = liveVerify?.ok === true;

  async function handleConfirmBlock() {
    setConfirmBlockOpen(false);
    await onControl('obd_block');
  }

  return (
    <main class="ll-driver-main" data-testid="driver-view">
      {/* LEFT COLUMN */}
      <div class="ll-driver-left">
        <section class="ll-hero" aria-live="polite">
          <div class="ll-eyebrow">YOUR LOCATION RIGHT NOW</div>
          <h1 class="ll-headline" data-testid="driver-headline">
            {headline}
          </h1>
          {notice ? (
            <p key={notice.tsMs} class="ll-subheadline ll-hero-notice" role="status" data-testid="app-notice">
              {notice.text}
            </p>
          ) : (
            <p class="ll-subheadline">{subheadline}</p>
          )}
        </section>

        {/* TILE GROUPS: Inside your car | dashed divider | Outside your car */}
        <section class="ll-tile-band" aria-label="Where your location goes">
          <div class="ll-tile-group ll-tile-group--inside">
            <div class="ll-group-label">INSIDE YOUR CAR</div>
            <article class="ll-tile ll-tile--nav" data-testid="tile-navigation">
              <div class="ll-tile-head">
                <span class="ll-tile-icon ll-tile-icon--cyan" aria-hidden="true">
                  <NavArrowIcon size={18} />
                </span>
                <div>
                  <h2 class="ll-tile-title">Navigation</h2>
                  <div class="ll-tile-sub">Stays in the car</div>
                </div>
              </div>
              <div class="ll-tile-meta">{navMeta}</div>
              <div class="ll-tile-foot">
                <div class="ll-tile-word">Exact location</div>
                <div class="ll-meter ll-meter--cyan-solid" aria-hidden="true" />
              </div>
            </article>
          </div>

          <div class="ll-group-divider" aria-hidden="true" />

          <div class="ll-tile-group ll-tile-group--outside">
            <div class="ll-group-label">OUTSIDE YOUR CAR</div>
            <div class="ll-outside-box">
              {/* Carmaker app */}
              <article
                class={`ll-tile ${
                  state.mode === 'unfollow'
                    ? 'll-tile--cutoff'
                    : state.mode === 'discreet'
                      ? 'll-tile--discreet'
                      : 'll-tile--sharing'
                }`}
                data-testid="tile-cloud"
              >
                <div class="ll-tile-head">
                  <span
                    class={`ll-tile-icon ${
                      state.mode === 'unfollow'
                        ? 'll-tile-icon--green-ring'
                        : state.mode === 'discreet'
                          ? 'll-tile-icon--amber-ring'
                          : 'll-tile-icon--amber-ring' /* DQ W10: exposure is outlined amber */
                    }`}
                    aria-hidden="true"
                  >
                    <CloudIcon size={18} />
                  </span>
                  <div>
                    <h2 class="ll-tile-title">Carmaker app</h2>
                    <div class="ll-tile-sub">
                      {state.mode === 'unfollow'
                        ? 'Gets nothing'
                        : state.mode === 'discreet'
                          ? 'About 11 km'
                          : 'Leaves the car'}
                    </div>
                  </div>
                </div>
                <div class="ll-tile-meta">{cloudMeta}</div>
                <div class="ll-tile-foot">
                  <div
                    class={`ll-tile-word ${
                      state.mode === 'unfollow'
                        ? 'is-green'
                        : 'is-amber'
                    }`}
                  >
                    {state.mode === 'unfollow'
                      ? 'Cut off'
                      : state.mode === 'discreet'
                        ? 'City only'
                        : 'Exact location'}
                  </div>
                  {state.mode === 'unfollow' ? (
                    <div class="ll-meter ll-meter--cutoff" aria-hidden="true">
                      <span class="ll-meter-stop" />
                      <span class="ll-meter-dash" />
                    </div>
                  ) : state.mode === 'discreet' ? (
                    <div class="ll-meter ll-meter--amber-dashed" aria-hidden="true" />
                  ) : (
                    <div class="ll-meter ll-meter--amber-solid" aria-hidden="true" />
                  )}
                </div>
              </article>

              {/* Insurer */}
              <article class="ll-tile" data-testid="tile-insurer">
                <div class="ll-tile-head">
                  <span class="ll-tile-icon ll-tile-icon--amber-ring" aria-hidden="true">
                    <SpeedometerIcon size={18} />
                  </span>
                  <div>
                    <h2 class="ll-tile-title">Insurer</h2>
                    <div class="ll-tile-sub">Leaves the car</div>
                  </div>
                </div>
                <div class="ll-tile-meta">{insurerMeta}</div>
                <div class="ll-tile-foot">
                  <div class="ll-tile-word">Speed only</div>
                  <div class="ll-meter ll-meter--amber-dotted" aria-hidden="true" />
                </div>
              </article>

              {/* Emergency SOS */}
              <article
                class={`ll-tile ${state.sos_released ? 'll-tile--sos-live' : ''}`}
                data-testid="tile-sos"
              >
                <div class="ll-tile-head">
                  <span
                    class={`ll-tile-icon ${
                      state.sos_released ? 'll-tile-icon--red-fill' : 'll-tile-icon--muted'
                    }`}
                    aria-hidden="true"
                  >
                    <BeaconIcon size={18} />
                  </span>
                  <div>
                    <h2 class="ll-tile-title">Emergency SOS</h2>
                    <div class="ll-tile-sub">
                      {state.sos_released ? 'Released' : 'Only after a crash'}
                    </div>
                  </div>
                </div>
                <div class="ll-tile-meta">{sosMeta}</div>
                <div class="ll-tile-foot">
                  <div class={`ll-tile-word ${state.sos_released ? 'is-red' : 'is-muted'}`}>
                    {state.sos_released ? 'Exact location' : 'Ready'}
                  </div>
                  <div
                    class={`ll-meter ${
                      state.sos_released ? 'll-meter--red-solid' : 'll-meter--muted-dashed'
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* PENDING PANEL (D6) OR RECENT RECORDS */}
        {state.pending ? (
          <section
            class="ll-pending-card"
            role="status"
            data-testid="driver-pending-panel"
          >
            <div class="ll-pending-left">
              <span class="ll-pending-icon" aria-hidden="true">
                <ConsoleIcon size={24} />
              </span>
              <div>
                <h2 class="ll-pending-title" id="pend-h">
                  Resume {state.pending.mode === 'sharing' ? 'sharing' : 'Discreet'} requested
                </h2>
                {/* DQ X8: three lines at 1920 (title, instruction + demo note, chip + time). The
                    "Mock data" line lives in the mock console strip, which only the mock shows. */}
                <p class="ll-pending-desc">
                  Confirm on the in-car control to resume. Until then {modeTitle(state.mode)} stays on.{' '}
                  <span class="ll-pending-demo" data-testid="pending-demo-note">
                    Demo: the QNX console stands in for the in-car control.
                  </span>
                </p>
                <div class="ll-pending-meta">
                  <span class="ll-chip ll-chip--cyan">⧗ WAITING FOR IN-CAR CONFIRMATION</span>
                  <span class="ll-pending-expiry">
                    Requested {formatHms(state.pending.since_ts_ms)} · expires by itself after 15 s
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              class="ll-btn ll-btn--outline"
              data-testid="cancel-request-btn"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onControl('cancel_request')}
            >
              Cancel request
            </button>
          </section>
        ) : (
          <section class="ll-records" aria-label="Recent signed privacy records">
            <div class="ll-records-head">
              <span class="ll-eyebrow">RECENT RECORDS · SIGNED BY YOUR CAR</span>
              <span class="ll-records-note">one record per recipient every 30 s</span>
            </div>
            <ul class="ll-records-list" data-testid="driver-recent-records">
              {pinnedEntry && (() => {
                const p = formatPlainRecord(pinnedEntry, outcomes, heldSeqs);
                return (
                  <li key={`pin-${pinnedEntry.seq}`} class="ll-record-row is-pinned">
                    <span class="ll-record-time">
                      <PinIcon size={12} />
                      <span>{formatHm(pinnedEntry.ts_ms)}</span>
                    </span>
                    <span class="ll-record-actor">{p.actor}</span>
                    <span class="ll-record-detail is-green">{p.detail}</span>
                  </li>
                );
              })()}
              {recentOthers.map((entry, idx) => {
                const p = formatPlainRecord(entry, outcomes, heldSeqs);
                return (
                  <li
                    key={entry.seq}
                    class={`ll-record-row ${idx >= (pinnedEntry ? 2 : 3) ? 'll-hide-laptop' : ''}`}
                  >
                    <span class="ll-record-time">{formatHm(entry.ts_ms)}</span>
                    <span class="ll-record-actor">{p.actor}</span>
                    <span class="ll-record-detail">{p.detail}</span>
                  </li>
                );
              })}
              {syntheticRecent && (
                <li class="ll-record-row is-synthetic" data-testid="record-synthetic-summary">
                  <span class="ll-record-time">—</span>
                  <span class="ll-record-actor">Synthetic week</span>
                  <span class="ll-record-detail">
                    {syntheticCount > 0 ? `${syntheticCount} simulated overnight records` : 'Simulated overnight records'}
                  </span>
                </li>
              )}
              {!pinnedEntry && recentOthers.length === 0 && !syntheticRecent && (
                <li class="ll-record-row">
                  <span class="ll-record-time">—</span>
                  <span class="ll-record-actor">Your car</span>
                  <span class="ll-record-detail">Waiting for first signed record</span>
                </li>
              )}
            </ul>
          </section>
        )}

        {/* 3-WAY PRIVACY MODE CONTROL */}
        <section class="ll-mode-bar" role="group" aria-label="Privacy mode">
          {(
            [
              {
                id: 'sharing' as const,
                action: 'unfollow_off' as const,
                title: 'Sharing',
                subFull: 'Everyone listed above',
                subShort: 'All above',
                icon: <CloudIcon size={19} />,
              },
              {
                id: 'discreet' as const,
                action: 'unfollow_discreet' as const,
                title: 'Discreet',
                subFull: 'City only, no sudden stop',
                subShort: 'City only',
                icon: <CityIcon size={19} />,
              },
              {
                id: 'unfollow' as const,
                action: 'unfollow_on' as const,
                title: 'Unfollow',
                subFull: 'Cut off the carmaker app',
                subShort: 'Cut off cloud',
                icon: <PinOffIcon size={19} />,
              },
            ] as const
          ).map((seg) => {
            const isActive = state.mode === seg.id;
            const isPendingTarget = state.pending?.mode === seg.id;
            // D8: only loosening (towards Sharing) is held for the in-car control; tightening is instant.
            const rank = { sharing: 0, discreet: 1, unfollow: 2 } as const;
            const needsInCar = rank[seg.id] < rank[state.mode];
            return (
              <button
                key={seg.id}
                type="button"
                // DQ W10 (HMI-04): one quiet selected style in every state, bordered in the mode's
                // meaning colour (amber outline = Sharing exposure, green = Discreet / Unfollow).
                class={`ll-mode-seg ${isActive ? `is-active is-sel-${seg.id}` : ''} ${
                  isPendingTarget ? 'is-pending' : ''
                }`}
                aria-pressed={isActive}
                title={needsInCar ? 'Needs the in-car control' : undefined}
                data-testid={`driver-mode-${seg.id}`}
                disabled={busyAction !== null || linkLost}
                {...lockAttrs(linkLost, isPendingTarget ? 'pend-h' : undefined)}
                onClick={() => void onControl(seg.action)}
              >
                <span class={`ll-mode-icon ${seg.id === 'unfollow' && !isActive ? 'is-green' : ''}`} aria-hidden="true">
                  {seg.icon}
                </span>
                <span class="ll-mode-copy">
                  <span class="ll-mode-title">
                    {seg.title}
                    {needsInCar && (
                      <span class="ll-mode-lock" aria-label="needs the in-car control">
                        <LockIcon size={13} />
                      </span>
                    )}
                  </span>
                  <span class="ll-mode-sub ll-sub-full">{seg.subFull}</span>
                  <span class="ll-mode-sub ll-sub-short">{seg.subShort}</span>
                  {/* DQ X4: one HELD marker per view (the pending panel's chip); the requested
                      segment keeps its dashed outline and aria-describedby only. */}
                </span>
                {isActive && (
                  <span class="ll-mode-check" aria-hidden="true">
                    <CheckCircleIcon size={20} checkColor="#0B0E11" />
                  </span>
                )}
              </button>
            );
          })}
        </section>

        <EventStrip events={stripEvents} nowMs={nowMs} />
        {consoleLeft && mockConsole}
      </div>

      {/* RIGHT COLUMN */}
      <aside class="ll-driver-right" aria-label="Protection proof and tracker checks">
        {/* LIVE VERIFY FAILURE CARD (F-12) */}
        {liveVerifyFailed && (
          <section class="ll-card ll-card--danger" role="status" data-testid="live-verify-failure">
            <div class="ll-card-eyebrow is-red">SIGNED RECORD CHECK</div>
            <h2 class="ll-card-title">Signed record check failed</h2>
            <p class="ll-card-body">
              Record #{liveVerify?.bad_entry ?? '?'} in the car&apos;s live privacy log did not match its
              signature.
            </p>
          </section>
        )}

        {/* SOS RELEASED CARD */}
        {state.sos_released && (
          <section class="ll-card ll-card--sos" role="status" data-testid="driver-sos-card">
            <div class="ll-sos-head">
              <span class="ll-sos-badge-icon" aria-hidden="true">
                <BeaconIcon size={22} />
              </span>
              <div>
                <div class="ll-card-eyebrow is-red">EMERGENCY SOS</div>
                <h2 class="ll-card-title">SOS has your exact location</h2>
              </div>
            </div>
            <p class="ll-card-body">
              Released by the crash signal to Emergency SOS (simulated).
            </p>
            <div class="ll-sos-pills">
              <span class="ll-pill ll-pill--red-mono" data-testid="driver-sos-gps-pill">
                <span class="ll-pill-tag">GPS FIX SENT</span>{' '}
                {state.position.lat.toFixed(4)}, {state.position.lon.toFixed(4)}
              </span>
              {cloudFlow?.precision === 'none' && (
                <span class="ll-pill ll-pill--green">⊘ CARMAKER APP STILL CUT OFF</span>
              )}
            </div>
          </section>
        )}

        {/* PROOF IT IS OFF CARD (in Unfollow mode) */}
        {state.mode === 'unfollow' && state.proof && (
          state.sos_released ? (
            <section
              class={`ll-proof-compact ${liveVerifyFailed ? 'proof-card-tampered' : ''}`}
              data-testid="proof-card"
            >
              <div class="ll-proof-compact-left">
                <span class="ll-proof-compact-num" data-testid="proof-cloud-disclosures">
                  <Count n={state.proof.cloud_disclosures} />
                </span>
                <div>
                  <div class="ll-card-eyebrow is-green">PROOF IT IS OFF</div>
                  <div class="ll-proof-compact-sub">
                    sent to the carmaker cloud ·{' '}
                    <span data-testid="proof-refused-count"><Count n={state.proof.refused} /></span> refused
                  </div>
                </div>
              </div>
              <span
                class={`ll-proof-compact-status ${liveVerifyFailed ? 'is-red' : 'is-green'}`}
                data-testid="proof-verify-status"
              >
                {liveVerifyFailed ? 'Altered' : liveVerifyOk ? '✓ Verified' : linkLost ? '— link lost' : 'Not checked yet'}
              </span>
            </section>
          ) : (
            <section
              class={`ll-card ll-card--proof ${liveVerifyFailed ? 'proof-card-tampered' : ''}`}
              data-testid="proof-card"
            >
              <div class="ll-proof-top">
                <span class="ll-card-eyebrow is-green">PROOF IT IS OFF</span>
                <span class="ll-proof-since">since {formatHm(state.proof.since_ts_ms)}</span>
              </div>
              <div class="ll-proof-hero">
                <span class="ll-proof-num" data-testid="proof-cloud-disclosures">
                  <Count n={state.proof.cloud_disclosures} />
                </span>
                <span class="ll-proof-hero-label">{plural(state.proof.cloud_disclosures, 'location', 'locations')} sent to the carmaker cloud</span>
              </div>
              <div class="ll-proof-row">
                {/* DQ W11: the count settles once per change (keyed on its value). */}
                <span key={refusedSettleKey} class="ll-proof-refused ll-tick" data-testid="proof-refused-count">
                  <Count n={state.proof.refused} />
                </span>
                <span class="ll-proof-row-label">{plural(state.proof.refused, 'attempt', 'attempts')} refused by your car</span>
              </div>
              <div
                class={`ll-proof-verify ${liveVerifyFailed ? 'is-red' : ''}`}
                data-testid="proof-verify-status"
              >
                <span class="ll-proof-check-box" aria-hidden="true">
                  {liveVerifyFailed ? '!' : liveVerifyOk ? '✓' : '…'}
                </span>
                <span>
                  {liveVerifyFailed
                    ? `Signed record check failed at #${liveVerify?.bad_entry ?? '?'}`
                    : liveVerifyOk
                      ? 'Signed log verified'
                      : linkLost
                        ? 'Signed log: no data (link lost)'
                        : 'Signed log not checked yet'}
                </span>
              </div>
            </section>
          )
        )}

        {/* TRACKER CHECK / DISCOVERY ALERT */}
        {showFullDiscoveryAlert ? (
          <section class="ll-card ll-card--alert" role="status" data-testid="driver-tracker-alert">
            <div class="ll-alert-top">
              <span class="ll-card-eyebrow is-amber">FOUND ON YOUR CAR</span>
              {/* DQ W7: the badge counts devices, the same number as the Trackers lamp. */}
              <span class="ll-chip ll-chip--amber" data-testid="tracker-alert-badge">
                {flaggedDevices > 0
                  ? `◆ ${flaggedDevices} ${plural(flaggedDevices, 'DEVICE', 'DEVICES')} FLAGGED`
                  : '◆ PATTERN FLAGGED'}
              </span>
            </div>
            <h2 class="ll-card-title">Signs your car may be tracked</h2>

            <ul class="ll-findings">
              {f1Flagged && f1 && insightInline(driverInsight) && driverInsight && (
                <li class="ll-finding-row" data-testid="driver-finding-f1">
                  <span class="ll-finding-icon" aria-hidden="true">
                    <MoonIcon size={18} />
                  </span>
                  <DriverInsightCard insight={driverInsight} inline />
                </li>
              )}
              {f1Flagged && f1 && !insightInline(driverInsight) && (
                <li class="ll-finding-row" data-testid="driver-finding-f1">
                  <span class="ll-finding-icon" aria-hidden="true">
                    <MoonIcon size={18} />
                  </span>
                  <div>
                    <div class="ll-finding-title">
                      {f1.count} overnight cloud checks
                    </div>
                    <div class="ll-finding-sub" data-testid="synthetic-week-label">
                      {String(f1.window_start_h ?? 0).padStart(2, '0')}:00–
                      {String(f1.window_end_h ?? 5).padStart(2, '0')}:00 · over {f1.nights}{' '}
                      {plural(f1.nights ?? 0, 'night', 'nights')} ·{' '}
                      {f1.synthetic || historySynthetic ? 'synthetic week (simulated)' : 'past 7 days'}
                    </div>
                    <div class="ll-finding-cite">
                      From signed records #{f1.seq_from} to #{f1.seq_to}
                    </div>
                  </div>
                </li>
              )}

              {flaggedBle.map((tag) => (
                <li key={tag.tag} class="ll-finding-row">
                  <span class="ll-finding-icon" aria-hidden="true">
                    <RadarIcon size={18} />
                  </span>
                  <div>
                    <div class="ll-finding-title">Bluetooth tag follows your car</div>
                    <div class="ll-finding-sub">
                      {/* DQ X5: simulator counts carry "simulated" on their own line */}
                      {bleTrips(tag).trips} {plural(bleTrips(tag).trips, 'trip', 'trips')} over {bleTrips(tag).days}{' '}
                      {bleTrips(tag).days === 1 ? 'day' : 'days'} (simulated) · not one of your devices
                    </div>
                  </div>
                </li>
              ))}

              {flaggedObd.map((dev) => (
                <li key={dev.device} class="ll-finding-row">
                  <span class="ll-finding-icon" aria-hidden="true">
                    <PortIcon size={18} />
                  </span>
                  <div>
                    <div class="ll-finding-title">Port device asks for location</div>
                    <div class="ll-finding-sub"><Count n={obdRequests(dev)} /> {plural(obdRequests(dev), 'request', 'requests')} so far (simulated)</div>
                  </div>
                </li>
              ))}
            </ul>

            <div class="ll-alert-actions">
              {flaggedObd.length > 0 ? (
                <button
                  type="button"
                  class="ll-btn ll-btn--outline"
                  data-testid="driver-block-port-btn"
                  disabled={busyAction !== null || linkLost}
                  {...lockAttrs(linkLost)}
                  onClick={() => setConfirmBlockOpen(true)}
                >
                  <LockIcon size={15} />
                  <span>Block the port device</span>
                </button>
              ) : blockedObd.length > 0 ? (
                <>
                  <span class="ll-chip ll-chip--green">⊘ PORT DEVICE BLOCKED</span>
                  {!obdUnblockPending && (
                    <button
                      type="button"
                      class="ll-btn ll-btn--outline"
                      data-testid="driver-unblock-port-btn"
                      disabled={busyAction !== null || linkLost}
                      {...lockAttrs(linkLost)}
                      onClick={() => void onControl('obd_unblock')}
                    >
                      Unblock…
                    </button>
                  )}
                </>
              ) : null}
              {!insightInline(driverInsight) && (
                <span class="ll-chip ll-chip--muted">○ RULE-BASED WORDING</span>
              )}
              {state.mode !== 'sharing' && (
                <button
                  type="button"
                  class="ll-btn-link"
                  onClick={() => setReviewExpanded(false)}
                >
                  Hide details
                </button>
              )}
            </div>

            {obdUnblockPending && (
              <div class="ll-obd-pending" role="status" data-testid="driver-obd-unblock-pending">
                <ConsoleIcon size={18} />
                <div>
                  <div class="ll-obd-pending-title">Unblock requested</div>
                  <div class="ll-obd-pending-sub">
                    Unblocking the port device needs the in-car control, so it can't be done through
                    the car's app or web service. Confirm on the in-car control to unblock it; until then it stays
                    blocked. Expires by itself after 15 s if not confirmed.
                  </div>
                  <div class="ll-pending-demo">
                    Demo: the QNX console stands in for the in-car control.
                    {state.source === 'mock' ? ' Mock data: no QNX console is connected.' : ''}
                  </div>
                </div>
              </div>
            )}

            {confirmBlockOpen && (
              <div class="ll-confirm-box" role="alertdialog" aria-label="Confirm blocking port device">
                <p>
                  Block this diagnostic port device from requesting location? You can review it
                  anytime.
                </p>
                <div class="ll-confirm-actions">
                  <button
                    type="button"
                    class="ll-btn ll-btn--danger"
                    data-testid="confirm-block-port-btn"
                    disabled={busyAction !== null || linkLost}
                    {...lockAttrs(linkLost)}
                    onClick={() => void handleConfirmBlock()}
                  >
                    Block device
                  </button>
                  <button
                    type="button"
                    class="ll-btn ll-btn--outline"
                    onClick={() => setConfirmBlockOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <p class="ll-safety-note">
              If someone may be monitoring you, removing a device suddenly can alert them. Consider
              a safety plan with a support service first.
            </p>
          </section>
        ) : showCompactTrackerSummary ? (
          <section class="ll-tracker-compact" data-testid="driver-tracker-summary">
            <div class="ll-alert-top">
              <h2 class="ll-compact-title" data-testid="tracker-compact-count">
                {flaggedDevices} {plural(flaggedDevices, 'device', 'devices')} flagged
              </h2>
              <span class="ll-chip ll-chip--amber">◆ FLAGGED</span>
            </div>
            <ul class="ll-compact-list">
              {flaggedBle.map((tag) => (
                <li key={tag.tag} class="ll-compact-item">
                  <span class="ll-finding-icon ll-finding-icon--sm" aria-hidden="true">
                    <RadarIcon size={15} />
                  </span>
                  <span>Bluetooth tag · {bleTrips(tag).trips} {plural(bleTrips(tag).trips, 'trip', 'trips')} with your car (simulated)</span>
                </li>
              ))}
              {flaggedObd.map((dev) => (
                <li key={dev.device} class="ll-compact-item">
                  <span class="ll-finding-icon ll-finding-icon--sm" aria-hidden="true">
                    <PortIcon size={15} />
                  </span>
                  <span>Port device · <Count n={obdRequests(dev)} /> location {plural(obdRequests(dev), 'request', 'requests')} (simulated)</span>
                </li>
              ))}
              {blockedObd.length > 0 && (
                <li class="ll-compact-item">
                  <span class="ll-finding-icon ll-finding-icon--sm is-green" aria-hidden="true">
                    <LockIcon size={15} />
                  </span>
                  <span>
                    Port device blocked
                    {obdUnblockPending ? ' · unblock waiting for the in-car control' : ''}
                  </span>
                </li>
              )}
            </ul>
            <button
              type="button"
              class="ll-btn ll-btn--outline"
              data-testid="driver-review-block-btn"
              onClick={() => setReviewExpanded(true)}
            >
              <LockIcon size={15} />
              <span>Review and block…</span>
            </button>
          </section>
        ) : (
          <section class="ll-tracker-calm" data-testid="driver-tracker-calm">
            <span class="ll-calm-icon" aria-hidden="true">
              <RadarIcon size={18} />
            </span>
            <div>
              <h2 class="ll-compact-title">Tracker check: nothing flagged</h2>
              {watchingBle.length > 0 ? (
                <>
                  <p class="ll-card-body">
                    Watching {watchingBle.length === 1 ? 'one' : watchingBle.length} unknown
                    Bluetooth {watchingBle.length === 1 ? 'tag' : 'tags'}, seen on{' '}
                    {bleTrips(watchingBle[0]).trips}{' '}
                    {bleTrips(watchingBle[0]).trips === 1 ? 'trip' : 'trips'} so far (simulated).
                  </p>
                  <span class="ll-chip ll-chip--watching" data-testid="driver-watching-chip">
                    ◌ WATCHING
                  </span>
                </>
              ) : (
                <p class="ll-card-body">
                  No unknown Bluetooth tags or diagnostic port devices flagged.
                </p>
              )}
            </div>
          </section>
        )}

        {/* T-WEB-5: the insight the QNX referee accepted, in plain words */}
        {driverInsight && !(showFullDiscoveryAlert && insightInline(driverInsight)) && (
          <DriverInsightCard insight={driverInsight} />
        )}

        {/* PROOF TEASER OR PLACEHOLDER SLOT (when not in Unfollow) */}
        {!state.proof && (
          showFullDiscoveryAlert ? (
            <div class="ll-proof-teaser" data-testid="proof-teaser">
              <ChainIcon size={15} />
              <span>Proof it is off · starts when you turn on Unfollow</span>
            </div>
          ) : (
            <section class="ll-proof-slot" data-testid="proof-slot">
              <div class="ll-card-eyebrow">PROOF IT IS OFF</div>
              <h2 class="ll-slot-title">
                {state.mode === 'discreet'
                  ? 'Proof applies in Unfollow'
                  : 'Starts when Unfollow is on'}
              </h2>
              <p class="ll-card-body">
                The car signs a record of the switch and counts every attempt it refuses.
              </p>
            </section>
          )
        )}

        {/* SOS READY (when SOS not released) */}
        {!state.sos_released && (
          <section class="ll-sos-ready" data-testid="driver-sos-ready">
            <span class="ll-calm-icon" aria-hidden="true">
              <BeaconIcon size={18} />
            </span>
            <div>
              <h2 class="ll-compact-title">SOS ready</h2>
              <p class="ll-card-body">
                Emergency SOS (simulated) gets your exact location only after a crash, even in Unfollow.
              </p>
            </div>
          </section>
        )}
        {!consoleLeft && mockConsole}
      </aside>
    </main>
  );
}
