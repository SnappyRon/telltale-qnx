import type { AppNotice, ObdUnblockPending, RefereeRejection } from '../App';
import { isRequestReceipt, requestOutcomes } from '../requests';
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
  CloudIcon,
  LockIcon,
  PinIcon,
  PortIcon,
  RadarIcon,
  RestartIcon,
  LayersIcon,
  ShieldIcon,
} from './Icons';
import { REJECTION_MIN_HOLD_MS, REJECTION_WINDOW_MS, XrayFactsPanel, XrayRefereeBand } from './AiInsights';
import {
  COUNT_SETTLE_MIN_MS,
  Count,
  PACKET_MIN_MS,
  Segs,
  fmtUptime,
  lockAttrs,
  plural,
  syntheticLabel,
  useThrottledKey,
} from '../format';

export interface XrayCrashInfo {
  latencyUs: number | null;
  e2eLatencyUs: number | null;
  tsMs: number | null;
}

export interface XrayRestartInfo {
  modeRestored: PrivacyMode | null;
  prevPid: number | null;
  downtimeMs: number | null;
  atMs: number | null;
}

export interface XrayDisclosurePulse {
  seq: number;
  tsMs: number;
}

interface XrayViewProps {
  state: TelltaleState;
  ledger: ReadonlyArray<LedgerEntry>;
  liveVerify: LedgerVerifyResult | null;
  /** DQ X3: the newest receipt seq the last live verify covered (null: unknown). */
  verifiedHeadSeq: number | null;
  tamperVerify: LedgerVerifyResult | null;
  facts: ReadonlyArray<Fact>;
  insights: ReadonlyArray<Insight>;
  lastRejection: RefereeRejection | null;
  rejectedTotal: number;
  obdUnblockPending: ObdUnblockPending | null;
  confirmRefusal: { client: string; tsMs: number } | null;
  tamperAtMs: number | null;
  crashAtMs: number | null;
  onBadAiAnswer: () => Promise<void>;
  historySynthetic: boolean;
  crashInfo: XrayCrashInfo;
  restartInfo: XrayRestartInfo;
  guardianRestartRecent: boolean;
  /** DQ W1: no fresh data from the hub; nothing below may read as live. */
  linkLost: boolean;
  lastEventTsByClient: Partial<Record<ClientId, number>>;
  lastDisclosureByClient: Partial<Record<ClientId, XrayDisclosurePulse>>;
  recentCloudRefusalTimestamps: ReadonlyArray<number>;
  /** DQ-3b 3: browser time of the last mode change seen (SSE or poll); null before any. */
  modeChangedAtMs: number | null;
  nowMs: number;
  notice: AppNotice | null;
  busyAction: ControlAction | null;
  onControl: (action: ControlAction) => Promise<void>;
  onVerify: () => Promise<void>;
}

function formatHms(tsMs: number): string {
  const d = new Date(tsMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function modeLabel(m: PrivacyMode): string {
  if (m === 'unfollow') return 'Unfollow';
  if (m === 'discreet') return 'Discreet';
  return 'Sharing';
}

export function XrayView({
  state,
  ledger,
  liveVerify,
  verifiedHeadSeq,
  tamperVerify,
  facts,
  insights,
  lastRejection,
  rejectedTotal,
  obdUnblockPending,
  confirmRefusal,
  tamperAtMs,
  crashAtMs,
  onBadAiAnswer,
  historySynthetic,
  crashInfo,
  restartInfo,
  guardianRestartRecent,
  linkLost,
  lastEventTsByClient,
  lastDisclosureByClient,
  recentCloudRefusalTimestamps,
  modeChangedAtMs,
  nowMs,
  notice,
  busyAction,
  onControl,
  onVerify,
}: XrayViewProps) {
  const navFlow = state.flows.find((f) => f.client === 'navigation') ?? {
    client: 'navigation' as const,
    precision: 'exact' as const,
    served: 0,
    refused: 0,
    leaves_car: false,
  };
  const cloudFlow = state.flows.find((f) => f.client === 'cloud') ?? {
    client: 'cloud' as const,
    precision: 'none' as const,
    served: 0,
    refused: 0,
    leaves_car: true,
  };
  const insurerFlow = state.flows.find((f) => f.client === 'insurer') ?? {
    client: 'insurer' as const,
    precision: 'speed' as const,
    served: 0,
    refused: 0,
    leaves_car: true,
  };
  const sosFlow = state.flows.find((f) => f.client === 'sos') ?? {
    client: 'sos' as const,
    precision: 'none' as const,
    served: 0,
    refused: 0,
    leaves_car: true,
  };

  const timingTag = state.source === 'mock' ? '(mock)' : '(emulated)';
  // DQ X6: motion is rate-limited. A packet replays at most once per lane per 15 s and the refused
  // count settles at most once per 5 s; the values themselves always render immediately.
  // DQ-3b 5: during a refusal storm the storm is the event on screen; routine lane packets hold
  // still (their served counts still update at once), so the X-ray stays under 10 % animated frames.
  const stormNow = recentCloudRefusalTimestamps.filter((t) => nowMs - t <= 10_000).length >= 4;
  const cloudPacketKey = useThrottledKey(lastDisclosureByClient.cloud?.seq, PACKET_MIN_MS, stormNow);
  const insurerPacketKey = useThrottledKey(lastDisclosureByClient.insurer?.seq, PACKET_MIN_MS, stormNow);
  const sosPacketKey = useThrottledKey(lastDisclosureByClient.sos?.seq, PACKET_MIN_MS, stormNow);
  const refusedSettleKey = useThrottledKey(state.proof?.refused, COUNT_SETTLE_MIN_MS);
  const copyTamperCaught = tamperVerify !== null && !tamperVerify.ok;
  const liveVerifyFailed = liveVerify !== null && !liveVerify.ok;
  // DQ W2: "verified" only after a successful live verify.
  const liveVerifyOk = liveVerify?.ok === true;

  const recentRefusals10s = recentCloudRefusalTimestamps.filter((t) => nowMs - t <= 10_000);
  const burstTicks = Math.min(recentRefusals10s.length, 9);

  // Latest mode receipt seq
  const latestModeEntry = [...ledger]
    .reverse()
    .find((e) => e.client === 'driver' && e.precision === 'mode');
  const headEntry = ledger.length > 0 ? ledger[ledger.length - 1] : null;
  const outcomes = requestOutcomes(ledger);
  // DQ X3: never report a verified count older than the newest receipt on screen without saying so.
  const verifyAsOf =
    headEntry && verifiedHeadSeq !== null && headEntry.seq > verifiedHeadSeq ? ` · as of #${verifiedHeadSeq}` : '';

  const verifiedEntries = liveVerify?.entries ?? ledger.length;

  // Dynamic schematic headline & subtitle
  let headline = "Location flows through /dev/location, gated by each caller's uid.";
  let subline = 'locd inspects ConnectClientInfo on every read and enforces precision per uid.';

  // G2-D2: the newest "moment" wins the headline (each one also times out), so every scene of the
  // demo gets its own headline instead of the tamper test sticking.
  type Moment = 'tamper' | 'rejection' | 'restart' | 'crash';
  const moments: Array<{ kind: Moment; at: number }> = [];
  if (copyTamperCaught && tamperAtMs !== null && nowMs - tamperAtMs < 60_000) moments.push({ kind: 'tamper', at: tamperAtMs });
  // DQ-3b 3 (W9): an AI rejection holds the headline for at least 5 s; after that a held request,
  // an active refusal burst or a newer mode change outranks it, and its red card decays.
  const refusalBurstActive = state.mode === 'unfollow' && recentRefusals10s.length >= 4;
  const rejectionOutranked =
    lastRejection !== null &&
    nowMs - lastRejection.localMs > REJECTION_MIN_HOLD_MS &&
    (Boolean(state.pending) ||
      refusalBurstActive ||
      (modeChangedAtMs !== null && modeChangedAtMs > lastRejection.localMs));
  if (lastRejection !== null && nowMs - lastRejection.localMs < REJECTION_WINDOW_MS && !rejectionOutranked) {
    moments.push({ kind: 'rejection', at: lastRejection.localMs });
  }
  if (guardianRestartRecent && restartInfo.atMs !== null) moments.push({ kind: 'restart', at: restartInfo.atMs });
  if (state.sos_released) moments.push({ kind: 'crash', at: crashAtMs ?? 0 });
  const newestMoment = moments.sort((a, b) => b.at - a.at)[0] ?? null;
  // DQ W9 (UIUX-04): a held request outranks every moment older than 5 s, and only the moment
  // holding the headline keeps alert styling; the others decay to a neutral "earlier" line.
  const moment =
    newestMoment && !(state.pending && nowMs - newestMoment.at > 5_000) ? newestMoment.kind : null;
  // The copy-tamper ticket may stay red for its 60 s window (one element); everything else that is
  // red belongs to the moment on screen.
  const tamperRecent = copyTamperCaught && tamperAtMs !== null && nowMs - tamperAtMs < 60_000;
  // The EACCES chip belongs to the held request it refused: alert styling only while that request is
  // still held (and for at most 20 s); then it is an "earlier" line.
  const confirmRefusalActive =
    confirmRefusal !== null &&
    (Boolean(state.pending) || obdUnblockPending !== null) &&
    nowMs - confirmRefusal.tsMs < 20_000;

  if (moment === 'rejection') {
    headline = 'An AI answer was rejected before it reached the driver.';
    subline =
      'The QNX referee found numbers that are not placeholders for facts, so the wording is never shown.';
  } else if (moment === 'tamper') {
    headline = `Tamper test: an edited copy of the log is caught at entry #${tamperVerify?.bad_entry ?? '?'}.`;
    subline = 'The test changed a copy of the ledger. Its MAC no longer matches. The live ledger still verifies.';
  } else if (moment === 'crash') {
    headline =
      cloudFlow.precision === 'none'
        ? 'Crash: SOS has your exact location. The cloud is still cut off.'
        : 'Crash: SOS has your exact location.';
    subline = "crashd's FIFO 40 pulse woke locd, which replied to the reply-blocked SOS read with the exact fix.";
  } else if (moment === 'restart') {
    headline = `The guardian was killed and came back with ${modeLabel(state.mode)} still on.`;
    subline = 'tt_super saw locd die and respawned it. locd reloaded the saved mode before serving any read (fail-closed).';
  } else if (state.pending) {
    headline = `Resume ${state.pending.mode} is held at the gate until the car confirms.`;
    subline = `locd keeps ${modeLabel(state.mode)} in force. Only uid 205, the in-car control, can confirm through /dev/location-confirm.`;
  } else if (refusalBurstActive) {
    headline = 'The carmaker app keeps retrying. Every read is refused.';
    subline = 'Each attempt arrives with kernel uid 220 and gets EACCES from locd. Refusals are signed in 30 s summaries.';
  } else if (state.mode === 'unfollow') {
    headline = 'The cloud is cut off. Only the insurer gets speed.';
    subline = "Unfollow bumped the generation counter: the cloud's already-open handle now gets EACCES on every read.";
  } else if (state.mode === 'discreet') {
    headline = 'Discreet: the cloud gets city-level precision only (~11 km).';
    subline = 'Open handles stay valid (no generation bump); locd rounds coordinates before returning.';
  }

  // OBD & BLE devices (M1 strict 3-state chips)
  const unknownDongle = state.obd.find((d) => d.device === 'unknown-dongle') ?? state.obd[0];
  const unknownBle = state.ble.find((b) => !b.known);
  const knownBleNames = state.ble
    .filter((b) => b.known)
    .map((b) => b.tag)
    .join(', ');

  // Build receipt tickets window (5 at 1920, 4 at laptop)
  let ticketEntries: LedgerEntry[] = [];
  if (tamperRecent && tamperVerify?.bad_entry != null) {
    const idx = ledger.findIndex((e) => e.seq === tamperVerify.bad_entry);
    if (idx >= 0) {
      const start = Math.max(0, Math.min(idx - 2, ledger.length - 5));
      ticketEntries = ledger.slice(start, start + 5);
    }
  }
  if (ticketEntries.length === 0) {
    const anchor = state.proof
      ? ledger.find((e) => e.seq === state.proof?.since_seq)
      : latestModeEntry;
    const tail = ledger.filter((e) => e.seq !== anchor?.seq).slice(anchor ? -4 : -5);
    ticketEntries = anchor ? [anchor, ...tail] : tail;
  }

  // SOS timeline marker position
  const showTimeline =
    state.sos_released &&
    crashInfo.latencyUs !== null &&
    crashInfo.e2eLatencyUs !== null &&
    crashInfo.e2eLatencyUs > 0;
  const releasePct = showTimeline
    ? Math.max(8, Math.min(92, Math.round((crashInfo.latencyUs! / crashInfo.e2eLatencyUs!) * 100)))
    : 34;

  // Compact proof card when SOS or Restart card is prominent at top of right rail
  const compactProof = state.sos_released || guardianRestartRecent;

  return (
    <div class="ll-xray-wrap" data-testid="xray-view">
      {/* LAPTOP SUMMARY STRIP (<= 1520px replaces left rail) */}
      <div class="ll-xray-strip" aria-label="Mode and device summary">
        <div class="ll-strip-mode">
          <div class="ll-strip-mode-meta">
            <span class="ll-eyebrow">MODE</span>
            <strong>{modeLabel(state.mode)}</strong>
          </div>
          <div class="ll-xray-seg" role="group" aria-label="Privacy mode (compact)">
            {(
              [
                { id: 'sharing', label: 'Sharing', action: 'unfollow_off' },
                { id: 'discreet', label: 'Discreet', action: 'unfollow_discreet' },
                { id: 'unfollow', label: 'Unfollow', action: 'unfollow_on' },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                class={`ll-xseg-btn ${state.mode === seg.id ? `is-active is-sel-${seg.id}` : ''} ${
                  state.pending?.mode === seg.id ? 'is-pending' : ''
                }`}
                aria-pressed={state.mode === seg.id}
                disabled={busyAction !== null || linkLost}
                {...lockAttrs(linkLost)}
                onClick={() => void onControl(seg.action)}
              >
                {seg.label}
              </button>
            ))}
          </div>
        </div>

        <div class="ll-strip-dev">
          <span
            class={`ll-xdev-icon ${unknownDongle?.status === 'flagged' ? 'is-amber' : ''}`}
            aria-hidden="true"
          >
            <PortIcon size={15} />
          </span>
          <div class="ll-strip-dev-copy">
            <div class="ll-mono-sm">/dev/obd · uid {unknownDongle?.uid ?? 270}</div>
            <div class="ll-muted-sm">
              {/* DQ-3b 4 (X5): the finding itself says it is simulated. */}
              <Segs parts={[<><Count n={unknownDongle?.requests ?? 0} /> req</>, `OBD PID ${unknownDongle?.last_pid ?? 'vin'}`, 'simulated']} />
            </div>
          </div>
          {unknownDongle?.status === 'flagged' ? (
            <button
              type="button"
              class="ll-btn ll-btn--outline ll-btn--sm"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onControl('obd_block')}
            >
              Block uid {unknownDongle.uid}
            </button>
          ) : unknownDongle?.status === 'blocked' ? (
            obdUnblockPending ? (
              <span class="ll-chip ll-chip--cyan" data-testid="xray-obd-unblock-held">⧗ UNBLOCK HELD · UID 205</span>
            ) : (
              <span class="ll-chip ll-chip--green">⊘ BLOCKED</span>
            )
          ) : (
            <span class="ll-chip ll-chip--muted">○ KNOWN</span>
          )}
        </div>

        <div class="ll-strip-dev">
          <span
            class={`ll-xdev-icon ${unknownBle?.status === 'flagged' ? 'is-amber' : ''}`}
            aria-hidden="true"
          >
            <RadarIcon size={15} />
          </span>
          <div class="ll-strip-dev-copy">
            <div class="ll-mono-sm">/dev/ble · {unknownBle?.tag ?? 'known'}</div>
            <div class="ll-muted-sm">
              {unknownBle ? (
                <Segs
                  parts={[
                    <><Count n={unknownBle.trips_seen} /> {plural(unknownBle.trips_seen, 'trip', 'trips')}</>,
                    <><Count n={unknownBle.days} /> {plural(unknownBle.days, 'day', 'days')}</>,
                    'simulated',
                  ]}
                />
              ) : (
                'all tags known · simulated'
              )}
            </div>
          </div>
          {unknownBle?.status === 'flagged' ? (
            <span class="ll-chip ll-chip--amber">◆ FLAGGED</span>
          ) : unknownBle && !unknownBle.known && unknownBle.status === 'monitoring' ? (
            <span class="ll-chip ll-chip--watching">◌ WATCHING</span>
          ) : (
            <span class="ll-chip ll-chip--muted">○ KNOWN</span>
          )}
        </div>
      </div>

      {/* MAIN 3-COLUMN BODY (2-column at laptop <= 1520px) */}
      <main class="ll-xray-main">
        {/* LEFT RAIL (desktop 1920) */}
        <aside class="ll-xray-left" aria-label="Mode and device resource managers">
          <section class="ll-xpanel">
            <div class="ll-eyebrow">MODE · /DEV/LOCATION-CTL</div>
            <div class="ll-xmode-head">
              <strong class="ll-xmode-title">{modeLabel(state.mode)}</strong>
              {latestModeEntry && (
                <span class="ll-mono-muted">set at receipt #{latestModeEntry.seq}</span>
              )}
            </div>
            <div class="ll-xray-seg" role="group" aria-label="Privacy mode">
              {(
                [
                  { id: 'sharing', label: 'Sharing', action: 'unfollow_off' },
                  { id: 'discreet', label: 'Discreet', action: 'unfollow_discreet' },
                  { id: 'unfollow', label: 'Unfollow', action: 'unfollow_on' },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  class={`ll-xseg-btn ${state.mode === seg.id ? `is-active is-sel-${seg.id}` : ''} ${
                    state.pending?.mode === seg.id ? 'is-pending' : ''
                  }`}
                  aria-pressed={state.mode === seg.id}
                  disabled={busyAction !== null || linkLost}
                  {...lockAttrs(linkLost)}
                  onClick={() => void onControl(seg.action)}
                >
                  {seg.label}
                </button>
              ))}
            </div>
            {state.pending ? (
              <div class="ll-xheld-box" role="status" data-testid="xray-pending-box">
                {/* DQ W8: one row plus one line, so a held request fits the 1920×1080 frame. */}
                <div class="ll-xheld-top">
                  {/* DQ X4: the locd banner is this view's one HELD marker; this is plain text. */}
                  <span class="ll-mono-sm">Request #{state.pending.seq} in locd</span>
                  <button
                    type="button"
                    class="ll-btn ll-btn--outline ll-btn--sm"
                    disabled={busyAction !== null || linkLost}
                    {...lockAttrs(linkLost)}
                    onClick={() => void onControl('cancel_request')}
                  >
                    Cancel
                  </button>
                </div>
                <p class="ll-xheld-desc">
                  → {state.pending.mode}. Only a uid 205 confirm commits; others get EACCES; 15 s.
                </p>
              </div>
            ) : (
              <p class="ll-xpanel-note">
                Tightening applies at once. Loosening is held in locd until uid 205 confirms in the
                car.
              </p>
            )}
          </section>

          <section class="ll-xpanel">
            <div class="ll-eyebrow">/DEV/OBD · OBD_GW · SIMULATED DEVICES</div>
            <ul class="ll-xdev-list">
              {state.obd.map((dev) => (
                <li key={dev.device} class="ll-xdev-row">
                  <div class="ll-xdev-top">
                    <span
                      class={`ll-xdev-icon ${dev.status === 'flagged' ? 'is-amber' : ''}`}
                      aria-hidden="true"
                    >
                      <PortIcon size={15} />
                    </span>
                    <div class="ll-xdev-body">
                      <div class="ll-xdev-head">
                        <span class="ll-mono-strong">{dev.device}</span>
                        {dev.status === 'flagged' ? (
                          <span class="ll-chip ll-chip--amber">◆ FLAGGED</span>
                        ) : dev.status === 'blocked' ? (
                          <span class="ll-chip ll-chip--green">⊘ BLOCKED</span>
                        ) : (
                          <span class="ll-chip ll-chip--muted">○ KNOWN</span>
                        )}
                      </div>
                      <div class="ll-mono-muted">
                        <Segs parts={[`uid ${dev.uid}`, `OBD PID ${dev.last_pid}`, <><Count n={dev.requests} /> req</>]} />
                      </div>
                      {dev.status === 'flagged' && (
                        <>
                          <div class="ll-muted-sm">logged, flagged; blocked when you confirm</div>
                          <button
                            type="button"
                            class="ll-btn ll-btn--outline ll-btn--sm ll-mt-8"
                            data-testid="xray-block-obd-btn"
                            disabled={busyAction !== null || linkLost}
                            {...lockAttrs(linkLost)}
                            onClick={() => void onControl('obd_block')}
                          >
                            <LockIcon size={14} />
                            <span>Block uid {dev.uid}</span>
                          </button>
                        </>
                      )}
                      {dev.status === 'blocked' && !obdUnblockPending && (
                        <button
                          type="button"
                          class="ll-btn ll-btn--outline ll-btn--sm ll-mt-8"
                          data-testid="xray-unblock-obd-btn"
                          disabled={busyAction !== null || linkLost}
                          {...lockAttrs(linkLost)}
                          onClick={() => void onControl('obd_unblock')}
                        >
                          Unblock uid {dev.uid}
                        </button>
                      )}
                      {dev.status === 'blocked' && obdUnblockPending && (
                        <div class="ll-obd-held" role="status" data-testid="xray-obd-unblock-pending">
                          <span class="ll-chip ll-chip--cyan">⧗ HELD IN LOCD</span>
                          <span class="ll-muted-sm">
                            unblock{obdUnblockPending.seq !== null ? ` · receipt #${obdUnblockPending.seq}` : ''} ·
                            needs the uid 205 confirm in the car · 15 s
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section class="ll-xpanel">
            <div class="ll-eyebrow">/DEV/BLE · BLE_SIM (SIMULATED)</div>
            <ul class="ll-xdev-list">
              {state.ble
                .filter((b) => !b.known)
                .map((tag) => (
                  <li key={tag.tag} class="ll-xdev-row">
                    <div class="ll-xdev-top">
                      <span
                        class={`ll-xdev-icon ${tag.status === 'flagged' ? 'is-amber' : ''}`}
                        aria-hidden="true"
                      >
                        <RadarIcon size={15} />
                      </span>
                      <div class="ll-xdev-body">
                        <div class="ll-xdev-head">
                          <span class="ll-mono-strong">{tag.tag}</span>
                          {tag.status === 'flagged' ? (
                            <span class="ll-chip ll-chip--amber">◆ FLAGGED</span>
                          ) : tag.status === 'monitoring' ? (
                            <span class="ll-chip ll-chip--watching">◌ WATCHING</span>
                          ) : (
                            <span class="ll-chip ll-chip--muted">○ KNOWN</span>
                          )}
                        </div>
                        <div class="ll-mono-muted">
                          <Segs
                            parts={[
                              <>trips <Count n={tag.trips_seen} /></>,
                              <>days <Count n={tag.days} /></>,
                              tag.status === 'flagged' ? 'flagged (≥3 trips, not known)' : 'watching (<3 trips, not known)',
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              {knownBleNames && (
                <li class="ll-xdev-row">
                  <div class="ll-xdev-top">
                    <span class="ll-xdev-icon" aria-hidden="true">
                      <RadarIcon size={15} />
                    </span>
                    <div class="ll-xdev-body">
                      <div class="ll-xdev-head">
                        <span class="ll-mono-strong">{knownBleNames}</span>
                        <span class="ll-chip ll-chip--muted">○ KNOWN</span>
                      </div>
                      <div class="ll-muted-sm">known devices</div>
                    </div>
                  </div>
                </li>
              )}
            </ul>
          </section>

          <XrayFactsPanel facts={facts} historySynthetic={historySynthetic} />
        </aside>

        {/* CENTER SCHEMATIC */}
        <section
          class="ll-xray-center"
          role="region"
          aria-label="QNX data-flow schematic"
          data-testid="xray-schematic"
        >
          <div class="ll-xhero">
            <div class="ll-eyebrow">WHO GETS YOUR LOCATION · UNDER THE HOOD</div>
            <h1 class="ll-xheadline">{headline}</h1>
            {/* DQ W3: a notice takes the subline's slot for 4 s; it never covers the headline. */}
            {notice ? (
              <p key={notice.tsMs} class="ll-xsubline ll-hero-notice" role="status" data-testid="app-notice">
                {notice.text}
              </p>
            ) : (
              <p class="ll-xsubline">{subline}</p>
            )}
          </div>

          <div class="ll-schem-headers">
            <span>SOURCE</span>
            <span>GUARDIAN · LAST VERDICT</span>
            <span />
            <span>CLIENT · KERNEL UID</span>
            <span>RECIPIENT</span>
          </div>

          {/* Supervisor + in-car control -> locd connector row */}
          <div class="ll-schem-top-row">
            <div />
            <div class="ll-super-wrap">
              <div
                class={`ll-super-chip ${guardianRestartRecent ? 'is-cyan' : ''}`}
                data-testid="xray-super-chip"
              >
                <RestartIcon size={14} />
                <span class="ll-super-text">
                  <span class="ll-mono-strong">tt_super FIFO 30</span>
                  <span class={guardianRestartRecent ? 'is-cyan' : 'll-muted-sm'}>
                    {' · '}
                    {linkLost
                      ? '— no data'
                      : guardianRestartRecent
                        ? 'death pulse → respawned'
                        : 'death pulse → respawn'}
                  </span>
                </span>
              </div>
              <div
                class={`ll-hmi-branch ${state.pending || obdUnblockPending ? 'is-active' : ''}`}
                data-testid="xray-incar-connector"
              >
                <span class="ll-hmi-wire" aria-hidden="true" />
                <div class={`ll-hmi-chip ${state.pending || obdUnblockPending ? 'is-active' : ''}`}>
                  <span class="ll-mono-sm">in-car control · uid 205</span>
                  <span class="ll-mono-cyan">→ /dev/location-confirm → locd</span>
                </div>
              </div>
              {confirmRefusal && confirmRefusalActive && (
                <div class="ll-hmi-refused" role="status" data-testid="xray-confirm-refused">
                  <span class="ll-mono-sm is-red">✕ {confirmRefusal.client.replace('-', ' ')} · EACCES</span>
                  <span class="ll-muted-sm">not-in-car · {formatHms(confirmRefusal.tsMs)}</span>
                </div>
              )}
              {confirmRefusal && !confirmRefusalActive && (
                <span class="ll-muted-sm" data-testid="xray-confirm-refused-earlier">
                  Earlier: {confirmRefusal.client.replace('-', ' ')} confirm refused (EACCES) at{' '}
                  {formatHms(confirmRefusal.tsMs)}
                </span>
              )}
            </div>
          </div>

          {/* Main Schematic Grid */}
          <div class="ll-schem-grid">
            {/* SOURCE: gnss_sim */}
            <div class="ll-gnss-col">
              <div class="ll-gnss-card">
                <div class="ll-mono-strong">gnss_sim</div>
                <div class="ll-muted-sm">simulated</div>
                <div class="ll-mono-sm ll-gnss-coords">
                  {state.position.lat.toFixed(4)}
                  <br />
                  {state.position.lon.toFixed(4)}
                </div>
                <div class="ll-mono-muted">{state.position.kmh} km/h</div>
                <div class="ll-mono-cyan ll-gnss-ipc">MsgSend →</div>
              </div>
              <div class="ll-gnss-wire" aria-hidden="true" />
            </div>

            {/* GUARDIAN: locd resource manager box */}
            <div class="ll-locd-box">
              <div class="ll-locd-head">
                <div class="ll-locd-line">
                  <span class="ll-locd-name">locd</span>
                  <span class="ll-mono-muted">FIFO 25</span>
                </div>
                <div class="ll-locd-line">
                  <span class="ll-locd-path">/dev/location</span>
                  <span class="ll-mono-muted">pid {state.guardian.pid}</span>
                </div>
              </div>
              <div class="ll-locd-callout">UID VIA CONNECTCLIENTINFO</div>

              {state.pending && (
                <div class="ll-locd-banner ll-locd-banner--cyan" data-testid="held-marker">
                  ⧗ HELD · #{state.pending.seq} · NEEDS UID 205
                </div>
              )}
              {guardianRestartRecent && (
                <div class="ll-locd-banner ll-locd-banner--green">
                  ✓ RESTARTED · {state.mode.toUpperCase()}
                </div>
              )}

              {/* 4 Gate Verdicts */}
              <div class="ll-verdicts">
                {/* 1. Navigation (counter-bound to S.flows.navigation.served, never E:disclosure) */}
                <div class="ll-verdict ll-verdict--cyan" data-testid="verdict-nav">
                  <span class="ll-verdict-icon is-cyan" aria-hidden="true">✓</span>
                  <div>
                    <div class="ll-verdict-title is-cyan">IN-CABIN · EXACT</div>
                    <div class="ll-verdict-sub">served <Count n={navFlow.served} /></div>
                  </div>
                </div>

                {/* 2. Cloud */}
                <div
                  class={`ll-verdict ${
                    cloudFlow.precision === 'none'
                      ? 'll-verdict--green'
                      : 'll-verdict--amber'
                  }`}
                  data-testid="verdict-cloud"
                >
                  <span
                    class={`ll-verdict-icon ${
                      cloudFlow.precision === 'none' ? 'is-green' : 'is-amber'
                    }`}
                    aria-hidden="true"
                  >
                    {cloudFlow.precision === 'none' ? '×' : '✓'}
                  </span>
                  <div>
                    <div
                      class={`ll-verdict-title ${
                        cloudFlow.precision === 'none' ? 'is-green' : 'is-amber'
                      }`}
                    >
                      {cloudFlow.precision === 'none'
                        ? 'REFUSED · UNFOLLOW'
                        : cloudFlow.precision === 'city'
                          ? 'SERVED · CITY'
                          : 'SERVED · EXACT'}
                    </div>
                    <div class="ll-verdict-sub">
                      {cloudFlow.precision === 'none'
                        ? <Segs parts={[<>×<Count n={cloudFlow.refused} /></>, lastEventTsByClient.cloud ? formatHms(lastEventTsByClient.cloud) : null]} />
                        : lastEventTsByClient.cloud
                          ? formatHms(lastEventTsByClient.cloud)
                          : <>served <Count n={cloudFlow.served} /></>}
                    </div>
                  </div>
                </div>

                {/* 3. Insurer */}
                <div class="ll-verdict" data-testid="verdict-insurer">
                  <span class="ll-verdict-icon is-white" aria-hidden="true">✓</span>
                  <div>
                    <div class="ll-verdict-title">SERVED · SPEED</div>
                    <div class="ll-verdict-sub">
                      {lastEventTsByClient.insurer
                        ? formatHms(lastEventTsByClient.insurer)
                        : <>served <Count n={insurerFlow.served} /></>}
                    </div>
                  </div>
                </div>

                {/* 4. SOS */}
                <div
                  class={`ll-verdict ${state.sos_released ? 'll-verdict--red' : ''}`}
                  data-testid="verdict-sos"
                >
                  <span
                    class={`ll-verdict-icon ${state.sos_released ? 'is-red' : 'is-cyan-outline'}`}
                    aria-hidden="true"
                  >
                    {state.sos_released ? '✓' : '↦'}
                  </span>
                  <div>
                    <div class={`ll-verdict-title ${state.sos_released ? 'is-red' : 'is-cyan'}`}>
                      {state.sos_released ? 'RELEASED · EXACT' : 'REPLY-BLOCKED'}
                    </div>
                    <div class="ll-verdict-sub">
                      {state.sos_released
                        ? lastEventTsByClient.sos
                          ? formatHms(lastEventTsByClient.sos)
                          : 'MsgReply sent'
                        : 'rcvid held (NOREPLY)'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* LANES + CLIENTS + VEHICLE BOUNDARY + RECIPIENTS */}
            <div class="ll-flows-col">
              <div class="ll-boundary-line" aria-hidden="true">
                <div class="ll-boundary-tag">
                  <strong>VEHICLE BOUNDARY</strong>
                  <span>right of the line leaves the car</span>
                </div>
              </div>

              {/* Row 1: Navigation (card AND Driver display recipient strictly LEFT of vehicle boundary; no packet) */}
              <div class="ll-flow-row">
                <div class="ll-lane">
                  <span class="ll-lane-label is-cyan">EXACT</span>
                  <div class="ll-lane-track ll-lane-track--cyan" aria-hidden="true" />
                </div>
                <div class="ll-client-card ll-client-card--nav">
                  <span class="ll-mono-strong">nav</span>
                  <span class="ll-mono-muted ll-nw"><ShieldIcon size={12} /> uid 210</span>
                </div>
                <div class="ll-nav-incar-recip">
                  <strong class="ll-nav-recip-title">Driver display</strong>
                  <span class="ll-mono-muted ll-nw">served <Count n={navFlow.served} /></span>
                </div>
                <div class="ll-recip" />
              </div>

              {/* Row 2: Cloud */}
              <div class="ll-flow-row">
                <div class="ll-lane">
                  {cloudFlow.precision === 'none' && recentRefusals10s.length > 0 && (
                    <span class="ll-retry-chip" data-testid="xray-retrying-chip">
                      RETRYING · {recentRefusals10s.length} IN 10 S
                    </span>
                  )}
                  <span
                    class={`ll-lane-label ${
                      cloudFlow.precision === 'none' ? 'is-green' : 'is-amber'
                    }`}
                  >
                    {cloudFlow.precision === 'none'
                      ? 'FD REVOKED · EACCES'
                      : cloudFlow.precision === 'city'
                        ? 'CITY · ~11 KM'
                        : 'EXACT'}
                  </span>
                  <div
                    class={`ll-lane-track ${
                      cloudFlow.precision === 'none'
                        ? 'll-lane-track--revoked'
                        : cloudFlow.precision === 'city'
                          ? 'll-lane-track--amber-dashed'
                          : 'll-lane-track--amber'
                    }`}
                    aria-hidden="true"
                  >
                    {cloudFlow.precision === 'none' && <span class="ll-lane-stopbar" />}
                    {cloudFlow.precision !== 'none' && lastDisclosureByClient.cloud && (
                      <span
                        key={`pkt-cloud-${cloudPacketKey}`}
                        class="ll-packet ll-packet--amber"
                      />
                    )}
                    {cloudFlow.precision === 'none' && burstTicks > 0 && (
                      <span class="ll-burst-ticks">
                        {Array.from({ length: burstTicks }).map((_, i) => (
                          <span
                            key={i}
                            class="ll-burst-tick"
                            style={{ animationDelay: `${i * 60}ms` }}
                          />
                        ))}
                      </span>
                    )}
                  </div>
                </div>
                <div class="ll-client-card">
                  <span class="ll-mono-strong">cloud</span>
                  <span class="ll-mono-muted ll-nw"><ShieldIcon size={12} /> uid 220</span>
                </div>
                <div class="ll-lane-out" aria-hidden="true">
                  {cloudFlow.precision !== 'none' && (
                    <div
                      class={`ll-lane-track ${
                        cloudFlow.precision === 'city'
                          ? 'll-lane-track--amber-dashed'
                          : 'll-lane-track--amber'
                      }`}
                    />
                  )}
                </div>
                <div class="ll-recip">
                  <div class="ll-recip-name">Carmaker cloud</div>
                  <div class="ll-recip-sub">owner app</div>
                  <div class="ll-mono-muted">
                    <Segs parts={[<>served <Count n={cloudFlow.served} /></>, <>refused <Count n={cloudFlow.refused} /></>]} />
                  </div>
                </div>
              </div>

              {/* Row 3: Insurer */}
              <div class="ll-flow-row">
                <div class="ll-lane">
                  <span class="ll-lane-label is-amber">SPEED ONLY</span>
                  <div class="ll-lane-track ll-lane-track--amber-dotted" aria-hidden="true">
                    {lastDisclosureByClient.insurer && (
                      <span
                        key={`pkt-insurer-${insurerPacketKey}`}
                        class="ll-packet ll-packet--amber"
                      />
                    )}
                  </div>
                </div>
                <div class="ll-client-card">
                  <span class="ll-mono-strong">insurer</span>
                  <span class="ll-mono-muted ll-nw"><ShieldIcon size={12} /> uid 230</span>
                </div>
                <div class="ll-lane-out" aria-hidden="true">
                  <div class="ll-lane-track ll-lane-track--amber-dotted" />
                </div>
                <div class="ll-recip">
                  <div class="ll-recip-name">Insurer</div>
                  <div class="ll-recip-sub">usage-based policy</div>
                  <div class="ll-mono-muted">
                    <Segs parts={[<>served <Count n={insurerFlow.served} /></>, <>refused <Count n={insurerFlow.refused} /></>]} />
                  </div>
                </div>
              </div>

              {/* Row 4: SOS */}
              <div class="ll-flow-row">
                <div class="ll-lane">
                  <span class={`ll-lane-label ${state.sos_released ? 'is-red' : 'is-cyan'}`}>
                    {state.sos_released ? 'MSGREPLY · EXACT' : 'REPLY-BLOCKED'}
                  </span>
                  <div
                    class={`ll-lane-track ${
                      state.sos_released ? 'll-lane-track--red' : 'll-lane-track--muted-dashed'
                    }`}
                    aria-hidden="true"
                  >
                    {state.sos_released && lastDisclosureByClient.sos && (
                      <span
                        key={`pkt-sos-${sosPacketKey}`}
                        class="ll-packet ll-packet--red"
                      />
                    )}
                  </div>
                </div>
                <div class={`ll-client-card ${state.sos_released ? 'is-red-border' : ''}`}>
                  <div class="ll-client-sos-top">
                    <span class="ll-mono-strong">sos</span>
                    <span class="ll-mono-muted ll-nw">FIFO 35</span>
                  </div>
                  <span class="ll-mono-muted ll-nw"><ShieldIcon size={12} /> uid 240</span>
                </div>
                <div class="ll-lane-out" aria-hidden="true">
                  {state.sos_released && <div class="ll-lane-track ll-lane-track--red" />}
                </div>
                <div class="ll-recip">
                  <div class="ll-recip-name">Emergency SOS (simulated)</div>
                  <div class="ll-recip-sub">
                    {state.sos_released ? 'released by crash pulse' : 'only after a crash'}
                  </div>
                  <div class="ll-mono-muted">
                    <Segs
                      parts={[
                        <>served <Count n={sosFlow.served} /></>,
                        state.sos_released ? <>refused <Count n={sosFlow.refused} /></> : 'reply-blocked',
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* CRASHD BOTTOM ROW */}
          <div class="ll-crashd-row">
            <div />
            <div class={`ll-crashd-chip ${state.sos_released ? 'is-red' : ''}`}>
              <span class="ll-mono-strong">crashd</span>
              <span class="ll-mono-muted">FIFO 40</span>
            </div>
            <div class="ll-crashd-note">
              <span class={`ll-mono-sm ${state.sos_released ? 'is-red' : 'll-text-2'}`}>
                MsgSendPulse · prio 40
              </span>{' '}
              <span class="ll-muted-sm">
                {state.sos_released && crashInfo.latencyUs !== null
                  ? `→ locd releases SOS with MsgReply · ${crashInfo.latencyUs} µs ${timingTag}`
                  : 'a crash wakes the reply-blocked SOS read first'}
              </span>
            </div>
          </div>

          {/* T-WEB-5: facts -> AI wording -> QNX referee -> shown or rejected */}
          <XrayRefereeBand
            facts={facts}
            insights={insights}
            lastRejection={lastRejection}
            rejectedTotal={rejectedTotal}
            nowMs={nowMs}
            rejectionActive={moment === 'rejection'}
            compact={Boolean(state.pending) || guardianRestartRecent}
          />
        </section>

        {/* RIGHT RAIL */}
        <aside class="ll-xray-right" aria-label="Proof, SOS timing, and guardian health">
          {/* SOS RELEASED CARD */}
          {state.sos_released && (
            <section class="ll-card ll-card--sos" role="status" data-testid="xray-sos-card">
              <div class="ll-sos-head">
                <span class="ll-sos-badge-icon" aria-hidden="true">
                  <BeaconIcon size={20} />
                </span>
                <div>
                  <div class="ll-card-eyebrow is-red">SOS · UID 240 · FIFO 35</div>
                  <h2 class="ll-card-title">SOS has your exact location</h2>
                </div>
              </div>
              <p class="ll-muted-sm">crashd pulse → locd MsgReply to the reply-blocked sos read</p>

              {showTimeline && (
                <div class="ll-sos-timeline" aria-hidden="true">
                  <div class="ll-sos-track" />
                  <span class="ll-sos-dot-start" />
                  <span class="ll-sos-dot-release" style={{ left: `${releasePct}%` }} />
                  <span class="ll-sos-dot-end" />
                </div>
              )}

              <div class="ll-sos-metrics">
                {crashInfo.latencyUs !== null && (
                  <div class="ll-sos-metric-row">
                    <span>Pulse → guardian release</span>
                    <strong class="ll-mono-strong" data-testid="sos-latency">
                      {crashInfo.latencyUs} µs {timingTag}
                    </strong>
                  </div>
                )}
                {crashInfo.e2eLatencyUs !== null && (
                  <div class="ll-sos-metric-row">
                    <span>Crash → SOS app has coordinates</span>
                    <strong class="ll-mono-strong" data-testid="sos-e2e-latency">
                      {crashInfo.e2eLatencyUs} µs {timingTag}
                    </strong>
                  </div>
                )}
              </div>

              {cloudFlow.precision === 'none' && (
                <span class="ll-pill ll-pill--green">⊘ CLOUD STILL CUT OFF</span>
              )}
            </section>
          )}

          {/* GUARDIAN RESTART CARD (standalone 4-step card) */}
          {guardianRestartRecent && (
            <section
              class="ll-card ll-card--cyan"
              role="status"
              data-testid="guardian-panel"
            >
              <div class="ll-proof-top">
                <span class="ll-card-eyebrow is-cyan">LOCD · TT_SUPER</span>
                <span class="ll-mono-muted">restarts {state.guardian.restarts}</span>
              </div>
              <h2 class="ll-card-title">Guardian killed and restarted. Privacy kept.</h2>
              <ol class="ll-restart-steps">
                <li>
                  <span class="ll-step-dot">✓</span>
                  <strong>Killed</strong>
                  <span class="ll-mono-muted">pid {restartInfo.prevPid ?? '—'}</span>
                </li>
                <li>
                  <span class="ll-step-dot">✓</span>
                  <strong>Respawned</strong>
                  <span class="ll-mono-muted">pid {state.guardian.pid}</span>
                </li>
                <li>
                  <span class="ll-step-dot">✓</span>
                  <strong>Mode reloaded</strong>
                  <span class="ll-mono-muted">{restartInfo.modeRestored ?? state.mode}</span>
                </li>
                <li>
                  <span class="ll-step-dot">✓</span>
                  <strong>{linkLost ? '— no data' : 'Serving'}</strong>
                  <span class="ll-mono-muted" data-testid="guardian-downtime">
                    {restartInfo.downtimeMs ?? state.guardian.last_restart_ms ?? 0} ms {timingTag}
                  </span>
                </li>
              </ol>
              <p class="ll-muted-sm">
                Fail-closed: a user-space driver restarted without a reboot. Open cloud handles stay
                revoked.
              </p>
            </section>
          )}

          {/* PROOF IT IS OFF CARD (in Unfollow mode) */}
          {state.mode === 'unfollow' && state.proof && (
            compactProof ? (
              <section
                class={`ll-proof-compact ${liveVerifyFailed ? 'proof-card-tampered' : ''}`}
                data-testid="proof-card"
              >
                <div class="ll-proof-compact-left">
                  <span class="ll-proof-compact-num" data-testid="proof-cloud-disclosures">
                    <Count n={state.proof.cloud_disclosures} />
                  </span>
                  <div>
                    <div class="ll-card-eyebrow is-green">
                      PROOF IT IS OFF · since #{state.proof.since_seq}
                    </div>
                    <div class="ll-proof-compact-sub">
                      sent to the cloud ·{' '}
                      <span data-testid="proof-refused-count"><Count n={state.proof.refused} /></span> refused
                    </div>
                  </div>
                </div>
                <span
                  class={`ll-proof-compact-status ${liveVerifyFailed ? 'is-red' : 'is-green'}`}
                  data-testid="proof-verify-status"
                >
                  {liveVerifyFailed ? 'Log altered' : liveVerifyOk ? 'Signed log verified ✓' : linkLost ? '— link lost' : 'Log not checked yet'}
                </span>
              </section>
            ) : (
              <section
                class={`ll-card ll-card--proof ${liveVerifyFailed ? 'proof-card-tampered' : ''}`}
                data-testid="proof-card"
              >
                <div class="ll-proof-top">
                  <span class="ll-card-eyebrow is-green">PROOF IT IS OFF</span>
                  <span class="ll-mono-muted">since #{state.proof.since_seq}</span>
                </div>
                <div class="ll-muted-sm">
                  Since Unfollow at {formatHms(state.proof.since_ts_ms)}
                </div>
                <div class="ll-proof-hero">
                  <span class="ll-proof-num" data-testid="proof-cloud-disclosures">
                    <Count n={state.proof.cloud_disclosures} />
                  </span>
                  <span class="ll-proof-hero-label">{plural(state.proof.cloud_disclosures, 'location', 'locations')} sent to the cloud</span>
                </div>
                <div class="ll-proof-row">
                  <span key={refusedSettleKey} class="ll-proof-refused ll-tick" data-testid="proof-refused-count">
                    <Count n={state.proof.refused} />
                  </span>
                  <span class="ll-proof-row-label">{plural(state.proof.refused, 'attempt', 'attempts')} refused by your car</span>
                </div>
                <div class="ll-xproof-verify-row">
                  <div
                    class={`ll-proof-verify ${liveVerifyFailed ? 'is-red' : ''}`}
                    data-testid="proof-verify-status"
                  >
                    <span class="ll-proof-check-box" aria-hidden="true">
                      {liveVerifyFailed ? '!' : liveVerifyOk ? '✓' : '…'}
                    </span>
                    <span>
                      {liveVerifyFailed
                        ? `Log altered at entry #${liveVerify?.bad_entry ?? '?'}`
                        : liveVerifyOk
                          ? 'Signed log verified'
                          : linkLost
                            ? 'Signed log: no data (link lost)'
                            : 'Log not checked yet'}
                    </span>
                  </div>
                  {headEntry && (
                    <span class="ll-mono-muted" data-testid="proof-chain-head">
                      head #{headEntry.seq} · {headEntry.mac.slice(0, 8)}
                    </span>
                  )}
                </div>
                {copyTamperCaught && (
                  <div class="ll-copy-tamper-callout" role="status" data-testid="copy-tamper-callout">
                    <strong class={moment === 'tamper' ? 'is-red' : ''}>
                      ⚗ Tamper test (copy): edit caught at #{tamperVerify?.bad_entry ?? '?'}
                    </strong>
                    <span>The live log is untouched and still verifies.</span>
                  </div>
                )}
              </section>
            )
          )}

          {/* CALM SOS ARMED ROW (when not released) */}
          {!state.sos_released && (
            <section class="ll-xstatus-row">
              <span class="ll-calm-icon" aria-hidden="true">
                <BeaconIcon size={17} />
              </span>
              <div>
                <div class="ll-eyebrow">SOS · UID 240 · FIFO 35</div>
                <div class="ll-xstatus-title">
                  <strong>Ready</strong>
                  <span class="ll-chip ll-chip--cyan">⧗ REPLY-BLOCKED</span>
                </div>
                <p class="ll-muted-sm">
                  Its read is held in locd (_RESMGR_NOREPLY) until a crash pulse.
                </p>
              </div>
            </section>
          )}

          {/* CALM GUARDIAN ROW (when not recently restarted) */}
          {!guardianRestartRecent && (
            <section class="ll-xstatus-row" data-testid="guardian-panel">
              <span class="ll-calm-icon" aria-hidden="true">
                <RestartIcon size={17} />
              </span>
              <div>
                <div class="ll-eyebrow">LOCD · WATCHED BY TT_SUPER</div>
                <div class="ll-xstatus-title">
                  <strong>{linkLost ? '— no data' : 'Running'}</strong>
                  <span class="ll-mono-muted">
                    <Segs parts={[`pid ${state.guardian.pid}`, <>restarts <Count n={state.guardian.restarts} /></>]} />
                  </span>
                </div>
                {state.guardian.last_restart_ms !== null && (
                  <div class="ll-mono-muted" data-testid="guardian-downtime">
                    Last restart: <span class="ll-nw">{state.guardian.last_restart_ms} ms {timingTag}</span>
                  </div>
                )}
                <p class="ll-muted-sm">
                  Fail-closed: if it dies, tt_super respawns it; the saved mode is reloaded before
                  anyone is served.
                </p>
              </div>
            </section>
          )}
        </aside>
      </main>

      {/* RECEIPTS STRIP (#receipts-ledger) */}
      <section class="ll-receipts-strip" id="receipts-ledger" aria-label="Signed receipt chain">
        <div class="ll-receipts-head">
          <span class="ll-eyebrow">RECEIPTS · SIGNED BEFORE LOCATION LEAVES THE CAR</span>
          <span class="ll-mono-muted">
            30 s lease per recipient · /dev/location-ledger · HMAC-SHA256 chain
          </span>
        </div>

        <div class="ll-receipts-body">
          <div class="ll-tickets" data-testid="xray-receipt-tickets">
            {/* DQ W3: a request ticket is HELD only while it is the held request; otherwise it shows
                the outcome locd signed later (confirmed, expired, cancelled). */}
            {ticketEntries.map((entry, idx) => {
              const isAnchor = state.proof && entry.seq === state.proof.since_seq;
              const isBadCopy = tamperRecent && tamperVerify?.bad_entry === entry.seq;
              const isRequest = isRequestReceipt(entry);
              const isHeld =
                isRequest && (state.pending?.seq === entry.seq || obdUnblockPending?.seq === entry.seq);
              const outcome = isRequest && !isHeld ? outcomes.get(entry.seq) : undefined;
              const isModeChange = entry.client === 'driver' && entry.precision === 'mode' && !isAnchor;
              return (
                <article
                  key={entry.seq}
                  class={`ll-ticket ${isAnchor ? 'is-anchor' : ''} ${isBadCopy ? 'is-bad' : ''} ${
                    idx === 1 && ticketEntries.length >= 5 ? 'll-hide-laptop' : ''
                  }`}
                >
                  <div class="ll-ticket-top">
                    <span class="ll-ticket-id">
                      <strong class="ll-mono-strong">#{entry.seq}</strong>{' '}
                      <span class="ll-ticket-client">{entry.client}</span>{' '}
                      <span class="ll-ticket-prec">{entry.precision.toUpperCase()}</span>
                    </span>
                    <span class="ll-mono-muted">{formatHms(entry.ts_ms)}</span>
                  </div>
                  {/* DQ W6: no raw syn@epoch: a seeded poll shows its labelled simulated time. */}
                  <div class="ll-mono-muted ll-ticket-data">{syntheticLabel(entry.data, nowMs) ?? entry.data}</div>
                  <div class="ll-ticket-foot">
                    {isBadCopy ? (
                      <span class="ll-ticket-tag is-red">× EDITED · MAC MISMATCH</span>
                    ) : isAnchor ? (
                      <span class="ll-ticket-tag is-green">
                        <PinIcon size={11} /> PROOF ANCHOR
                      </span>
                    ) : isHeld ? (
                      <span class="ll-mono-muted" data-testid="ticket-held">awaiting uid 205</span>
                    ) : isRequest ? (
                      <span
                        class={`ll-ticket-tag ${outcome?.kind === 'confirmed' ? 'is-green' : ''}`}
                        data-testid="ticket-request-outcome"
                      >
                        {outcome?.kind === 'confirmed'
                          ? `✓ CONFIRMED · UID 205 · #${outcome.seq}`
                          : outcome?.kind === 'cancelled'
                            ? `CANCELLED · #${outcome.seq}`
                            : outcome?.kind === 'expired'
                              ? outcome.onRestart
                                ? `EXPIRED · SIGNED ON RESTART · #${outcome.seq}`
                                : `EXPIRED · 15 S · #${outcome.seq}`
                              : 'CLOSED · NOT CONFIRMED'}
                      </span>
                    ) : isModeChange ? (
                      <span class="ll-ticket-tag is-green">MODE CHANGE</span>
                    ) : (
                      <span class="ll-mono-muted">
                        <ChainIcon size={11} /> {entry.mac.slice(0, 8)}…
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div class="ll-verify-box">
            <div class="ll-verify-status" data-testid="ledger-verify-badge">
              {copyTamperCaught ? (
                <>
                  <div class={`${moment === 'tamper' ? 'is-red ' : ''}ll-verify-title`}>
                    {moment === 'tamper' ? '' : 'Earlier: '}⚗ Copy: edit caught at #{tamperVerify?.bad_entry ?? '?'}
                  </div>
                  <div class="ll-muted-sm">
                    {liveVerifyOk
                      ? `✓ Live chain: ${verifiedEntries} ${plural(verifiedEntries, 'entry', 'entries')} intact${verifyAsOf}`
                      : linkLost
                        ? 'Live chain: no data (link lost)'
                        : 'Live chain: not checked yet'}
                  </div>
                </>
              ) : liveVerifyFailed ? (
                <div class="is-red ll-verify-title">
                  TAMPER DETECTED · ENTRY #{liveVerify?.bad_entry ?? '?'}
                </div>
              ) : !liveVerifyOk ? (
                <>
                  <div class="ll-verify-title">{linkLost ? 'Chain: — link lost' : 'Chain not checked yet'}</div>
                  <div class="ll-mono-muted">
                    {linkLost ? 'no data from tt_httpd' : 'GET /api/ledger/verify gave no result'}
                  </div>
                </>
              ) : (
                <>
                  <div class="ll-verify-title">
                    <span class="ll-proof-check-box" aria-hidden="true">✓</span>
                    <span>Chain verified</span>
                  </div>
                  <div class="ll-mono-muted">
                    {verifiedEntries} {plural(verifiedEntries, 'entry', 'entries')} · intact{verifyAsOf}
                  </div>
                </>
              )}
            </div>
            <div class="ll-verify-actions">
              <button
                type="button"
                class="ll-btn ll-btn--outline ll-btn--sm"
                data-testid="xray-verify-btn"
                // DQ-3b 9: paused like every other control while the link is lost, with the same reason.
                disabled={linkLost}
                {...lockAttrs(linkLost)}
                onClick={() => void onVerify()}
              >
                Verify Chain
              </button>
              <button
                type="button"
                class="ll-btn ll-btn--outline ll-btn--sm"
                data-testid="xray-tamper-btn"
                disabled={busyAction !== null || linkLost}
                {...lockAttrs(linkLost)}
                onClick={() => void onControl('tamper_demo')}
              >
                ⚗ Tamper test (copy)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* X-RAY FAULT INJECTION & HONEST-SCOPE FOOTER BAR */}
      <footer class="ll-xray-footer">
        <div class="ll-footer-primary">
          {state.source === 'qnx'
            ? 'Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated'
            : 'Mock data: values are illustrative · BLE, OBD and GNSS are simulated'}{' '}
          · Applies where QNX owns GNSS · Prior art: carmaker privacy modes, US10531341B1, US12696094, IETF DULT ·{' '}
          <span class="ll-nw">{linkLost ? 'uptime — (link lost)' : `uptime ${fmtUptime(state.uptime_s)}`}</span>
        </div>
        <div class="ll-fault-bar">
          <div class="ll-fault-group" role="group" aria-label="Demo fault injection">
            <span class="ll-fault-label">INJECT</span>
            <button
              type="button"
              class="ll-fault-btn"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onControl('cloud_noncompliant_on')}
            >
              <CloudIcon size={15} className="is-red" />
              <span>Retry cloud</span>
            </button>
            <button
              type="button"
              class="ll-fault-btn"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onControl('crash')}
            >
              <BeaconIcon size={15} className="is-red" />
              <span>Crash pulse</span>
            </button>
            <button
              type="button"
              class="ll-fault-btn"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onControl('kill_guardian')}
            >
              <RestartIcon size={15} className="is-red" />
              <span>Kill guardian</span>
            </button>
            <button
              type="button"
              class="ll-fault-btn"
              data-testid="xray-bad-ai-btn"
              disabled={busyAction !== null || linkLost}
              {...lockAttrs(linkLost)}
              onClick={() => void onBadAiAnswer()}
            >
              <LayersIcon size={15} className="is-red" />
              <span>Try a bad AI answer</span>
            </button>
          </div>
          <span class="ll-fault-sep" aria-hidden="true" />
          <button
            type="button"
            class="ll-btn ll-btn--outline ll-btn--sm"
            disabled={busyAction !== null || linkLost}
            {...lockAttrs(linkLost)}
            onClick={() => void onControl('reset_demo')}
          >
            Reset (signed)
          </button>
        </div>
      </footer>
    </div>
  );
}
