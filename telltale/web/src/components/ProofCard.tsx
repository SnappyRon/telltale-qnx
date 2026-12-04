import type { LedgerVerifyResult, ProofSummary } from '../types';

interface ProofCardProps {
  proof: ProofSummary;
  verifyState: LedgerVerifyResult | null;
  nowMs: number;
  onInspectLedger: () => void;
}

function formatDuration(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function ProofCard({
  proof,
  verifyState,
  nowMs,
  onInspectLedger,
}: ProofCardProps) {
  const tamperDetected = verifyState !== null && !verifyState.ok;
  const isVerified = proof.verified && !tamperDetected;
  const badEntry = tamperDetected ? verifyState.bad_entry : null;
  const zeroCloudDisclosures = proof.cloud_disclosures === 0;

  const hasValidTs = proof.since_ts_ms > 0 && nowMs >= proof.since_ts_ms;
  const sinceLabel = hasValidTs
    ? `Since Unfollow (${formatDuration(nowMs - proof.since_ts_ms)})`
    : 'Since Unfollow';

  return (
    <section
      class={`panel proof-card ${isVerified ? 'proof-card-ok' : 'proof-card-tampered'}`}
      data-testid="proof-card"
      aria-label="Unfollow Privacy Proof"
    >
      <div class="proof-card-header">
        <div class="proof-title-row">
          <span class="proof-heading" data-testid="proof-since-heading">
            {sinceLabel}
          </span>
          <span class="proof-seq-chip mono-cell">{`from receipt #${proof.since_seq}`}</span>
        </div>

        <button
          type="button"
          class={`proof-verify-link ${isVerified ? 'proof-status-ok' : 'proof-status-bad'}`}
          data-testid="proof-verify-status"
          onClick={onInspectLedger}
          title="Jump to signed disclosure receipts ledger"
        >
          {isVerified
            ? 'signed log verified ✓'
            : badEntry !== null
              ? `log altered at entry #${badEntry}`
              : 'log altered — inspect ledger'}
        </button>
      </div>

      <div class="proof-metrics-row">
        <div class="proof-metric">
          <span class="proof-metric-val mono-cell" data-testid="proof-refused-count">
            {proof.refused}
          </span>
          <span class="proof-metric-label">attempts refused</span>
        </div>

        <div class="proof-metric">
          <span
            class={`proof-metric-val mono-cell ${
              zeroCloudDisclosures ? 'proof-zero-green' : 'proof-nonzero-warn'
            }`}
            data-testid="proof-cloud-disclosures"
          >
            {proof.cloud_disclosures}
          </span>
          <span class="proof-metric-label">sent to the cloud</span>
        </div>
      </div>
    </section>
  );
}
