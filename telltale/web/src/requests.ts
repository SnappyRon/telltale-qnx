// DQ W3: every held request closes. locd signs the outcome of a held loosening as a later receipt
// whose data is "<target>:<request seq>" (locd.c sign_request_outcome; the mock mirrors it):
//   in-car|mode-confirm, guardian|mode-expired, driver|guardian|mode-cancel,
//   in-car|obd-unblock-confirm, guardian|obd-unblock-expired, driver|guardian|obd-unblock-cancel.
import type { LedgerEntry } from './types';

export type RequestOutcomeKind = 'confirmed' | 'expired' | 'cancelled';

export interface RequestOutcome {
  kind: RequestOutcomeKind;
  /** Seq of the outcome receipt. */
  seq: number;
  /**
   * An expiry signed before the 15 s hold could have run out: the restarted guardian voided the
   * request (locd.c, "voided by guardian restart"). Inferred from the two signed timestamps until
   * the expired event carries its cause (QNX ticket Q-DQ).
   */
  onRestart: boolean;
}

/** locd holds a loosening for TT_PENDING_MS (15 s); anything clearly shorter was not a timeout. */
const HOLD_MS = 15_000;
const RESTART_SLACK_MS = 1_000;

const OUTCOME_RE = /^(?:mode|obd-unblock)-(confirm|expired|cancel)$/;

export function isRequestReceipt(e: LedgerEntry): boolean {
  return e.client === 'driver' && (e.precision === 'mode-request' || e.precision === 'obd-unblock-request');
}

/** Map from request seq to its signed outcome (only requests whose outcome is in the ledger window). */
export function requestOutcomes(ledger: ReadonlyArray<LedgerEntry>): Map<number, RequestOutcome> {
  const requestTs = new Map<number, number>();
  for (const e of ledger) if (isRequestReceipt(e)) requestTs.set(e.seq, e.ts_ms);
  const out = new Map<number, RequestOutcome>();
  for (const e of ledger) {
    const m = OUTCOME_RE.exec(e.precision);
    if (!m) continue;
    const seqMatch = /:(\d+)$/.exec(e.data);
    if (!seqMatch) continue;
    const reqSeq = Number(seqMatch[1]);
    const kind: RequestOutcomeKind = m[1] === 'confirm' ? 'confirmed' : m[1] === 'expired' ? 'expired' : 'cancelled';
    const reqTs = requestTs.get(reqSeq);
    const onRestart = kind === 'expired' && reqTs !== undefined && e.ts_ms - reqTs < HOLD_MS - RESTART_SLACK_MS;
    out.set(reqSeq, { kind, seq: e.seq, onRestart });
  }
  return out;
}

/** True when an expiry arrived before the hold could have timed out (same QNX clock for both). */
export function expiredBeforeTimeout(sinceTsMs: number, expiredTsMs: number): boolean {
  return expiredTsMs - sinceTsMs < HOLD_MS - RESTART_SLACK_MS;
}

export const RESTART_EXPIRY_NOTICE = 'The guardian restarted, so the held request was signed as expired. Nothing changed.';
export const TIMEOUT_EXPIRY_NOTICE = 'Request expired. Nothing changed.';
