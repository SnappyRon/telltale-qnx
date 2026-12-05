// D7 for the mock: facts (counts only) -> insight template -> referee -> accepted or rejected.
// A faithful TypeScript port of the QNX referee in telltale/qnx/src/detect.c (T-AI-1 + G3a fixes),
// so the dashboard can be developed against the same accept/reject behaviour as tt_detect.
// Kept in step with detect.c: placeholder table, reason strings, word lists, labels and provenance.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BleSightingState,
  Fact,
  Insight,
  InsightEvidence,
  LedgerEntry,
  ObdDeviceState,
} from '../src/types.ts';

export const TEXT_MAX = 600;

/**
 * ADR-0021 allow-list: the mock reads the SAME compiled vocabulary as tt_detect (qnx/src/vocab.h),
 * so it can never drift from QNX. If the header is missing the mock fails closed (no words allowed).
 */
function loadVocab(): ReadonlySet<string> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const header = path.resolve(here, '..', '..', 'qnx', 'src', 'vocab.h');
  try {
    const src = fs.readFileSync(header, 'utf8');
    const body = src.slice(src.indexOf('vocab[] = {'));
    return new Set([...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  } catch {
    console.warn(`[telltale-mock] ${header} not found: the AI vocabulary is empty (fail closed)`);
    return new Set();
  }
}
const VOCAB = loadVocab();
const ACRONYMS = new Set(['AI', 'GPS', 'ID', 'OBD', 'QNX', 'SOS']);
export const AI_MAX = 16;

export interface FactsSnapshot {
  f1?: Fact;
  f2?: Fact;
  f3?: Fact;
  chainOk: boolean;
  chainEntries: number;
  /** seqs present in the verified chain (the mock's seqs are shared with disclosures, so they have gaps) */
  chainSeqs: ReadonlySet<number>;
}

/** Receipt payload of a seeded synthetic poll: `syn@<sim_ts>:<lat>,<lon>` (C7, D-AI-01). */
const SYN_RE = /^syn@(\d+):/;

/**
 * Facts computed on demand, counts only (detect.c refresh_facts + scan_devices):
 * F1 overnight cloud polling from the verified ledger; F2 the unknown BLE tag; F3 a non-known OBD device.
 */
export function computeFacts(
  ledger: ReadonlyArray<LedgerEntry>,
  chainOk: boolean,
  ble: ReadonlyArray<BleSightingState>,
  obd: ReadonlyArray<ObdDeviceState>,
): FactsSnapshot {
  const snap: FactsSnapshot = {
    chainOk,
    chainEntries: chainOk ? ledger.length : 0,
    chainSeqs: new Set(chainOk ? ledger.map((e) => e.seq) : []),
  };

  if (chainOk) {
    let count = 0;
    let countSyn = 0;
    let seqFrom = 0;
    let seqTo = 0;
    let firstTs = 0;
    let lastTs = 0;
    const nights = new Set<string>();
    const seenSyn = new Set<number>();
    for (const e of ledger) {
      if (e.client !== 'cloud' || (e.precision !== 'exact' && e.precision !== 'city')) continue;
      const m = SYN_RE.exec(e.data);
      // The mock only records overnight polls as seeded synthetic receipts (no live overnight drives).
      if (!m) continue;
      const simTs = Number(m[1]);
      const hour = new Date(simTs).getHours();
      if (hour < 0 || hour >= 5) continue; // window midnight..5 am
      if (seenSyn.has(simTs)) continue; // the same simulated poll, seeded again
      seenSyn.add(simTs);
      countSyn++;
      if (count === 0) {
        seqFrom = e.seq;
        firstTs = simTs;
      }
      count++;
      seqTo = e.seq;
      lastTs = simTs;
      const d = new Date(simTs);
      nights.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }
    if (count > 0) {
      snap.f1 = {
        id: 'F1',
        kind: 'overnight_polling',
        source: 'ledger',
        evidence: 'signed-receipts',
        count,
        nights: nights.size,
        window_start_h: 0,
        window_end_h: 5,
        seq_from: seqFrom,
        seq_to: seqTo,
        synthetic: countSyn > 0, // R2-03: true if ANY counted receipt is synthetic
        ...({ mixed: countSyn > 0 && count - countSyn > 0 } as object),
        count_synthetic: countSyn,
        count_live: count - countSyn,
        chain_verified: chainOk,
        ...({ client: 'cloud', first_ts_ms: firstTs, last_ts_ms: lastTs } as object),
      };
    }
  }

  const tag = ble.find((b) => !b.known);
  if (tag) {
    snap.f2 = {
      id: 'F2',
      kind: 'ble_following',
      source: 'ble',
      evidence: 'simulator-counter',
      tag: tag.tag,
      trips: tag.trips_seen,
      days: tag.days,
    };
  }
  const dev = obd.find((d) => d.status !== 'known');
  if (dev) {
    snap.f3 = {
      id: 'F3',
      kind: 'obd_location_requests',
      source: 'obd',
      evidence: 'simulator-counter',
      device: dev.device,
      uid: dev.uid,
      requests: dev.requests,
      status: dev.status,
    };
  }
  return snap;
}

export function factsList(snap: FactsSnapshot): Fact[] {
  return [snap.f1, snap.f2, snap.f3].filter((f): f is Fact => f !== undefined);
}

// ---------- placeholders (detect.c placeholders[]): each renders its own unit ----------

type PhKind = 'count' | 'seq' | 'uid' | 'hour' | 'str';
const PLACEHOLDERS: Record<string, { kind: PhKind; one?: string; many?: string }> = {
  'F1.count': { kind: 'count', one: 'signed receipt', many: 'signed receipts' },
  'F1.count_live': { kind: 'count', one: 'live signed receipt', many: 'live signed receipts' },
  'F1.count_synthetic': { kind: 'count', one: 'synthetic signed receipt', many: 'synthetic signed receipts' },
  'F1.nights': { kind: 'count', one: 'night', many: 'nights' },
  'F1.seq_from': { kind: 'seq' },
  'F1.seq_to': { kind: 'seq' },
  'F1.window_start_h': { kind: 'hour' },
  'F1.window_end_h': { kind: 'hour' },
  'F2.tag': { kind: 'str' },
  'F2.trips': { kind: 'count', one: 'trip', many: 'trips' },
  'F2.days': { kind: 'count', one: 'day', many: 'days' },
  'F3.device': { kind: 'str' },
  'F3.uid': { kind: 'uid' },
  'F3.requests': { kind: 'count', one: 'location request', many: 'location requests' },
  'F3.status': { kind: 'str' },
};

function factRaw(snap: FactsSnapshot, id: string): number | string | undefined {
  const [fid, field] = id.split('.');
  const fact = fid === 'F1' ? snap.f1 : fid === 'F2' ? snap.f2 : fid === 'F3' ? snap.f3 : undefined;
  if (!fact || !field) return undefined;
  const v = (fact as unknown as Record<string, unknown>)[field];
  return typeof v === 'number' || typeof v === 'string' ? v : undefined;
}

function factRender(snap: FactsSnapshot, id: string): string | undefined {
  const ph = PLACEHOLDERS[id];
  const v = factRaw(snap, id);
  if (!ph || v === undefined) return undefined;
  switch (ph.kind) {
    case 'count':
      return `${v} ${v === 1 ? ph.one : ph.many}`;
    case 'seq':
      return `receipt #${v}`;
    case 'uid':
      return `uid ${v}`;
    case 'hour':
      return v === 0 ? 'midnight' : `${v} am`;
    default:
      return String(v);
  }
}

// G3a-02 / R2-05: a unit word right after a rendered value (it has its own).
const UNIT_WORDS = new Set([
  'time', 'times', 'night', 'nights', 'trip', 'trips', 'day', 'days', 'request', 'requests',
  'receipt', 'receipts', 'read', 'reads', 'poll', 'polls', 'visit', 'visits', 'uid', 'am', 'pm',
]);

export interface RefereeResult {
  reasons: string[];
  text: string;
  cited: string; // e.g. "F1,F3"
}

/** Port of detect.c referee() (allow-list, R2). internal = QNX's own rules text (not vocabulary-checked). */
export function referee(snap: FactsSnapshot, tpl: string, internal: boolean, maxReasons = 6): RefereeResult {
  const reasons: string[] = [];
  const reason = (r: string) => {
    if (reasons.length < maxReasons) reasons.push(r.slice(0, 95));
  };
  const citedSet: string[] = [];
  const cite = (fid: string) => {
    if (!citedSet.includes(fid)) citedSet.push(fid);
  };
  let out = '';

  if (!snap.chainOk) reason(`signed ledger fails verification at entry ${snap.chainEntries}`);
  // R2-04: the "Rule-based" label check runs on letters only, lower case.
  const norm = tpl.replace(/[^A-Za-z]/g, '').toLowerCase();
  if (!internal && (norm.includes('rulebased') || norm.includes('rulesbased'))) {
    reason("only QNX writes 'Rule-based' text");
  }

  let afterValue = false;
  let sentenceStart = true;
  let nonAsciiReported = false;
  let p = 0;
  while (p < tpl.length) {
    if (out.length + 48 >= TEXT_MAX) {
      reason('insight too long');
      break;
    }
    const ch = tpl[p];
    if (ch === '{') {
      const e = tpl.indexOf('}', p);
      const id = e < 0 ? '' : tpl.slice(p + 1, e);
      if (e < 0 || id.length === 0 || id.length >= 32) {
        reason('malformed placeholder');
        break;
      }
      const val = factRender(snap, id);
      if (val === undefined) {
        reason(`unknown fact id ${id.slice(0, 40)}`);
      } else {
        out += val;
        cite(id.slice(0, 2));
        const kind = PLACEHOLDERS[id].kind;
        afterValue = kind === 'count' || kind === 'seq' || kind === 'uid' || kind === 'hour';
        sentenceStart = false;
      }
      p = e + 1;
      continue;
    }
    if (ch === '[' && tpl[p + 1] === '#') {
      let seq: number;
      let close: number;
      if (tpl[p + 2] === '{') {
        const e = tpl.indexOf('}', p + 3);
        const id = e < 0 ? '' : tpl.slice(p + 3, e);
        if (e < 0 || id.length === 0 || id.length >= 32 || tpl[e + 1] !== ']') {
          reason('malformed receipt citation');
          break;
        }
        const raw = factRaw(snap, id);
        if (!PLACEHOLDERS[id] || PLACEHOLDERS[id].kind !== 'seq' || typeof raw !== 'number') {
          reason(`${id.slice(0, 40)} is not a receipt field`);
          p = e + 2;
          continue;
        }
        seq = raw;
        close = e + 1;
      } else {
        const m = /^\d+/.exec(tpl.slice(p + 2));
        if (!m || tpl[p + 2 + m[0].length] !== ']') {
          reason('malformed receipt citation');
          break;
        }
        seq = Number(m[0]);
        close = p + 2 + m[0].length;
      }
      const f1 = snap.f1;
      const inRange = !!f1 && seq >= (f1.seq_from ?? 0) && seq <= (f1.seq_to ?? -1);
      if (!snap.chainOk || !snap.chainSeqs.has(seq) || !inRange) {
        reason(`receipt #${seq} is not in a fact's range of the verified chain`);
      } else {
        out += `#${seq}`;
        cite('F1');
      }
      afterValue = true; // R2-05: "#105 times" is a wrong slot too
      sentenceStart = false;
      p = close + 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      const m = /^[0-9]{1,23}/.exec(tpl.slice(p))!;
      reason(`number '${m[0]}' is not from a fact (use a placeholder)`);
      p += m[0].length;
      continue;
    }
    if (ch === '%') {
      reason("number word '%' is not from a fact (use a placeholder)");
      p++;
      continue;
    }
    const code = ch.charCodeAt(0);
    // R2-01: ASCII only.
    if (code >= 0x80 || (code < 0x20 && ch !== ' ' && ch !== '\t')) {
      if (!nonAsciiReported) {
        reason(`non-ASCII or control byte 0x${(code & 0xff).toString(16).padStart(2, '0')} is not allowed (ASCII only)`);
      }
      nonAsciiReported = true;
      p++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      // Token: letters, with an apostrophe allowed between letters (car's, don't).
      const m = /^[A-Za-z]+(?:'[A-Za-z]+)*/.exec(tpl.slice(p))!;
      const w = m[0].slice(0, 47);
      const lw = w.toLowerCase();
      const upper = [...w].filter((c) => c >= 'A' && c <= 'Z').length;
      if (!internal) {
        const capitalised = upper === 1 && w[0] >= 'A' && w[0] <= 'Z';
        if (afterValue && UNIT_WORDS.has(lw)) {
          reason(`unit '${lw.slice(0, 30)}' after a rendered value (placeholders include their unit)`);
        } else if (w.length === 1 && !(lw === 'a' && (upper === 0 || sentenceStart))) {
          reason(`single letter '${w}' is not allowed`);
        } else if (upper >= 2 && upper === w.length) {
          if (!ACRONYMS.has(w)) reason(`uppercase token '${w.slice(0, 30)}' is not allowed (e.g. Roman numerals)`);
        } else if (upper > 0 && !(capitalised && sentenceStart)) {
          reason(`${capitalised ? 'capitalised word' : 'mixed-case token'} '${w.slice(0, 30)}' is not allowed here`);
        } else if (!VOCAB.has(lw)) {
          reason(`word '${lw.slice(0, 30)}' is not in the allowed vocabulary`);
        }
      }
      out += m[0];
      p += m[0].length;
      afterValue = false;
      sentenceStart = false;
      continue;
    }
    if (ch === '.' || ch === '!' || ch === '?') sentenceStart = true;
    // R2-05: punctuation between a value and a unit does not hide it.
    if (ch !== ' ' && ch !== '\t' && ch !== ',' && ch !== ';' && ch !== ':') afterValue = false;
    out += ch;
    p++;
  }
  if (reasons.length === 0 && citedSet.length === 0) reason('insight cites no fact');
  return { reasons, text: out, cited: citedSet.join(',') };
}

/** detect.c fact_sig: the cited facts' values when accepted (stale check, G3a-07). */
export function factSig(snap: FactsSnapshot, cited: string): string {
  const parts: string[] = [];
  if (cited.includes('F1') && snap.f1) parts.push(`F1:${snap.f1.count}/${snap.f1.nights}/${snap.f1.seq_from}/${snap.f1.seq_to}`);
  if (cited.includes('F2') && snap.f2) parts.push(`F2:${snap.f2.trips}/${snap.f2.days}`);
  if (cited.includes('F3') && snap.f3) parts.push(`F3:${snap.f3.requests}/${snap.f3.status}`);
  return parts.join(';');
}

export interface StoredInsight extends Insight {
  sig: string;
}

/** detect.c label_insight: honesty labels and provenance (G3a-03 / G3a-07). */
export function labelInsight(
  base: { id: string; source: 'ai' | 'rules'; text: string; cited: string; ts_ms: number },
  snap: FactsSnapshot,
): StoredInsight {
  const f1 = base.cited.includes('F1');
  const dev = base.cited.includes('F2') || base.cited.includes('F3');
  const evidence: InsightEvidence = f1 && dev ? 'mixed' : f1 ? 'signed-receipts' : 'simulator-counter';
  return {
    id: base.id,
    source: base.source,
    facts: base.cited,
    text: base.text,
    ts_ms: base.ts_ms,
    verified: 'numbers-and-receipts',
    synthetic: f1 && snap.f1?.synthetic === true,
    evidence,
    chain_head: snap.chainEntries,
    receipts: f1 && snap.f1 ? `#${snap.f1.seq_from}-#${snap.f1.seq_to}` : '',
    stale: false,
    sig: factSig(snap, base.cited),
  };
}

/** Public JSON of a stored insight; stale is recomputed against the current facts. */
export function insightJson(ins: StoredInsight, snap: FactsSnapshot): Insight {
  const { sig, ...pub } = ins;
  return { ...pub, stale: factSig(snap, ins.facts) !== sig };
}

/** detect.c rules fallback: the same facts, rule-worded, through the same referee. */
export function rulesTemplates(snap: FactsSnapshot): Array<string | null> {
  return [
    snap.f1
      ? (snap.f1 as unknown as { mixed?: boolean }).mixed
        ? "Rule-based summary (synthetic demo week, plus {F1.count_live} from this car): this " +
          "car's location went to the cloud service under {F1.count} on {F1.nights} between " +
          '{F1.window_start_h} and {F1.window_end_h} (receipts [#{F1.seq_from}] to [#{F1.seq_to}]).'
        : snap.f1.synthetic
        ? "Rule-based summary (synthetic demo week): this car's location went to the cloud " +
          'service under {F1.count} on {F1.nights} between {F1.window_start_h} and ' +
          '{F1.window_end_h} (receipts [#{F1.seq_from}] to [#{F1.seq_to}]).'
        : "Rule-based summary: this car's location went to the cloud service under {F1.count} " +
          'on {F1.nights} between {F1.window_start_h} and {F1.window_end_h} ' +
          '(receipts [#{F1.seq_from}] to [#{F1.seq_to}]).'
      : null,
    snap.f2
      ? "Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): " +
        'an unknown tag ({F2.tag}) was seen on {F2.trips} over {F2.days}.'
      : null,
    snap.f3
      ? "Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): an " +
        'unknown device ({F3.uid}) made {F3.requests}; status: {F3.status}.'
      : null,
  ];
}

/**
 * The mock stands in for the T-AI-2 Mac explainer (MOCK_AI_EXPLAINER=0 turns it off): after
 * discovery it posts this template through the same referee, as the explainer would on QNX.
 */
export const MOCK_EXPLAINER_TEMPLATE =
  "Your car's location reached the cloud while it was parked overnight: {F1.count} across " +
  '{F1.nights}, between {F1.window_start_h} and {F1.window_end_h}, from receipt [#{F1.seq_from}].';
