// Shared §4 HTTP & SSE contract types (mirrors telltale/ARCHITECTURE.md §4).
// Written with erasable TypeScript syntax only so Node 24 can also import or strip cleanly.

export type PrivacyMode = 'sharing' | 'discreet' | 'unfollow';
export type TelemetrySource = 'mock' | 'qnx';
export type ClientId = 'navigation' | 'cloud' | 'insurer' | 'sos';
export type PrecisionLevel = 'exact' | 'city' | 'speed' | 'none';
export type RefusalReason = 'unfollow' | 'revoked' | 'dormant' | 'unknown-app';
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
}

export type SSEEventType = keyof SSEEventMap;
