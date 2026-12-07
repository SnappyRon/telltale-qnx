// DQ W4: numbers that survive real QNX values (live counters pass 10,000 within hours).
// Every number renders whole: compact above 10,000, never clipped, never split across lines.
import { Fragment, type ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';

/** 9,999 and below as is; 10,000+ compact ("10.2k", "125k", "1.3M"). The exact value goes in a title. */
export function fmtCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a < 10_000) return String(n);
  if (a < 100_000) return `${(n / 1000).toFixed(1)}k`;
  if (a < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** A count with its exact value as a tooltip when it was compacted. */
export function Count({ n }: { n: number }) {
  const s = fmtCount(n);
  return <span class="ll-num" title={s === String(n) ? undefined : String(n)}>{s}</span>;
}

/** Uptime in s / m s / h m. */
export function fmtUptime(sec: number): string {
  if (sec < 60) return `${sec} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} m ${sec % 60} s`;
  return `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} m`;
}

/**
 * Segments that may wrap only between each other ("served 10.2k · refused 0"): a line never
 * starts or ends with a lone number or unit.
 */
export function Segs({ parts, sep = ' · ' }: { parts: ReadonlyArray<ComponentChildren>; sep?: string }) {
  const shown = parts.filter((p) => p !== null && p !== undefined && p !== false && p !== '');
  return (
    <>
      {shown.map((p, i) => (
        <Fragment key={i}>
          <span class="ll-nw">
            {p}
            {i < shown.length - 1 ? sep.trimEnd() : ''}
          </span>
          {i < shown.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Collapsed one-line preview of a sentence: it stops before the first word that holds a digit, so an
 * ellipsis never cuts a number in half ("#43–#54" for "#43–#548"). The full text shows on expand.
 */
export function previewBeforeDigits(text: string): string {
  const m = /\S*\d/.exec(text);
  if (!m) return text;
  const head = text.slice(0, m.index).trimEnd().replace(/[,:;(\-–]+$/, '').trimEnd();
  return head.length > 0 ? `${head} …` : text;
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** DQ W6: a receipt of the labelled synthetic demo week (C7): the seed marker or a seeded poll. */
export function isSyntheticReceipt(e: { client: string; precision: string; data: string }): boolean {
  return (e.client === 'cloud' && e.data.startsWith('syn@')) || (e.client === 'guardian' && e.precision === 'seed-synthetic');
}

/**
 * DQ W6: "syn@<sim_ts>:<lat>,<lon>" -> "synthetic · 2 nights ago · 00:40". The receipt was signed at
 * seed time; the simulated poll time is the one that matters, and it is labelled.
 */
export function syntheticLabel(data: string, nowMs: number): string | null {
  const m = /^syn@(\d+):/.exec(data);
  if (!m) return null;
  const sim = new Date(Number(m[1]));
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const simDay = new Date(sim);
  simDay.setHours(0, 0, 0, 0);
  const nightsAgo = Math.max(0, Math.round((today.getTime() - simDay.getTime()) / 86_400_000));
  const hm = `${String(sim.getHours()).padStart(2, '0')}:${String(sim.getMinutes()).padStart(2, '0')}`;
  const when = nightsAgo === 0 ? 'last night' : `${nightsAgo} ${plural(nightsAgo, 'night', 'nights')} ago`;
  return `synthetic · ${when} · ${hm}`;
}

/**
 * DQ W7: the one tracker count. Lamp, alert badge, compact card and X-ray chips all count flagged
 * devices (unknown BLE tags + OBD port devices); the overnight pattern (F1) stays in the card body.
 */
export function flaggedDeviceCount(state: {
  ble: ReadonlyArray<{ known: boolean; status: string }>;
  obd: ReadonlyArray<{ status: string }>;
}): number {
  return state.ble.filter((b) => !b.known && b.status === 'flagged').length + state.obd.filter((d) => d.status === 'flagged').length;
}

/** DQ X2: while the link is lost every POST control is disabled, with this reason in title and aria. */
export const LINK_LOST_REASON = 'Paused: no link to QNX. Nothing can be sent until the link is back.';
export const LINK_LOST_REASON_ID = 'link-lost-reason';

/** Spread after any title on a POST control, preserving its existing description ID. */
export function lockAttrs(linkLost: boolean, descriptionId?: string) {
  if (!linkLost) return { 'aria-describedby': descriptionId };

  return {
    title: LINK_LOST_REASON,
    'aria-describedby': descriptionId ? LINK_LOST_REASON_ID + ' ' + descriptionId : LINK_LOST_REASON_ID,
  };
}

/**
 * DQ X6: rate-limited motion. Returns a key that changes when `value` changes, but at most once per
 * `minMs`. Keying an element on it replays a one-shot animation no more often than that, while the
 * element's text (the latest value) is rendered immediately on every change.
 */
export function useThrottledKey(
  value: string | number | null | undefined,
  minMs: number,
  /** DQ-3b 5: while true, changes are absorbed (no replay now, and none later for them). */
  suppress = false,
): string {
  const ref = useRef<{ value: unknown; key: number; at: number }>({ value, key: 0, at: 0 });
  const r = ref.current;
  if (value !== r.value) {
    r.value = value;
    const now = Date.now();
    if (!suppress && now - r.at >= minMs) {
      r.key += 1;
      r.at = now;
    }
  }
  return String(r.key);
}

/** Count settle: once per 5 s at most. Disclosure packet: once per lane per 15 s at most. */
export const COUNT_SETTLE_MIN_MS = 5_000;
export const PACKET_MIN_MS = 15_000;
