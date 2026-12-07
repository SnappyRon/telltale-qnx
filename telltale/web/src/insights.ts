// D7 view helpers. Every number on screen comes from GET /api/facts or from insight text that the QNX
// referee rendered from facts (G3a-10): nothing here counts or derives numbers in the browser.
import type { Fact, Insight, TelltaleState } from './types';

/** Engineering identifiers that must never reach the Driver view (same rules as verify-criteria). */
export const DRIVER_FORBIDDEN_ENGINEERING: ReadonlyArray<RegExp> = [
  /\buid\s*\d+/i,
  /\bpid\s*\d+/i,
  /\bFIFO\b/,
  /\/dev\/[a-z]/,
  /\b[0-9a-f]{32,64}\b/i,
];

export function factById(facts: ReadonlyArray<Fact>, id: string): Fact | undefined {
  return facts.find((f) => f.id === id);
}

export function citesFact(ins: Insight, id: string): boolean {
  return ins.facts.split(',').map((s) => s.trim()).includes(id);
}

/** The Driver card shows rules text without its "Rule-based summary (...):" prefix: the source label carries it. */
export function driverInsightText(ins: Insight): string {
  if (ins.source !== 'rules') return ins.text;
  const t = ins.text.replace(/^Rule-based summary(?:\s*\([^)]*\))?:\s*/i, '');
  // DQ W7 (AUD-06): a sentence starts with a capital after the prefix is stripped.
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function driverSafe(ins: Insight): boolean {
  const text = driverInsightText(ins);
  return !DRIVER_FORBIDDEN_ENGINEERING.some((re) => re.test(text));
}

/**
 * The one insight the Driver sees: overnight polling (F1) first, AI wording before rules, newest first;
 * a device insight (F2/F3) only while that device is flagged. Texts with engineering identifiers
 * (e.g. "uid 271") are never shown to the driver.
 */
export function pickDriverInsight(insights: ReadonlyArray<Insight>, state: TelltaleState): Insight | null {
  const safe = insights.filter(driverSafe);
  const newestFirst = (a: Insight, b: Insight) =>
    (a.source === b.source ? 0 : a.source === 'ai' ? -1 : 1) || b.ts_ms - a.ts_ms;
  const f1 = safe.filter((i) => citesFact(i, 'F1')).sort(newestFirst);
  if (f1.length > 0) return f1[0];
  const bleFlagged = state.ble.some((b) => !b.known && b.status === 'flagged');
  const obdFlagged = state.obd.some((d) => d.status === 'flagged');
  const dev = safe
    .filter((i) => (bleFlagged && citesFact(i, 'F2')) || (obdFlagged && citesFact(i, 'F3')))
    .sort(newestFirst);
  return dev[0] ?? null;
}

/** "#6-#52" -> { from: 6, to: 52 } */
export function parseReceiptRange(receipts: string | undefined): { from: number; to: number } | null {
  const m = /^#(\d+)-#(\d+)$/.exec(receipts ?? '');
  return m ? { from: Number(m[1]), to: Number(m[2]) } : null;
}

/** X-ray order: AI answers newest first, then the rules summaries. */
export function xrayInsightOrder(insights: ReadonlyArray<Insight>): Insight[] {
  return [...insights].sort(
    (a, b) => (a.source === b.source ? 0 : a.source === 'ai' ? -1 : 1) || b.ts_ms - a.ts_ms,
  );
}
