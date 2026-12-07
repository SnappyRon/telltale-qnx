// T-WEB-5: "QNX referees the AI", made visible.
// Driver: one insight in plain words with its source label and evidence.
// X-ray: facts (counts only) -> AI wording -> QNX referee -> shown or rejected, with provenance.
import { useState } from 'preact/hooks';
import type { RefereeRejection } from '../App';
import {
  driverInsightText,
  factById,
  parseReceiptRange,
  xrayInsightOrder,
} from '../insights';
import type { Fact, Insight } from '../types';
import { Count, Segs, plural, previewBeforeDigits } from '../format';
import { ChainIcon, CheckCircleIcon, LayersIcon } from './Icons';

/** The X-ray headline window of a rejection (XrayView moments); after it the card decays. */
export const REJECTION_WINDOW_MS = 20_000;
/** DQ-3b 3: the least time a rejection holds the headline before a newer state may outrank it. */
export const REJECTION_MIN_HOLD_MS = 5_000;

/** Approved wording (G3a decisions). Never "QNX verifies the AI's claims". */
export const REFEREE_LINE =
  "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.";

function evidenceDriverText(ins: Insight): string {
  if (ins.evidence === 'signed-receipts') return "From signed records in your car's log.";
  if (ins.evidence === 'simulator-counter') return 'From a simulated scanner counter, not a signed record.';
  return "From signed records in your car's log and a simulated scanner counter.";
}

function hm(tsMs: number): string {
  const d = new Date(tsMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function hms(tsMs: number): string {
  const d = new Date(tsMs);
  return `${hm(tsMs)}:${String(d.getSeconds()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- Driver

export function DriverInsightCard({ insight, inline = false }: { insight: Insight; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const range = parseReceiptRange(insight.receipts);
  const isAi = insight.source === 'ai';
  const Tag = inline ? 'div' : 'section';
  return (
    <Tag
      class={inline ? 'll-insight-inline' : 'll-insight-card'}
      data-testid="driver-insight-card"
      data-source={insight.source}
      aria-label={inline ? 'What your car noticed' : undefined}
      aria-labelledby={inline ? undefined : 'driver-insight-h'}
    >
      {!inline && (
        <div class="ll-insight-top">
          <span class="ll-card-eyebrow" id="driver-insight-h">
            What your car noticed
          </span>
          {insight.synthetic && (
            <span class="ll-chip ll-chip--muted" data-testid="insight-synthetic-label">
              synthetic demo week
            </span>
          )}
        </div>
      )}
      <p class="ll-insight-text" data-testid="driver-insight-text">
        {driverInsightText(insight)}
      </p>
      <div class="ll-insight-foot">
        <span class={`ll-insight-source ${isAi ? 'is-ai' : 'is-rules'}`} data-testid="driver-insight-source">
          {isAi ? <LayersIcon size={15} /> : <CheckCircleIcon size={15} />}
          <span>{isAi ? 'Explained by AI · checked by your car' : 'Rule-based summary'}</span>
        </span>
        {inline && insight.synthetic && (
          <span class="ll-insight-syn" data-testid="insight-synthetic-label">
            synthetic demo week
          </span>
        )}
        <button
          type="button"
          class="ll-btn-link"
          aria-expanded={open}
          aria-controls="driver-insight-evidence"
          data-testid="driver-insight-evidence-btn"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide evidence' : 'Show evidence'}
        </button>
      </div>
      {open && (
        <div class="ll-insight-evidence" id="driver-insight-evidence" data-testid="driver-insight-evidence">
          {range ? (
            <div class="ll-insight-ev-row">
              <ChainIcon size={15} />
              <span>
                Signed records #{range.from} to #{range.to} in your car's log
              </span>
            </div>
          ) : null}
          <div class="ll-insight-ev-row">
            <span aria-hidden="true" class="ll-insight-ev-mark">✓</span>
            <span>{evidenceDriverText(insight)}</span>
          </div>
          <div class="ll-insight-ev-row is-muted">
            <span>
              Every number comes from your car. {isAi ? 'The wording was checked by your car before it was shown.' : ''}
              {insight.stale ? ' Numbers have changed since; updating.' : ''}
            </span>
          </div>
        </div>
      )}
    </Tag>
  );
}

// ---------------------------------------------------------------- X-ray

/** Left rail: stage 1 of the flow, the counts tt_detect computes (no coordinates). */
export function XrayFactsPanel({ facts, historySynthetic }: { facts: ReadonlyArray<Fact>; historySynthetic: boolean }) {
  const f1 = factById(facts, 'F1');
  const f2 = factById(facts, 'F2');
  const f3 = factById(facts, 'F3');
  const synthetic = f1?.synthetic === true || (!f1 && historySynthetic);
  return (
    <section class="ll-xpanel ll-xpanel--compact" data-testid="xray-facts-panel">
      <div class="ll-eyebrow">FACTS · /API/FACTS · COUNTS ONLY, NO COORDINATES</div>
      <ul class="ll-fact-list">
        <li class="ll-fact-row" data-testid="fact-F1">
          <span class="ll-fact-id">F1</span>
          <span class="ll-fact-body">
            <span class="ll-fact-main">
              {f1 ? (
                <Segs
                  parts={[
                    <><Count n={f1.count ?? 0} /> {plural(f1.count ?? 0, 'receipt', 'receipts')}</>,
                    `${f1.nights ?? 0} ${plural(f1.nights ?? 0, 'night', 'nights')}`,
                    `#${f1.seq_from}–#${f1.seq_to}`,
                  ]}
                />
              ) : (
                'no overnight cloud receipts'
              )}
            </span>
            <span class="ll-fact-src" data-testid="synthetic-week-label">
              signed ledger{synthetic ? ' · synthetic week (simulated)' : ''}
            </span>
          </span>
        </li>
        {f2 && (
          <li class="ll-fact-row" data-testid="fact-F2">
            <span class="ll-fact-id">F2</span>
            <span class="ll-fact-body">
              <span class="ll-fact-main">
                <Segs
                  parts={[
                    f2.tag,
                    <><Count n={f2.trips ?? 0} /> {plural(f2.trips ?? 0, 'trip', 'trips')}</>,
                    <><Count n={f2.days ?? 0} /> {plural(f2.days ?? 0, 'day', 'days')}</>,
                  ]}
                />
              </span>
            </span>
          </li>
        )}
        {f3 && (
          <li class="ll-fact-row" data-testid="fact-F3">
            <span class="ll-fact-id">F3</span>
            <span class="ll-fact-body">
              <span class="ll-fact-main">
                <Segs parts={[<><Count n={f3.requests ?? 0} /> req</>, f3.status, f3.device]} />
              </span>
            </span>
          </li>
        )}
      </ul>
      {(f2 || f3) && <span class="ll-fact-src">F2, F3: simulator counters, not signed receipts</span>}
    </section>
  );
}

/** Provenance per accepted insight (G3a-07): fact ids, receipt range, chain head, labels. */
function provenanceText(ins: Insight): string {
  const parts = [ins.facts.replace(/,/g, '+'), ins.receipts ? ins.receipts.replace('-', '–') : 'no receipts'];
  if (typeof ins.chain_head === 'number') parts.push(`head ${ins.chain_head}`);
  if (ins.synthetic) parts.push('synthetic');
  if (ins.stale) parts.push('stale');
  return parts.join(' · ');
}

export function XrayRefereeBand({
  facts,
  insights,
  lastRejection,
  rejectedTotal,
  nowMs,
  rejectionActive,
  compact,
}: {
  facts: ReadonlyArray<Fact>;
  insights: ReadonlyArray<Insight>;
  lastRejection: RefereeRejection | null;
  rejectedTotal: number;
  /** DQ W8/W9: a rejection older than its 20 s headline window collapses to one neutral line. */
  nowMs: number;
  /** DQ W9: the rejection holds the X-ray headline; otherwise a newer moment outranks it. */
  rejectionActive: boolean;
  compact: boolean;
}) {
  const ordered = xrayInsightOrder(insights);
  const shown = ordered.slice(0, compact ? 2 : 4);
  // F-2 (visual r1): any row expands to its full referee text. While a rejection card is shown the
  // accepted column has its height to spare, so the newest AI row opens by itself.
  const [openId, setOpenId] = useState<string | null>(null);
  const rejectionFresh =
    lastRejection !== null && rejectionActive && nowMs - lastRejection.localMs < REJECTION_WINDOW_MS;
  const autoOpen = rejectionFresh ? shown.find((i) => i.source === 'ai')?.id ?? null : null;
  // '' = the reader collapsed everything (overrides the auto-open); null = no choice made yet.
  const expandedId = openId ?? autoOpen;
  const aiCount = insights.filter((i) => i.source === 'ai').length;
  return (
    <section
      class={`ll-ai-band ${compact ? 'is-compact' : ''} ${openId && !rejectionFresh ? 'has-open' : ''}`}
      data-testid="xray-ai-referee"
      aria-labelledby="ai-band-h"
    >
      <div class="ll-ai-head">
        <span class="ll-eyebrow" id="ai-band-h">
          AI referee · /dev/detect-verify
        </span>
        <span class="ll-ai-rule" data-testid="referee-wording">
          {REFEREE_LINE}
        </span>
      </div>

      {!compact && (
        <ol class="ll-ai-flow" data-testid="xray-ai-flow" aria-label="Insight pipeline">
          <li class="ll-ai-step">
            <span class="ll-ai-step-title">tt_detect facts</span>
            <span class="ll-ai-step-sub">{facts.length} · counts only</span>
          </li>
          <li class="ll-ai-arrow" aria-hidden="true">→</li>
          <li class="ll-ai-step">
            <span class="ll-ai-step-title">AI wording</span>
            <span class="ll-ai-step-sub">no digits, only {'{F1.count}'}</span>
          </li>
          <li class="ll-ai-arrow" aria-hidden="true">→</li>
          <li class="ll-ai-step is-referee">
            <span class="ll-ai-step-title">QNX referee</span>
            <span class="ll-ai-step-sub">uid 290 · renders numbers</span>
          </li>
          <li class="ll-ai-arrow" aria-hidden="true">→</li>
          <li class="ll-ai-step is-outcome">
            <span class="ll-ai-step-title">
              <span class="is-green">✓ {insights.length} shown</span>{' '}
              <span class="is-red" data-testid="referee-rejected-total">✕ {rejectedTotal} rejected</span>
            </span>
            <span class="ll-ai-step-sub">
              <Segs parts={[`${aiCount} AI`, `${insights.length - aiCount} ${plural(insights.length - aiCount, 'rule', 'rules')}`]} />
            </span>
          </li>
        </ol>
      )}

      <div class="ll-ai-body">
        <div class="ll-ai-accepted" data-testid="xray-accepted-insights" aria-label="Shown insights (GET /api/insights)">
          {shown.length === 0 ? (
            <p class="ll-muted-sm">No insights yet: facts appear once the detector has counts.</p>
          ) : (
            <ul class="ll-ai-list">
              {shown.map((ins) => (
                <li
                  key={ins.id}
                  class={`ll-ai-row ${expandedId === ins.id ? 'is-open' : ''}`}
                  data-testid="xray-insight-row"
                  data-insight-id={ins.id}
                >
                  <span class={`ll-ai-src ${ins.source === 'ai' ? 'is-ai' : ''}`}>
                    {ins.source === 'ai' ? 'AI' : 'RULES'}
                  </span>
                  <span class="ll-ai-prov" data-testid="insight-provenance">
                    {ins.id} · {provenanceText(ins)}
                  </span>
                  <button
                    type="button"
                    class="ll-ai-text"
                    aria-expanded={expandedId === ins.id}
                    title={expandedId === ins.id ? 'Collapse' : ins.text}
                    onClick={() => setOpenId(expandedId === ins.id ? '' : ins.id)}
                  >
                    {/* DQ W4: collapsed rows stop before the first number, so no number is ever cut. */}
                    {expandedId === ins.id ? ins.text : previewBeforeDigits(ins.text)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div class="ll-ai-rejected" data-testid="xray-rejected-insight" role="status" aria-live="polite">
          {lastRejection && !rejectionFresh ? (
            <p class="ll-muted-sm ll-ai-earlier" data-testid="rejected-earlier">
              <span class="ll-ai-col-title">Rejected · never shown</span>
              Earlier: {lastRejection.count} AI {lastRejection.count === 1 ? 'answer' : 'answers'} rejected at{' '}
              {hms(lastRejection.tsMs)}.
            </p>
          ) : lastRejection ? (
            <div key={lastRejection.tsMs} class="ll-ai-reject-card">
              <span class="ll-ai-col-title is-red">Rejected · never shown</span>
              {lastRejection.text ? (
                <s class="ll-ai-struck" data-testid="rejected-text">
                  {lastRejection.text}
                </s>
              ) : (
                <span class="ll-ai-struck-ph" data-testid="rejected-text">
                  {lastRejection.count} AI {lastRejection.count === 1 ? 'answer' : 'answers'} from another writer
                </span>
              )}
              {lastRejection.reasons.length > 0 ? (
                <ul class="ll-ai-reasons">
                  {lastRejection.reasons.map((r) => (
                    <li key={r} data-testid="rejected-reason">
                      ✕ {r}
                    </li>
                  ))}
                </ul>
              ) : (
                <p class="ll-muted-sm">The referee logs its reasons on QNX (detect.log).</p>
              )}
              <span class="ll-ai-reject-meta">
                verdict {hms(lastRejection.tsMs)}
                {lastRejection.text ? ' · POST /api/insights → 422' : ' · refusal event'}
              </span>
            </div>
          ) : (
            <p class="ll-muted-sm ll-ai-empty">
              <span class="ll-ai-col-title">Rejected · never shown</span>
              No rejected answers yet. Use “Try a bad AI answer” below.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
