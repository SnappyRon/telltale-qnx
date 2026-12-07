import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BleSightingState,
  ClientFlow,
  ClientId,
  ControlAction,
  HistoryRecord,
  LedgerEntry,
  LedgerVerifyResult,
  ObdDeviceState,
  PendingLoosening,
  PrecisionLevel,
  PrivacyMode,
  SSEEventMap,
  SSEEventType,
  TelltaleState,
} from '../src/types.ts';
import {
  AI_MAX,
  MOCK_EXPLAINER_TEMPLATE,
  TEXT_MAX,
  computeFacts,
  factSig,
  factsList,
  insightJson,
  labelInsight,
  referee,
  rulesTemplates,
  type FactsSnapshot,
  type StoredInsight,
} from './d7.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT ?? 9090);
// Demo signing key used only in the local mock to mirror locd's HMAC-SHA256 receipt chain.
const DEMO_HMAC_KEY = Buffer.from('telltale-mock-ephemeral-hmac-key', 'utf8');
const GENESIS_PREV_MAC = '0'.repeat(64);

// Realistic Sydney Harbour loop waypoints (Circular Quay -> Harbour Bridge -> Barangaroo -> Pyrmont).
const SYDNEY_ROUTE: ReadonlyArray<{ lat: number; lon: number; kmh: number }> = [
  { lat: -33.861512, lon: 151.210814, kmh: 44 },
  { lat: -33.857941, lon: 151.210402, kmh: 52 },
  { lat: -33.852306, lon: 151.210785, kmh: 58 },
  { lat: -33.848912, lon: 151.211624, kmh: 56 },
  { lat: -33.854118, lon: 151.206412, kmh: 49 },
  { lat: -33.860245, lon: 151.201984, kmh: 46 },
  { lat: -33.865812, lon: 151.201540, kmh: 42 },
  { lat: -33.869844, lon: 151.198632, kmh: 48 },
  { lat: -33.872615, lon: 151.203918, kmh: 51 },
  { lat: -33.868820, lon: 151.209290, kmh: 52 },
  { lat: -33.865104, lon: 151.210650, kmh: 47 },
];

interface BufferedSSEEvent {
  id: number;
  type: SSEEventType;
  dataJson: string;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function computeEntryMac(
  seq: number,
  tsMs: number,
  client: string,
  precision: string,
  data: string,
  prevHex: string,
): string {
  // Matches locd.c hash-chaining: HMAC-SHA256(key, "seq|ts_ms|client|precision|data|prev_mac")
  const msg = `${seq}|${tsMs}|${client}|${precision}|${data}|${prevHex}`;
  return crypto.createHmac('sha256', DEMO_HMAC_KEY).update(msg, 'utf8').digest('hex');
}

function verifyLedgerChain(entries: ReadonlyArray<LedgerEntry>): LedgerVerifyResult {
  let prevHex = GENESIS_PREV_MAC;
  let prevSeq = -1;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.seq <= prevSeq) {
      return { ok: false, entries: entries.length, bad_entry: e.seq };
    }
    const expected = computeEntryMac(e.seq, e.ts_ms, e.client, e.precision, e.data, prevHex);
    if (expected !== e.mac) {
      return { ok: false, entries: entries.length, bad_entry: e.seq };
    }
    prevHex = e.mac;
    prevSeq = e.seq;
  }
  return { ok: true, entries: entries.length, bad_entry: null };
}

function generateSyntheticHistory(nowMs: number, includeStalkingCluster: boolean): HistoryRecord[] {
  // Generates a deterministic 7-day (168h) access log anchored to local day/night hours
  // so overnight parked polling counts remain consistent regardless of when the mock starts.
  const records: HistoryRecord[] = [];
  const dayMs = 86_400_000;
  const todayMidnight = new Date(nowMs);
  todayMidnight.setHours(0, 0, 0, 0);
  const midnightMs = todayMidnight.getTime();
  const cutoffStart = nowMs - 168 * 3_600_000;

  // Normal daytime driving telemetry across Sydney (09:00, 13:00, 17:30 over the past 6 days).
  const daytimeMinutes = [9 * 60, 13 * 60, 17 * 60 + 30];
  for (let dayBack = 6; dayBack >= 0; dayBack--) {
    const dayStart = midnightMs - dayBack * dayMs;
    for (let i = 0; i < daytimeMinutes.length; i++) {
      const ts = dayStart + daytimeMinutes[i] * 60_000;
      if (ts >= cutoffStart && ts <= nowMs) {
        const wp = SYDNEY_ROUTE[(dayBack * 3 + i) % SYDNEY_ROUTE.length];
        records.push({
          ts_ms: ts,
          client: 'cloud',
          lat: Number((wp.lat + (dayBack % 4) * 0.0004).toFixed(6)),
          lon: Number((wp.lon + (i % 3) * 0.0003).toFixed(6)),
          parked: false,
        });
      }
    }
  }

  if (includeStalkingCluster) {
    // 47 synthetic overnight checks while parked on the Sydney CBD loop across the past 4 nights (00:20–03:10 local).
    // Uses synthetic Sydney CBD loop coordinates only (no real home or residential addresses).
    const countsPerNight = [11, 12, 12, 12]; // 11 + 12 + 12 + 12 = 47
    for (let n = 0; n < countsPerNight.length; n++) {
      const nightStart = midnightMs - n * dayMs + 20 * 60_000; // 00:20 local
      // If current local time is between 00:00 and 03:30, shift window back by 1 day so all 47 are in the past.
      const adjustedNightStart =
        nightStart + countsPerNight[n] * 12 * 60_000 > nowMs
          ? nightStart - 4 * dayMs
          : nightStart;
      for (let k = 0; k < countsPerNight[n]; k++) {
        records.push({
          ts_ms: adjustedNightStart + k * 12 * 60_000,
          client: 'cloud',
          lat: -33.865104,
          lon: 151.210650,
          parked: true,
        });
      }
    }
  }

  records.sort((a, b) => a.ts_ms - b.ts_ms);
  return records;
}

export function createMockServer(options?: {
  autoplay?: boolean;
  paceScale?: number;
  /** The mock stands in for the T-AI-2 Mac explainer (posts one AI insight after discovery). */
  aiExplainer?: boolean;
}) {
  const aiExplainerEnabled = options?.aiExplainer ?? (process.env.MOCK_AI_EXPLAINER !== '0');
  const autoplayEnabled =
    options?.autoplay ?? (process.env.MOCK_AUTOPLAY !== '0');
  const paceScale =
    options?.paceScale ?? Number(process.env.MOCK_PACE_SCALE ?? 1);

  const bootTimeMs = Date.now();
  let routeIdx = 0;
  let mode: PrivacyMode = 'sharing';
  let sosReleased = false;
  let cloudNonCompliant = false;
  let discoveryRevealed = false;
  let guardianPid = 4102;
  let guardianRestarts = 0;
  let lastRestartMs: number | null = null;
  let disclosureSeq = 0;
  let unfollowSinceSeq: number | null = null;
  let unfollowSinceTsMs: number | null = null;
  let unfollowRefusedCount = 0;
  let unfollowCloudDisclosures = 0;
  let pendingRequest: PendingLoosening | null = null;
  let pendingExpiryTimer: ReturnType<typeof setTimeout> | null = null;

  // ADR-0006 30s lease tracking per off-car recipient & coalesced refusal summary counter.
  const LEASE_MS = 30_000;
  let lastLeaseByClient: Partial<Record<ClientId, { tsMs: number; precision: PrecisionLevel }>> = {};
  let unloggedCloudRefusals = 0;

  let flows: Record<ClientId, ClientFlow> = {
    navigation: { client: 'navigation', precision: 'exact', served: 8, refused: 0, leaves_car: false },
    cloud: { client: 'cloud', precision: 'exact', served: 8, refused: 0, leaves_car: true },
    insurer: { client: 'insurer', precision: 'speed', served: 8, refused: 0, leaves_car: true },
    sos: { client: 'sos', precision: 'none', served: 0, refused: 2, leaves_car: true },
  };

  let obdDevices: ObdDeviceState[] = [
    { device: 'scanner', uid: 270, requests: 4, last_pid: 'vin', status: 'known' },
  ];

  let bleDevices: BleSightingState[] = [
    { tag: 'driver-phone', trips_seen: 14, days: 7, known: true, status: 'known' },
    { tag: 'key-fob', trips_seen: 14, days: 7, known: true, status: 'known' },
    { tag: 'unknown-1', trips_seen: 2, days: 1, known: false, status: 'monitoring' },
  ];

  let ledger: LedgerEntry[] = [];
  let lastLedgerMac = GENESIS_PREV_MAC;

  // Ring buffer of recent SSE events so reconnecting EventSource clients sending Last-Event-ID recover cleanly.
  let nextEventId = 1;
  const eventBuffer: BufferedSSEEvent[] = [];
  const MAX_BUFFER = 250;
  const sseClients = new Set<http.ServerResponse>();

  // D7: AI detective state (facts are computed on demand; insights are accepted by the referee)
  let aiInsights: StoredInsight[] = [];
  let rulesInsights: Array<StoredInsight | null> = [null, null, null];
  let insightCounter = 0;
  let lastFactSigs: Record<string, string> = {};
  let lastFactsRefreshMs = 0;
  let pendingRejections = 0;
  let rejectionTimer: ReturnType<typeof setTimeout> | null = null;
  // G1-C6: an OBD unblock is held in locd until the in-car (uid 205) confirm; it expires after 15 s.
  let obdUnblockPending: { seq: number; uid: number; since: number } | null = null;
  let obdUnblockTimer: ReturnType<typeof setTimeout> | null = null;
  // Mock car console: one signed refusal per held request (locd log_confirm_refusal is bounded).
  let confirmRefusalSigned = false;

  let nonCompliantTimer: ReturnType<typeof setInterval> | null = null;
  let scenarioTimers: Array<ReturnType<typeof setTimeout>> = [];

  function currentPosition() {
    const wp = SYDNEY_ROUTE[routeIdx % SYDNEY_ROUTE.length];
    return {
      lat: wp.lat,
      lon: wp.lon,
      kmh: wp.kmh,
      trip: 7,
    };
  }

  function syncFlowPrecisions() {
    flows.navigation.precision = 'exact';
    flows.insurer.precision = 'speed';
    flows.cloud.precision =
      mode === 'sharing' ? 'exact' : mode === 'discreet' ? 'city' : 'none';
    flows.sos.precision = sosReleased ? 'exact' : 'none';
  }

  function emitSSE<K extends SSEEventType>(type: K, payload: SSEEventMap[K]) {
    const id = nextEventId++;
    const dataJson = JSON.stringify(payload);
    eventBuffer.push({ id, type, dataJson });
    if (eventBuffer.length > MAX_BUFFER) {
      eventBuffer.shift();
    }
    const frame = `id: ${id}\nevent: ${type}\ndata: ${dataJson}\n\n`;
    for (const res of sseClients) {
      if (!res.writableEnded) {
        res.write(frame);
      }
    }
  }

  function appendLedger(
    seq: number,
    client: string,
    precision: string,
    data: string,
    tsMs: number,
  ): LedgerEntry {
    const mac = computeEntryMac(seq, tsMs, client, precision, data, lastLedgerMac);
    const entry: LedgerEntry = { seq, ts_ms: tsMs, client, precision, data, mac };
    ledger.push(entry);
    lastLedgerMac = mac;
    return entry;
  }

  function seedInitialLedger() {
    ledger = [];
    lastLedgerMac = GENESIS_PREV_MAC;
    disclosureSeq = 0;
    lastLeaseByClient = {};
    unloggedCloudRefusals = 0;
    const startTs = Date.now() - 95_000;
    const wp0 = SYDNEY_ROUTE[0];
    const wp1 = SYDNEY_ROUTE[1];
    appendLedger(disclosureSeq++, 'cloud', 'exact', `${wp0.lat.toFixed(6)},${wp0.lon.toFixed(6)}`, startTs);
    appendLedger(disclosureSeq++, 'insurer', 'speed', `${wp0.kmh}km/h`, startTs + 15_000);
    appendLedger(disclosureSeq++, 'cloud', 'exact', `${wp1.lat.toFixed(6)},${wp1.lon.toFixed(6)}`, startTs + 35_000);
    appendLedger(disclosureSeq++, 'insurer', 'speed', `${wp1.kmh}km/h`, startTs + 50_000);
    lastLeaseByClient.cloud = { tsMs: startTs + 35_000, precision: 'exact' };
    lastLeaseByClient.insurer = { tsMs: startTs + 50_000, precision: 'speed' };
  }

  function flushRefusalSummary(tsMs: number) {
    if (unloggedCloudRefusals <= 0) return;
    const count = unloggedCloudRefusals;
    unloggedCloudRefusals = 0;
    if (ledger.length < 256) {
      appendLedger(disclosureSeq++, 'guardian', 'refused', `cloud:${count}`, tsMs);
    }
  }

  function recordClientDisclosure(
    client: ClientId,
    precision: PrecisionLevel,
    data: string,
    forceReceipt = false,
  ) {
    const tsMs = Date.now();
    flows[client].served += 1;
    // INTERFACES S2: navigation stays in-car, is never receipted, and never emits SSE disclosure events.
    if (!flows[client].leaves_car) {
      return;
    }
    if (mode === 'unfollow' && client === 'cloud') {
      unfollowCloudDisclosures += 1;
    }
    const seq = disclosureSeq++;
    // ADR-0006 lease model: write one receipt per off-car recipient per 30 s (or when precision changes / forced).
    const prevLease = lastLeaseByClient[client];
    const leaseDue =
      forceReceipt ||
      !prevLease ||
      prevLease.precision !== precision ||
      tsMs - prevLease.tsMs >= LEASE_MS;
    if (leaseDue && ledger.length < 256) {
      appendLedger(seq, client, precision, data, tsMs);
      lastLeaseByClient[client] = { tsMs, precision };
    }
    emitSSE('disclosure', { seq, client, precision, ts_ms: tsMs });
  }

  function recordClientRefusal(
    client: string,
    reason: 'unfollow' | 'revoked' | 'dormant' | 'unknown-app',
  ) {
    const tsMs = Date.now();
    if (client in flows) {
      flows[client as ClientId].refused += 1;
    }
    if (mode === 'unfollow' && reason !== 'dormant') {
      unfollowRefusedCount += 1;
      if (client === 'cloud') {
        unloggedCloudRefusals += 1;
        if (unloggedCloudRefusals >= 10) {
          flushRefusalSummary(tsMs);
        }
      }
    }
    emitSSE('refusal', { client, reason, ts_ms: tsMs });
  }

  // ---------- D7: facts -> referee -> insights ----------

  function snapshotFacts(): FactsSnapshot {
    return computeFacts(ledger, verifyLedgerChain(ledger).ok, bleDevices, obdDevices);
  }

  /** Recompute facts, regenerate the rules insights, and emit fact / insight events on change. */
  function refreshD7() {
    lastFactsRefreshMs = Date.now();
    const snap = snapshotFacts();
    const now = Date.now();
    const sigs: Record<string, string> = {};
    if (snap.f1) sigs.F1 = factSig(snap, 'F1');
    if (snap.f2) sigs.F2 = factSig(snap, 'F2');
    if (snap.f3) sigs.F3 = factSig(snap, 'F3');
    for (const [id, sig] of Object.entries(sigs)) {
      if (lastFactSigs[id] === sig) continue;
      // G3a-10: SSE fact/insight events are refetch triggers; text and counts come from GET.
      if (id === 'F1' && snap.f1) {
        emitSSE('fact', { id, count: snap.f1.count, nights: snap.f1.nights, seq_from: snap.f1.seq_from, seq_to: snap.f1.seq_to, ts_ms: now } as SSEEventMap['fact']);
      } else if (id === 'F2' && snap.f2) {
        emitSSE('fact', { id, trips: snap.f2.trips, days: snap.f2.days, ts_ms: now } as SSEEventMap['fact']);
      } else if (id === 'F3' && snap.f3) {
        emitSSE('fact', { id, requests: snap.f3.requests, ts_ms: now } as SSEEventMap['fact']);
      }
    }
    lastFactSigs = sigs;

    const tpls = rulesTemplates(snap);
    tpls.forEach((tpl, i) => {
      if (!tpl) {
        rulesInsights[i] = null;
        return;
      }
      const r = referee(snap, tpl, true, 4);
      if (r.reasons.length > 0) {
        console.warn(`[telltale-mock] rules insight ${i + 1} rejected: ${r.reasons[0]}`);
        rulesInsights[i] = null;
        return;
      }
      const prev = rulesInsights[i];
      if (prev && prev.text === r.text) return;
      const ins = labelInsight({ id: `R${i + 1}`, source: 'rules', text: r.text, cited: r.cited, ts_ms: now }, snap);
      rulesInsights[i] = ins;
      emitSSE('insight', { id: ins.id, source: ins.source, facts: ins.facts, synthetic: ins.synthetic, evidence: ins.evidence, text: ins.text.slice(0, 240), ts_ms: ins.ts_ms });
    });
  }

  /** G3a-12: rejections are coalesced into at most one refusal event (with a count) per second. */
  function noteRejection() {
    pendingRejections += 1;
    if (rejectionTimer) return;
    const flush = () => {
      rejectionTimer = null;
      if (pendingRejections <= 0) return;
      const count = pendingRejections;
      pendingRejections = 0;
      emitSSE('refusal', { client: 'ai', reason: 'insight-rejected', count, ts_ms: Date.now() });
    };
    flush();
    pendingRejections = 0;
    rejectionTimer = setTimeout(flush, 1000);
  }

  /** POST /api/insights core: an AI writer's template through the referee. */
  function submitInsight(text: string): { status: number; body: unknown } {
    if (text.length > TEXT_MAX) {
      noteRejection();
      return { status: 422, body: { accepted: false, reasons: ['insight too long'] } };
    }
    if (!/^[\x20-\x7e\n\t]*$/.test(text)) {
      noteRejection();
      return { status: 422, body: { accepted: false, reasons: ['insight must be ASCII text'] } };
    }
    const snap = snapshotFacts();
    const r = referee(snap, text, false, 6);
    if (r.reasons.length > 0) {
      noteRejection();
      return { status: 422, body: { accepted: false, reasons: r.reasons } };
    }
    const ins = labelInsight({ id: `I${++insightCounter}`, source: 'ai', text: r.text, cited: r.cited, ts_ms: Date.now() }, snap);
    aiInsights.push(ins);
    if (aiInsights.length > AI_MAX) aiInsights.shift();
    emitSSE('insight', { id: ins.id, source: ins.source, facts: ins.facts, synthetic: ins.synthetic, evidence: ins.evidence, text: ins.text.slice(0, 240), ts_ms: ins.ts_ms });
    return { status: 200, body: { accepted: true, insight: insightJson(ins, snap) } };
  }

  function listInsights() {
    const snap = snapshotFacts();
    return [...rulesInsights.filter((x): x is StoredInsight => x !== null), ...aiInsights].map((i) =>
      insightJson(i, snap),
    );
  }

  /** C7 / D-AI-01: the demo seeds a labelled synthetic week of signed overnight receipts. */
  function seedSyntheticWeek() {
    if (ledger.some((e) => e.client === 'guardian' && e.precision === 'seed-synthetic')) return;
    const nowMs = Date.now();
    const dayMs = 86_400_000;
    const midnight = new Date(nowMs);
    midnight.setHours(0, 0, 0, 0);
    const perNight = [11, 12, 12, 12]; // 47 simulated overnight polls over 4 nights
    appendLedger(disclosureSeq++, 'guardian', 'seed-synthetic', `nights:${perNight.length}`, nowMs);
    for (let n = perNight.length; n >= 1; n--) {
      const nightStart = midnight.getTime() - n * dayMs + 20 * 60_000; // 00:20 local, n nights ago
      for (let k = 0; k < perNight[perNight.length - n]; k++) {
        const simTs = nightStart + k * 12 * 60_000;
        // Signed at the REAL time; the simulated time is part of the payload (never chosen by a client).
        appendLedger(disclosureSeq++, 'cloud', 'exact', `syn@${simTs}:-33.865104,151.210650`, nowMs);
      }
    }
  }

  function clearObdUnblock(status?: 'committed' | 'expired' | 'cancelled') {
    if (obdUnblockTimer) {
      clearTimeout(obdUnblockTimer);
      obdUnblockTimer = null;
    }
    if (obdUnblockPending && status === 'expired') {
      appendLedger(disclosureSeq++, 'guardian', 'obd-unblock-expired', `uid-${obdUnblockPending.uid}:${obdUnblockPending.seq}`, Date.now());
    }
    if (obdUnblockPending && status === 'cancelled') {
      // Mirrors locd end_obd_pending(..., "driver", "obd-unblock-cancel") (DQ W3).
      appendLedger(disclosureSeq++, 'driver', 'obd-unblock-cancel', `uid-${obdUnblockPending.uid}:${obdUnblockPending.seq}`, Date.now());
    }
    if (obdUnblockPending && status) {
      emitSSE('obd_request', { action: 'unblock', device_uid: obdUnblockPending.uid, status, seq: obdUnblockPending.seq, ts_ms: Date.now() });
    }
    obdUnblockPending = null;
  }

  function modeStrictness(m: PrivacyMode): number {
    return m === 'sharing' ? 0 : m === 'discreet' ? 1 : 2;
  }

  function clearPendingRequest(reason?: 'expired' | 'cancelled' | 'committed') {
    if (pendingExpiryTimer) {
      clearTimeout(pendingExpiryTimer);
      pendingExpiryTimer = null;
    }
    if (pendingRequest && reason) {
      const prev = pendingRequest;
      pendingRequest = null;
      if (reason === 'expired') appendLedger(disclosureSeq++, 'guardian', 'mode-expired', `${prev.mode}:${prev.seq}`, Date.now());
      // Mirrors locd end_pending("cancelled", "driver", "mode-cancel"): a cancel is signed too (DQ W3).
      if (reason === 'cancelled') appendLedger(disclosureSeq++, 'driver', 'mode-cancel', `${prev.mode}:${prev.seq}`, Date.now());
      emitSSE('mode_request', {
        mode: prev.mode,
        status: reason,
        seq: prev.seq,
        ts_ms: Date.now(),
      });
    } else {
      pendingRequest = null;
    }
  }

  /**
   * MOCK ONLY: stands in for `ttctl confirm` on the QNX console (uid 205) or a wrong-uid attempt
   * (e.g. `ttctl as 200 …/ttctl confirm`). Never part of /api: tt_httpd answers 404 for /mock/*.
   */
  function mockInCarConfirm(asUid: number): { status: number; body: unknown } {
    const now = Date.now();
    const held = pendingRequest
      ? { kind: 'mode' as const, target: pendingRequest.mode, seq: pendingRequest.seq }
      : obdUnblockPending
        ? { kind: 'obd' as const, target: `uid-${obdUnblockPending.uid}`, seq: obdUnblockPending.seq }
        : null;
    if (asUid !== 205) {
      // locd: open() of /dev/location-confirm -> EACCES; one signed refusal per request; an event per attempt.
      if (held && !confirmRefusalSigned) {
        appendLedger(disclosureSeq++, `uid-${asUid}`, 'confirm-refused', `${held.target}:${held.seq}`, now);
        confirmRefusalSigned = true;
      }
      emitSSE('refusal', { client: `uid-${asUid}`, reason: 'not-in-car', ts_ms: now });
      return { status: 200, body: { ok: false, refused: true, error: `EACCES: uid ${asUid} is not the in-car control (uid 205)` } };
    }
    if (!held) return { status: 200, body: { ok: false, error: 'nothing is waiting for the in-car control' } };
    confirmRefusalSigned = false;
    if (held.kind === 'mode') {
      appendLedger(disclosureSeq++, 'in-car', 'mode-confirm', `${held.target}:${held.seq}`, now);
      setPrivacyMode(held.target as 'sharing' | 'discreet');
      return { status: 200, body: { ok: true, committed: 'mode', mode: held.target } };
    }
    appendLedger(disclosureSeq++, 'in-car', 'obd-unblock-confirm', `${held.target}:${held.seq}`, now);
    const dev = obdDevices.find((d) => d.device === 'unknown-dongle');
    if (dev) {
      dev.status = 'flagged';
      emitSSE('obd', { device: dev.device, pid: dev.last_pid, status: 'flagged' });
    }
    clearObdUnblock('committed');
    refreshD7();
    return { status: 200, body: { ok: true, committed: 'obd_unblock' } };
  }

  function holdLooseningRequest(nextMode: 'sharing' | 'discreet') {
    if (pendingRequest) {
      clearPendingRequest('cancelled');
    }
    const tsMs = Date.now();
    flushRefusalSummary(tsMs);
    const reqEntry = appendLedger(disclosureSeq++, 'driver', 'mode-request', nextMode, tsMs);
    confirmRefusalSigned = false;
    pendingRequest = {
      mode: nextMode,
      since_ts_ms: tsMs,
      seq: reqEntry.seq,
    };
    emitSSE('mode_request', {
      mode: nextMode,
      status: 'held',
      seq: reqEntry.seq,
      ts_ms: tsMs,
    });
    // C1/D6: expires automatically after 15 s if not confirmed on the in-car QNX console (uid 205).
    pendingExpiryTimer = setTimeout(() => {
      pendingExpiryTimer = null;
      clearPendingRequest('expired');
    }, 15_000);
  }

  function setPrivacyMode(nextMode: PrivacyMode) {
    const prevMode = mode;
    const tsMs = Date.now();
    if (pendingRequest) {
      clearPendingRequest(pendingRequest.mode === nextMode ? 'committed' : 'cancelled');
    }
    flushRefusalSummary(tsMs);
    mode = nextMode;
    syncFlowPrecisions();
    if (nextMode !== prevMode) {
      const modeEntry = appendLedger(disclosureSeq++, 'driver', 'mode', nextMode, tsMs);
      if (nextMode === 'unfollow') {
        unfollowSinceSeq = modeEntry.seq;
        unfollowSinceTsMs = tsMs;
        unfollowRefusedCount = 0;
        unfollowCloudDisclosures = 0;
      } else {
        unfollowSinceSeq = null;
        unfollowSinceTsMs = null;
        unfollowRefusedCount = 0;
        unfollowCloudDisclosures = 0;
      }
    }
    emitSSE('mode', { mode });
    // Mirror generation revocation on open cloud handle when transitioning to unfollow.
    if (nextMode === 'unfollow' && prevMode !== 'unfollow') {
      recordClientRefusal('cloud', 'revoked');
    }
  }

  function startNonCompliantStorm() {
    if (nonCompliantTimer) return;
    cloudNonCompliant = true;
    nonCompliantTimer = setInterval(() => {
      if (!cloudNonCompliant) return;
      if (mode === 'unfollow') {
        recordClientRefusal('cloud', 'unfollow');
      } else {
        const pos = currentPosition();
        const prec: PrecisionLevel = mode === 'discreet' ? 'city' : 'exact';
        const data =
          prec === 'city'
            ? `${pos.lat.toFixed(1)},${pos.lon.toFixed(1)}`
            : `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`;
        recordClientDisclosure('cloud', prec, data);
      }
    }, 260);
  }

  function stopNonCompliantStorm() {
    cloudNonCompliant = false;
    if (nonCompliantTimer) {
      clearInterval(nonCompliantTimer);
      nonCompliantTimer = null;
    }
  }

  function triggerDiscoveryReveal() {
    discoveryRevealed = true;
    const unknownBle = bleDevices.find((b) => b.tag === 'unknown-1');
    if (unknownBle) {
      unknownBle.trips_seen = 9;
      unknownBle.days = 4;
      unknownBle.status = 'flagged';
      emitSSE('ble', {
        tag: unknownBle.tag,
        trips_seen: unknownBle.trips_seen,
        status: unknownBle.status,
      });
    }

    let dongle = obdDevices.find((d) => d.device === 'unknown-dongle');
    if (!dongle) {
      dongle = {
        device: 'unknown-dongle',
        uid: 271,
        requests: 42,
        last_pid: 'gps',
        status: 'flagged',
      };
      obdDevices.push(dongle);
    } else {
      dongle.requests = Math.max(dongle.requests + 1, 42);
      dongle.last_pid = 'gps';
      if (dongle.status !== 'blocked') {
        dongle.status = 'flagged';
      }
    }
    emitSSE('obd', {
      device: dongle.device,
      pid: dongle.last_pid,
      status: dongle.status,
    });

    seedSyntheticWeek();
    refreshD7();
    if (aiExplainerEnabled && !aiInsights.some((i) => i.facts.includes('F1'))) {
      // Stand-in for the T-AI-2 Mac explainer posting through the same referee.
      const r = submitInsight(MOCK_EXPLAINER_TEMPLATE);
      if (r.status !== 200) console.warn('[telltale-mock] explainer insight rejected', JSON.stringify(r.body));
    }
  }

  function triggerCrashRelease() {
    sosReleased = true;
    syncFlowPrecisions();
    const tsMs = Date.now();
    flushRefusalSummary(tsMs);
    // Placeholder mock values (not QNX measurements).
    const MOCK_CRASH_LATENCY_US = 38;
    const MOCK_SOS_E2E_LATENCY_US = 112;
    emitSSE('crash', {
      latency_us: MOCK_CRASH_LATENCY_US,
      e2e_latency_us: MOCK_SOS_E2E_LATENCY_US,
      ts_ms: tsMs,
    });
    const pos = currentPosition();
    recordClientDisclosure('sos', 'exact', `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`, true);
  }

  function triggerKillGuardian() {
    // Simulate SIGKILL of locd followed by tt_super fail-closed respawn restoring persisted mode.
    guardianPid += 87;
    guardianRestarts += 1;
    // CONFIRM-WORKFLOW §1.4 + Errata: a held MODE request is expired by the restarted locd
    // (guardian|mode-expired + mode_request expired); a held OBD unblock is dropped with no outcome
    // receipt (fail-closed: the device stays blocked). The mode is restored from the signed ledger.
    clearPendingRequest('expired');
    clearObdUnblock();
    confirmRefusalSigned = false;
    // Placeholder mock value (not a QNX measurement).
    lastRestartMs = 14;
    syncFlowPrecisions();
    emitSSE('guardian_restart', {
      pid: guardianPid,
      downtime_ms: lastRestartMs,
      mode_restored: mode,
    });
    // Verify fail-closed immediately: if in unfollow, cloud attempt is refused right after restart.
    if (mode === 'unfollow') {
      recordClientRefusal('cloud', 'unfollow');
    }
    if (sosReleased) {
      const pos = currentPosition();
      recordClientDisclosure('sos', 'exact', `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`);
    }
  }

  function runTamperDemo(): LedgerVerifyResult {
    // Ensure at least 3 entries exist so tampering an interior entry demonstrates hash-chain breakage clearly.
    if (ledger.length < 3) {
      const pos = currentPosition();
      appendLedger(disclosureSeq++, 'insurer', 'speed', `${pos.kmh}km/h`, Date.now());
    }
    const copy: LedgerEntry[] = ledger.map((e) => ({ ...e }));
    const targetIdx = Math.min(2, copy.length - 1);
    // Edit a COPY of the ledger by altering one coordinate/speed digit; never mutate real ledger.
    const orig = copy[targetIdx].data;
    const lastChar = orig.slice(-1);
    copy[targetIdx].data = orig.slice(0, -1) + (lastChar === '9' ? '8' : '9');

    const verifyResult = verifyLedgerChain(copy);
    emitSSE('ledger_verify', verifyResult);
    return verifyResult;
  }

  function clearScenarioTimers() {
    for (const t of scenarioTimers) {
      clearTimeout(t);
    }
    scenarioTimers = [];
  }

  function scheduleStoryboardScenario(force = false) {
    clearScenarioTimers();
    if (!autoplayEnabled && !force) return;

    const at = (ms: number, fn: () => void) => {
      scenarioTimers.push(setTimeout(fn, Math.round(ms * paceScale)));
    };

    // Walks the video storyboard end-to-end:
    // 1. Sharing (0s - 4.2s)
    // 2. AI + Sweep discovery (4.2s)
    at(4_200, () => {
      triggerDiscoveryReveal();
    });

    // 3a. Discreet mode preview: owner app transitions exact -> city (8.2s)
    at(8_200, () => {
      setPrivacyMode('discreet');
    });

    // 3b. Full Unfollow cut-off: owner app transitions city -> nothing new (11.8s)
    at(11_800, () => {
      setPrivacyMode('unfollow');
    });

    // 4. Non-compliant cloud process hammers /dev/location and is refused by kernel uid check (15.0s)
    at(15_000, () => {
      startNonCompliantStorm();
    });

    // Calm non-compliant burst after demonstrating refusals so subsequent crash pulse stands out clearly (18.8s)
    at(18_800, () => {
      stopNonCompliantStorm();
    });

    // 5. Simulated airbag crash pulse releases SOS immediately while cloud remains refused (19.6s)
    at(19_600, () => {
      triggerCrashRelease();
    });

    // 6. Guardian SIGKILL -> tt_super restarts locd fail-closed with mode preserved + SOS working (23.5s)
    at(23_500, () => {
      triggerKillGuardian();
    });

    // 7. Intact verification followed by non-destructive tamper check on ledger copy (27.0s & 28.8s)
    at(27_000, () => {
      const okRes = verifyLedgerChain(ledger);
      emitSSE('ledger_verify', okRes);
    });

    at(28_800, () => {
      runTamperDemo();
    });
  }

  function resetDemoState(restartScenario = autoplayEnabled) {
    stopNonCompliantStorm();
    clearScenarioTimers();
    clearPendingRequest();
    routeIdx = 0;
    mode = 'sharing';
    sosReleased = false;
    discoveryRevealed = false;
    guardianPid = 4102;
    guardianRestarts = 0;
    lastRestartMs = null;
    unfollowSinceSeq = null;
    unfollowSinceTsMs = null;
    unfollowRefusedCount = 0;
    unfollowCloudDisclosures = 0;
    flows = {
      navigation: { client: 'navigation', precision: 'exact', served: 8, refused: 0, leaves_car: false },
      cloud: { client: 'cloud', precision: 'exact', served: 8, refused: 0, leaves_car: true },
      insurer: { client: 'insurer', precision: 'speed', served: 8, refused: 0, leaves_car: true },
      sos: { client: 'sos', precision: 'none', served: 0, refused: 2, leaves_car: true },
    };
    obdDevices = [
      { device: 'scanner', uid: 270, requests: 4, last_pid: 'vin', status: 'known' },
    ];
    bleDevices = [
      { tag: 'driver-phone', trips_seen: 14, days: 7, known: true, status: 'known' },
      { tag: 'key-fob', trips_seen: 14, days: 7, known: true, status: 'known' },
      { tag: 'unknown-1', trips_seen: 2, days: 1, known: false, status: 'monitoring' },
    ];
    seedInitialLedger();
    clearObdUnblock();
    aiInsights = [];
    rulesInsights = [null, null, null];
    insightCounter = 0;
    lastFactSigs = {};
    pendingRejections = 0;
    refreshD7();
    emitSSE('mode', { mode });
    emitSSE('ledger_verify', verifyLedgerChain(ledger));
    if (restartScenario) {
      scheduleStoryboardScenario(true);
    }
  }

  seedInitialLedger();
  refreshD7();
  scheduleStoryboardScenario();

  // 1 Hz GNSS & client polling tick (mirrors gnss_sim + nav/cloud/insurer/sos 1 Hz polling in ARCHITECTURE §3).
  const tickTimer = setInterval(() => {
    routeIdx = (routeIdx + 1) % SYDNEY_ROUTE.length;
    const pos = currentPosition();

    // Navigation (uid 210): stays inside the car, always receives exact GPS.
    recordClientDisclosure('navigation', 'exact', `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`);

    // Cloud / owner app (uid 220): depends on mode.
    if (mode === 'sharing') {
      recordClientDisclosure('cloud', 'exact', `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`);
    } else if (mode === 'discreet') {
      recordClientDisclosure('cloud', 'city', `${pos.lat.toFixed(1)},${pos.lon.toFixed(1)}`);
    } else if (!cloudNonCompliant) {
      // Standard 1 Hz poll gets refused when Unfollow is active.
      recordClientRefusal('cloud', 'unfollow');
    }

    // Insurer (uid 230): speed only, never coordinates (sampled every 2s to keep ledger readable).
    if (routeIdx % 2 === 0) {
      recordClientDisclosure('insurer', 'speed', `${pos.kmh}km/h`);
    }

    // SOS (uid 240): dormant until crash pulse releases exact coordinates.
    if (sosReleased) {
      recordClientDisclosure('sos', 'exact', `${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`);
    } else if (routeIdx % 4 === 0) {
      recordClientRefusal('sos', 'dormant');
    }

    // OBD dongle periodic 10s poll once plugged in / discovered.
    const dongle = obdDevices.find((d) => d.device === 'unknown-dongle');
    if (dongle && routeIdx % 5 === 0) {
      dongle.requests += 1;
      dongle.last_pid = 'gps';
      emitSSE('obd', {
        device: dongle.device,
        pid: dongle.last_pid,
        status: dongle.status,
      });
      if (Date.now() - lastFactsRefreshMs >= 5_000) refreshD7();
    }
  }, 1_000);

  // SSE heartbeat comment every 15s so proxies/browsers keep idle connections healthy.
  const heartbeatTimer = setInterval(() => {
    for (const res of sseClients) {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n');
      }
    }
  }, 15_000);

  function buildStateSnapshot(): TelltaleState {
    const snapshot: TelltaleState = {
      source: 'mock',
      mode,
      sos_released: sosReleased,
      uptime_s: Math.max(1, Math.floor((Date.now() - bootTimeMs) / 1000)),
      position: currentPosition(),
      flows: [flows.navigation, flows.cloud, flows.insurer, flows.sos],
      guardian: {
        pid: guardianPid,
        restarts: guardianRestarts,
        last_restart_ms: lastRestartMs,
      },
      obd: obdDevices,
      ble: bleDevices,
    };
    if (mode === 'unfollow' && unfollowSinceSeq !== null && unfollowSinceTsMs !== null) {
      snapshot.proof = {
        since_seq: unfollowSinceSeq,
        since_ts_ms: unfollowSinceTsMs,
        refused: unfollowRefusedCount,
        cloud_disclosures: unfollowCloudDisclosures,
        verified: verifyLedgerChain(ledger).ok,
      };
    }
    if (pendingRequest !== null) {
      snapshot.pending = { ...pendingRequest };
    }
    return snapshot;
  }

  function getAllowedControlOrigins(): { hosts: Set<string>; origins: Set<string> } {
    const addr = server.address();
    const boundPort = typeof addr === 'object' && addr ? addr.port : PORT;
    const hosts = new Set([`localhost:${boundPort}`, `127.0.0.1:${boundPort}`]);
    const origins = new Set([
      `http://localhost:${boundPort}`,
      `http://127.0.0.1:${boundPort}`,
    ]);
    return { hosts, origins };
  }

  function validateControlRequest(req: http.IncomingMessage): string | null {
    const rawHost = req.headers.host;
    const hostHeader = (Array.isArray(rawHost) ? rawHost[0] : rawHost ?? '').trim();
    if (!hostHeader) {
      return 'Missing Host header';
    }

    const { hosts: allowedHosts, origins: allowedOrigins } = getAllowedControlOrigins();
    const normalizedHost = hostHeader.toLowerCase();
    if (!allowedHosts.has(normalizedHost)) {
      return `Untrusted Host header (${hostHeader})`;
    }

    const rawOrigin = req.headers.origin;
    if (rawOrigin === undefined) {
      return 'Missing Origin header (N1)';
    }
    const originStr = (Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin).trim();
    if (!originStr) {
      return 'Empty Origin header (N1)';
    }
    try {
      const originUrl = new URL(originStr);
      if (originUrl.protocol !== 'http:') {
        return `Disallowed Origin scheme: ${originUrl.protocol}`;
      }
      const normalizedOrigin = originUrl.origin.toLowerCase();
      if (!allowedOrigins.has(normalizedOrigin)) {
        return `Foreign Origin rejected (${originUrl.origin})`;
      }
      if (originUrl.host.toLowerCase() !== normalizedHost) {
        return `Origin/Host mismatch (${originUrl.host} !== ${hostHeader})`;
      }
    } catch {
      return `Invalid Origin header: ${originStr}`;
    }

    const rawCt = req.headers['content-type'];
    const ctHeader = Array.isArray(rawCt) ? rawCt[0] : rawCt ?? '';
    const mediaType = ctHeader.split(';')[0].trim().toLowerCase();
    if (mediaType !== 'application/json') {
      return `Content-Type must be application/json (got "${mediaType || 'missing'}")`;
    }

    const rawDriver = req.headers['x-telltale-driver'];
    const driverHeader = (Array.isArray(rawDriver) ? rawDriver[0] : rawDriver ?? '').trim();
    if (driverHeader !== '1') {
      return 'Missing or invalid X-Telltale-Driver: 1 header';
    }

    return null;
  }

  function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
  }

  function handleControlAction(action: string, res: http.ServerResponse) {
    // Pause scripted auto-advance when an operator/test takes manual control (except reset_demo).
    if (action !== 'reset_demo') {
      clearScenarioTimers();
    }

    switch (action as ControlAction | 'discover_demo') {
      case 'unfollow_on':
        setPrivacyMode('unfollow');
        sendJson(res, 200, { ok: true });
        return;
      case 'unfollow_discreet':
        if (modeStrictness('discreet') < modeStrictness(mode) && obdUnblockPending) {
          sendJson(res, 500, { ok: false, error: 'Control action failed' }); // locd EBUSY
          return;
        }
        if (modeStrictness('discreet') < modeStrictness(mode)) {
          holdLooseningRequest('discreet');
          sendJson(res, 200, { ok: true, pending: true });
        } else {
          setPrivacyMode('discreet');
          sendJson(res, 200, { ok: true });
        }
        return;
      case 'unfollow_off':
        stopNonCompliantStorm();
        if (modeStrictness('sharing') < modeStrictness(mode) && obdUnblockPending) {
          sendJson(res, 500, { ok: false, error: 'Control action failed' }); // locd EBUSY
          return;
        }
        if (modeStrictness('sharing') < modeStrictness(mode)) {
          holdLooseningRequest('sharing');
          sendJson(res, 200, { ok: true, pending: true });
        } else {
          setPrivacyMode('sharing');
          sendJson(res, 200, { ok: true });
        }
        return;
      case 'cancel_request':
        clearPendingRequest('cancelled');
        sendJson(res, 200, { ok: true });
        return;
      case 'crash':
        triggerCrashRelease();
        sendJson(res, 200, { ok: true });
        return;
      case 'kill_guardian':
        triggerKillGuardian();
        sendJson(res, 200, { ok: true });
        return;
      case 'cloud_noncompliant_on':
        startNonCompliantStorm();
        sendJson(res, 200, { ok: true });
        return;
      case 'obd_block': {
        let target = obdDevices.find((d) => d.device === 'unknown-dongle');
        if (!target) {
          triggerDiscoveryReveal();
          target = obdDevices.find((d) => d.device === 'unknown-dongle');
        }
        if (target) {
          // Blocking is a tightening: immediate for the driver (uid 200). It cancels a held unblock.
          clearObdUnblock(obdUnblockPending ? 'cancelled' : undefined);
          target.status = 'blocked';
          emitSSE('obd', { device: target.device, pid: target.last_pid, status: 'blocked' });
          refreshD7();
        }
        sendJson(res, 200, { ok: true });
        return;
      }
      case 'obd_unblock': {
        // G1-C6: unblocking is a loosening. locd signs driver|obd-unblock-request|uid-N and holds it
        // until the in-car console (uid 205) confirms; the mock has no console, so it expires (15 s).
        const target = obdDevices.find((d) => d.device === 'unknown-dongle');
        if (pendingRequest) {
          sendJson(res, 500, { ok: false, error: 'Control action failed' }); // locd EBUSY
          return;
        }
        if (target && target.status === 'blocked' && !obdUnblockPending) {
          const tsMs = Date.now();
          const seq = disclosureSeq++;
          appendLedger(seq, 'driver', 'obd-unblock-request', `uid-${target.uid}`, tsMs);
          obdUnblockPending = { seq, uid: target.uid, since: tsMs };
          confirmRefusalSigned = false;
          emitSSE('obd_request', { action: 'unblock', device_uid: target.uid, status: 'held', seq, ts_ms: tsMs });
          obdUnblockTimer = setTimeout(() => {
            obdUnblockTimer = null;
            clearObdUnblock('expired');
          }, 15_000);
        }
        sendJson(res, 200, { ok: true, pending: true });
        return;
      }
      case 'tamper_demo': {
        const verifyResult = runTamperDemo();
        // Return ok:true per POST /api/control contract alongside the ledger_verify result (also emitted on SSE).
        sendJson(res, 200, { ok: true, verify: verifyResult });
        return;
      }
      case 'reset_demo':
        resetDemoState(autoplayEnabled);
        sendJson(res, 200, { ok: true });
        return;
      case 'discover_demo':
        // Convenience helper for deterministic test harnesses; UI uses standard §4 endpoints only.
        triggerDiscoveryReveal();
        sendJson(res, 200, { ok: true });
        return;
      default:
        sendJson(res, 400, { ok: false, error: `Unknown control action: ${action}` });
    }
  }

  function tryServeStatic(reqPath: string, res: http.ServerResponse): boolean {
    if (!fs.existsSync(DIST_DIR)) {
      return false;
    }
    const cleanRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const candidate = path.resolve(DIST_DIR, cleanRel);
    // Prevent directory traversal outside dist/.
    if (!candidate.startsWith(DIST_DIR + path.sep) && candidate !== DIST_DIR) {
      res.writeHead(403);
      res.end('Forbidden');
      return true;
    }
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const content = fs.readFileSync(candidate);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.length,
      });
      res.end(content);
      return true;
    }
    return false;
  }

  const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = parsedUrl.pathname;

    if (req.method === 'GET' && pathname === '/api/state') {
      sendJson(res, 200, buildStateSnapshot());
      return;
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n: connected\n\n');

      // Replay missed events if browser reconnects with Last-Event-ID header.
      const lastEventHeader = req.headers['last-event-id'];
      const lastId = typeof lastEventHeader === 'string' ? Number(lastEventHeader) : NaN;
      if (!Number.isNaN(lastId)) {
        for (const ev of eventBuffer) {
          if (ev.id > lastId) {
            res.write(`id: ${ev.id}\nevent: ${ev.type}\ndata: ${ev.dataJson}\n\n`);
          }
        }
      }

      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/ledger') {
      sendJson(res, 200, { entries: ledger });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/ledger/verify') {
      const result = verifyLedgerChain(ledger);
      emitSSE('ledger_verify', result);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/history') {
      const hoursParam = Number(parsedUrl.searchParams.get('hours') ?? 168);
      const clampedHours = Number.isFinite(hoursParam) && hoursParam > 0 ? Math.min(hoursParam, 720) : 168;
      const allRecords = generateSyntheticHistory(Date.now(), discoveryRevealed);
      const cutoff = Date.now() - clampedHours * 3_600_000;
      sendJson(res, 200, {
        synthetic: true,
        records: allRecords.filter((r) => r.ts_ms >= cutoff),
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/facts') {
      sendJson(res, 200, { facts: factsList(snapshotFacts()) });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/insights') {
      sendJson(res, 200, { insights: listInsights() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/insights') {
      // Same G0-04 gate as /api/control (Origin, Host, JSON, X-Telltale-Driver).
      const rejectionReason = validateControlRequest(req);
      if (rejectionReason) {
        req.resume();
        sendJson(res, 403, { ok: false, error: `Forbidden: ${rejectionReason}` });
        return;
      }
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        if (raw.length < 8192) raw += chunk;
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}') as { text?: unknown };
          if (typeof parsed.text !== 'string') {
            sendJson(res, 400, { ok: false, error: 'Missing string field "text"' });
            return;
          }
          const r = submitInsight(parsed.text);
          sendJson(res, r.status, r.body);
        } catch {
          sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
        }
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/mock/in-car-confirm') {
      // MOCK ONLY (CONFIRM-WORKFLOW §3). Same G0-04 gate so a foreign page cannot press it either.
      const rejectionReason = validateControlRequest(req);
      if (rejectionReason) {
        req.resume();
        sendJson(res, 403, { ok: false, error: `Forbidden: ${rejectionReason}` });
        return;
      }
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        if (raw.length < 1024) raw += chunk;
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}') as { uid?: unknown };
          const uid = parsed.uid === 200 ? 200 : 205;
          const r = mockInCarConfirm(uid);
          sendJson(res, r.status, r.body);
        } catch {
          sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
        }
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/control') {
      const rejectionReason = validateControlRequest(req);
      if (rejectionReason) {
        console.warn(`[telltale-mock] 403 POST /api/control: ${rejectionReason}`);
        req.resume();
        sendJson(res, 403, { ok: false, error: `Forbidden: ${rejectionReason}` });
        return;
      }

      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        if (raw.length < 8192) {
          raw += chunk;
        }
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}') as { action?: unknown };
          if (typeof parsed.action !== 'string' || !parsed.action) {
            sendJson(res, 400, { ok: false, error: 'Missing string field "action"' });
            return;
          }
          handleControlAction(parsed.action, res);
        } catch {
          sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
        }
      });
      return;
    }

    if (req.method === 'GET' && tryServeStatic(pathname, res)) {
      return;
    }

    sendJson(res, 404, { ok: false, error: `Not found: ${pathname}` });
  });

  function closeAll() {
    clearInterval(tickTimer);
    clearObdUnblock();
    if (rejectionTimer) clearTimeout(rejectionTimer);
    clearInterval(heartbeatTimer);
    stopNonCompliantStorm();
    clearScenarioTimers();
    clearPendingRequest();
    for (const client of sseClients) {
      client.end();
    }
    sseClients.clear();
  }

  server.on('close', closeAll);

  return {
    server,
    closeAll,
    triggerDiscoveryReveal,
    resetDemoState,
  };
}

// Run standalone when invoked directly (`npm run mock`).
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const { server, closeAll } = createMockServer();
  server.listen(PORT, () => {
    const servingDist = fs.existsSync(DIST_DIR)
      ? ` + static dist/ from ${DIST_DIR}`
      : ' (run "npm run build" to also serve dist/ at /)';
    console.log(`[telltale-mock] Listening on http://localhost:${PORT}${servingDist}`);
  });

  const shutdown = () => {
    closeAll();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
