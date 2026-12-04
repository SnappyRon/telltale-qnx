import type { ControlAction, LedgerEntry, LedgerVerifyResult } from '../types';

interface ReceiptsLedgerProps {
  entries: ReadonlyArray<LedgerEntry>;
  verifyState: LedgerVerifyResult | null;
  onVerify: () => Promise<void>;
  onControl: (action: ControlAction) => Promise<void>;
}

function formatTimeOfDay(tsMs: number): string {
  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function selectVisibleEntries(
  entries: ReadonlyArray<LedgerEntry>,
  badEntrySeq: number | null,
  maxRows = 6,
): LedgerEntry[] {
  if (entries.length <= maxRows) {
    return [...entries];
  }
  // When tamper_demo highlights a specific broken entry, anchor the visible slice around
  // bad_entry so the exact corrupted row and broken chain link are immediately visible on 1080p.
  if (badEntrySeq !== null) {
    const idx = entries.findIndex((e) => e.seq === badEntrySeq);
    if (idx !== -1) {
      const start = Math.max(0, Math.min(idx - 1, entries.length - maxRows));
      return entries.slice(start, start + maxRows);
    }
  }
  return entries.slice(entries.length - maxRows);
}

export function ReceiptsLedger({
  entries,
  verifyState,
  onVerify,
  onControl,
}: ReceiptsLedgerProps) {
  const badEntry = verifyState && !verifyState.ok ? verifyState.bad_entry : null;
  const visible = selectVisibleEntries(entries, badEntry, 6);

  return (
    <section
      id="receipts-ledger"
      class="panel ledger-panel"
      aria-label="Signed Disclosure Receipt Ledger"
    >
      <header class="panel-header compact-header">
        <div class="panel-title-group">
          <span class="panel-eyebrow">CRYPTOGRAPHIC AUDIT PROOF (/dev/location-ledger)</span>
          <h2 class="panel-title">HMAC-SHA256 Disclosure Receipts</h2>
        </div>

        <div class="ledger-controls">
          {verifyState && (
            <span
              class={`status-pill ${verifyState.ok ? 'pill-accent' : 'pill-danger'}`}
              role="status"
              data-testid="ledger-verify-badge"
            >
              {verifyState.ok
                ? `CHAIN INTACT (${verifyState.entries} RECEIPTS)`
                : `TAMPER DETECTED · ENTRY #${verifyState.bad_entry}`}
            </span>
          )}
          <button type="button" class="compact-action-btn btn-accent" onClick={() => void onVerify()}>
            Verify Chain
          </button>
          <button
            type="button"
            class="compact-action-btn btn-subtle"
            onClick={() => void onControl('tamper_demo')}
            title="Mutates an in-memory copy of the ledger and runs HMAC chain verification without altering real receipts"
          >
            Tamper Demo (Copy)
          </button>
        </div>
      </header>

      <div class="ledger-table-wrap">
        <table class="ledger-table">
          <thead>
            <tr>
              <th scope="col">Seq</th>
              <th scope="col">Time</th>
              <th scope="col">Recipient</th>
              <th scope="col">Precision</th>
              <th scope="col">Disclosed Payload</th>
              <th scope="col">Chained HMAC-SHA256</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={6} class="ledger-empty">
                  No external disclosures recorded yet (in-cabin navigation stays local).
                </td>
              </tr>
            ) : (
              visible.map((entry) => {
                const isBad = badEntry !== null && entry.seq === badEntry;
                const isDownstreamBroken = badEntry !== null && entry.seq > badEntry;
                return (
                  <tr
                    key={entry.seq}
                    class={
                      isBad
                        ? 'ledger-row-tampered'
                        : isDownstreamBroken
                          ? 'ledger-row-downstream'
                          : ''
                    }
                    data-seq={entry.seq}
                  >
                    <td class="mono-cell">{`#${entry.seq}`}</td>
                    <td class="mono-cell">{formatTimeOfDay(entry.ts_ms)}</td>
                    <td>
                      <span class="client-tag">{entry.client}</span>
                    </td>
                    <td>
                      <span
                        class={`precision-chip chip-${
                          entry.precision.startsWith('exact') ? 'exact' : entry.precision
                        }`}
                      >
                        {entry.precision}
                      </span>
                    </td>
                    <td class="mono-cell">
                      {entry.data}
                      {isBad && <span class="tamper-inline-flag">HMAC MISMATCH (COPY)</span>}
                    </td>
                    <td class="mono-cell mac-cell" title={entry.mac}>
                      {`${entry.mac.slice(0, 10)}…${entry.mac.slice(-8)}`}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
