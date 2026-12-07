// Shared §4 HTTP & SSE contract types (mirrors telltale/ARCHITECTURE.md §4).
// Written with erasable TypeScript syntax only so Node 24 can also import or strip cleanly.

export type PrivacyMode = 'sharing' | 'discreet' | 'unfollow';
export type TelemetrySource = 'mock' | 'qnx';
export type ClientId = 'navigation' | 'cloud' | 'insurer' | 'sos';
export type PrecisionLevel = 'exact' | 'city' | 'speed' | 'none';
export type RefusalReason = 'unfollow' | 'revoked' | 'dormant' | 'unknown-app' | 'insight-rejected' | 'not-in-car';
export type ObdStatus = 'known' | 'flagged' | 'blocked';

export interface VehiclePosition {
  lat: number;
  lon: number;
  kmh: number;
  trip: number;
}

export interface ClientFlow {
  client: ClientId;
  precision: PrecisionLevel;
  served: number;
  refused: number;
  leaves_car: boolean;
}

export interface GuardianHealth {
  pid: number;
  restarts: number;
  last_restart_ms: number | null;
}

export interface ObdDeviceState {
  device: string;
  uid: number;
  requests: number;
  last_pid: string;
  status: ObdStatus;
}

export interface BleSightingState {
  tag: string;
  trips_seen: number;
  days: number;
  known: boolean;
  status: string;
}

export interface ProofSummary {
  since_seq: number;
  since_ts_ms: number;
  refused: number;
  cloud_disclosures: number;
  verified: boolean;
}

export interface PendingLoosening {
  mode: 'sharing' | 'discreet';
  since_ts_ms: number;
  seq: number;
}

export interface TelltaleState {
  source?: TelemetrySource;
  mode: PrivacyMode;
  sos_released: boolean;
  uptime_s: number;
  position: VehiclePosition;
  flows: ClientFlow[];
  guardian: GuardianHealth;
  obd: ObdDeviceState[];
  ble: BleSightingState[];
  proof?: ProofSummary;
  pending?: PendingLoosening;
}

export interface LedgerEntry {
  seq: number;
  ts_ms: number;
  client: ClientId | (string & {});
  precision: PrecisionLevel | 'mode' | 'refused' | (string & {});
  data: string;
  mac: string;
}

export interface LedgerResponse {
  entries: LedgerEntry[];
}

export interface LedgerVerifyResult {
  ok: boolean;
  entries: number;
  bad_entry: number | null;
}

export interface HistoryRecord {
  ts_ms: number;
  client: string;
  lat: number;
  lon: number;
  parked: boolean;
  /** D7 amendment (G3a-08): from a labelled synthetic replay receipt */
  synthetic?: boolean;
}

/** D7 amendment (G3a-08): QNX computes the top-level flag (true only if EVERY
 * record is synthetic). The UI labels the history as synthetic whenever ANY
 * record is, so mixed live + synthetic data is never shown unlabelled. */
export function historyHasSynthetic(h: HistoryResponse): boolean {
  return h.synthetic === true || (h.records ?? []).some((r) => r.synthetic === true);
}

/**
 * T-WEB-5 "Try a bad AI answer" demo control (X-ray only): a natural hallucination with a literal
 * number and a spelled-out number and no placeholder. The browser posts it to POST /api/insights on
 * the mock and on QNX alike; the QNX referee must reject it, and the X-ray shows the rejection live.
 */
export const BAD_AI_ANSWER_TEMPLATE = 'Your car was checked 52 times overnight, on four nights.';

export interface HistoryResponse {
  synthetic?: boolean;
  records: HistoryRecord[];
}

export type ControlAction =
  | 'unfollow_on'
  | 'unfollow_discreet'
  | 'unfollow_off'
  | 'cancel_request'
  | 'crash'
  | 'kill_guardian'
  | 'cloud_noncompliant_on'
  | 'obd_block'
  | 'obd_unblock'
  | 'tamper_demo'
  | 'reset_demo';

export interface ControlResponse {
  ok: boolean;
  pending?: boolean;
  error?: string;
  entries?: number;
  bad_entry?: number | null;
  verify?: LedgerVerifyResult;
}

export interface DisclosureEvent {
  seq: number;
  client: ClientId;
  precision: PrecisionLevel;
  ts_ms: number;
}

export interface RefusalEvent {
  client: string;
  reason: RefusalReason;
  ts_ms: number;
  /** D7 amendment: coalesced insight rejections (client "ai"), at most 1 event/s */
  count?: number;
}

// ---------- D7: AI detective (facts -> AI wording -> QNX referee) ----------

export type FactEvidence = 'signed-receipts' | 'simulator-counter';
export type InsightEvidence = FactEvidence | 'mixed';

/** GET /api/facts item: counts only, never coordinates. */
export interface Fact {
  id: string; // F1 | F2 | F3
  kind: 'overnight_polling' | 'ble_following' | 'obd_location_requests';
  source: 'ledger' | 'ble' | 'obd';
  evidence: FactEvidence;
  count?: number;
  nights?: number;
  window_start_h?: number;
  window_end_h?: number;
  seq_from?: number;
  seq_to?: number;
  synthetic?: boolean;
  count_synthetic?: number;
  count_live?: number;
  chain_verified?: boolean;
  tag?: string;
  trips?: number;
  days?: number;
  device?: string;
  uid?: number;
  requests?: number;
  status?: string;
}

export interface FactsResponse {
  facts: Fact[];
}

/** An insight accepted by the QNX referee (numbers rendered by QNX from facts). */
export interface Insight {
  id: string;
  source: 'ai' | 'rules';
  facts: string; // e.g. "F1,F3"
  text: string;
  ts_ms: number;
  verified?: 'numbers-and-receipts';
  synthetic: boolean;
  evidence: InsightEvidence;
  chain_head?: number;
  receipts?: string; // "#a-#b" when F1 is cited
  stale?: boolean;
}

export interface InsightsResponse {
  insights: Insight[];
}

export type InsightPostResponse =
  | { accepted: true; insight: Insight }
  | { accepted: false; reasons: string[] };

export interface FactEvent {
  id: string;
  ts_ms: number;
}

export interface InsightEvent {
  id: string;
  source: 'ai' | 'rules';
  facts: string;
  text: string;
  ts_ms: number;
  synthetic: boolean;
  /** Required by contract/insight.schema.json (G3a-03) */
  evidence: InsightEvidence;
}

/** G1-C6: an OBD unblock is a loosening, held in locd until the in-car (uid 205) confirm. */
export interface ObdRequestEvent {
  action: 'unblock';
  device_uid: number;
  status: 'held' | 'committed' | 'expired' | 'cancelled';
  seq: number;
  ts_ms: number;
}

export interface ModeEvent {
  mode: PrivacyMode;
}

export interface ModeRequestEvent {
  mode: 'sharing' | 'discreet';
  status: 'held' | 'committed' | 'expired' | 'cancelled';
  seq: number;
  ts_ms: number;
}

export interface CrashEvent {
  latency_us?: number;
  e2e_latency_us?: number;
  ts_ms: number;
}

export interface GuardianRestartEvent {
  pid: number;
  downtime_ms: number;
  mode_restored: PrivacyMode;
}

export interface ObdEvent {
  device: string;
  pid: string;
  status: ObdStatus;
}

export interface BleEvent {
  tag: string;
  trips_seen: number;
  status: string;
}

export interface SSEEventMap {
  disclosure: DisclosureEvent;
  refusal: RefusalEvent;
  mode: ModeEvent;
  mode_request: ModeRequestEvent;
  crash: CrashEvent;
  guardian_restart: GuardianRestartEvent;
  obd: ObdEvent;
  ble: BleEvent;
  ledger_verify: LedgerVerifyResult;
  fact: FactEvent;
  insight: InsightEvent;
  obd_request: ObdRequestEvent;
}

export type SSEEventType = keyof SSEEventMap;
