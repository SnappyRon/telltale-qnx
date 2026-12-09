import { parseFacts } from './facts.js';
import { ExplainerError, requestJson } from './http.js';
import { isRecord, type Fact } from './types.js';

export type Verdict = { accepted: true } | { accepted: false; feedback: FeedbackCode[] };

function parseOrigin(value: string): string {
  let url: URL;
  try {
    // Reject paths before URL normalization can collapse a disguised path back to root.
    if (!/^https?:\/\/[^/?#\\\s]+\/?$/i.test(value) || value.includes('@')) throw new Error();
    url = new URL(value);
  } catch {
    throw new ExplainerError('invalid-config');
  }
  return url.origin;
}


export const REFEREE_FEEDBACK = {
  ledger: 'The signed ledger did not verify.',
  source: 'Only QNX sets the rules label. Submit a text template only.',
  syntax: 'Use the exact placeholder syntax and keep the template short.',
  'value-boundary': 'Separate each placeholder or receipt citation from adjacent words and signs.',
  'fact-reference': 'Cite only the listed fact fields and include a fact reference.',
  duplicate: 'Use each placeholder or receipt citation at most once.',
  'value-slot': 'Place each value in the position shown by the grammar.',
  citation: 'Use a listed receipt placeholder inside a citation.',
  'literal-receipt': 'Cite receipt placeholders instead of literal receipt numbers.',
  'receipt-role': 'Use (from receipt [#{F1.seq_from}]) or a range from seq_from to seq_to.',
  'receipt-range': 'Use receipt range endpoints in ascending order, from seq_from to seq_to.',
  number: 'Use typed placeholders for numbers.',
  ascii: 'Use printable ASCII characters only.',
  punctuation: 'Use only the punctuation shown in the grammar.',
  unit: 'Leave off units after rendered values.',
  vocabulary: 'Use simple words from the example and permitted casing.',
  hedge: 'Omit negation and hedging.',
  'f1-count': 'State only one F1 count in the insight.',
  rate: 'Use the listed nights and hour placeholders without rate expressions.',
  window: 'Order the hour window from window_start_h to window_end_h and include the nights clause with a count.',
  'fact-scope': 'Place F2 and F3 values in separate clauses from the cloud statement.',
  grammar: 'Follow the listed clause patterns. For F1, use Telltale recorded the count for the cloud with the prescribed placeholder syntax.',
  'grammar-budget': 'Use a shorter template with fewer tokens.',
  'grammar-parse': 'Use complete placeholders and citations in the exact clause pattern.',
  'quote-mark': 'Leave quote marks out of the template prose.',
  tense: 'Use past-tense actions from the listed patterns.',
  'punctuation-run': 'Use three or fewer punctuation marks in a row.',
  'empty-clause': 'Remove empty and punctuation-only clauses.',
  'subset-count': 'Use a live or synthetic count alone, without nights, hours or receipts.',
  prose: 'Use value clauses only.',
  unclassified: 'QNX did not provide a recognized rejection reason.',
} as const;

type FeedbackCode = keyof typeof REFEREE_FEEDBACK;

// R4 detect.c may include arbitrary submitted text in these diagnostics. Only
// send back fixed codes and guidance. No captured text crosses this boundary.
const reasonPatterns: ReadonlyArray<readonly [RegExp, FeedbackCode]> = [
  [/^signed ledger fails verification at entry \d+$/, 'ledger'],
  [/^(?:only QNX writes 'Rule-based' text|source=rules is produced only by QNX; writers may submit source=ai|missing source=ai line)$/, 'source'],
  [/^(?:malformed placeholder|insight too long)$/, 'syntax'],
  [/^(?:value \{.{1,20}\}|receipt citation) must stand alone \(.+\)$/, 'value-boundary'],
  [/^(?:unknown fact id .{1,40}|insight cites no fact)$/, 'fact-reference'],
  [/^\{.{1,30}\} is used twice \(one value, one mention\)$/, 'duplicate'],
  [/^word '.{1,30}' may not come right (?:before|after) a rendered value$/, 'value-slot'],
  [/^(?:malformed receipt citation|.{1,40} is not a receipt field|receipt #\d+ is not in a fact's range of the verified chain)$/, 'citation'],
  [/^literal receipt numbers are not allowed; cite \[#\{F1\.seq_from\}\] or \[#\{F1\.seq_to\}\]$/, 'literal-receipt'],
  [/^clause \d+: receipt citation in the wrong role; start at \[#\{F1\.seq_from\}\] \(R4A-05\)$/, 'receipt-role'],
  [/^receipt range must run from the lower to the higher receipt \(G5\)$/, 'receipt-range'],
  [/^number(?: word)? '.{1,23}' is not from a fact \(use a placeholder\)$/, 'number'],
  [/^non-ASCII or control byte 0x[0-9a-f]{2} is not allowed \(ASCII only\)$/, 'ascii'],
  [/^(?:symbol '.' is not allowed \(punctuation allow-list\)|'-' is allowed only between two letters \(no minus sign\))$/, 'punctuation'],
  [/^unit '.{1,30}' after a rendered value \(placeholders include their unit\)$/, 'unit'],
  [/^(?:word '.{1,30}' is not in the allowed vocabulary|single letter '.{1,30}' is not allowed|uppercase token '.{1,30}' is not allowed \(e\.g\. Roman numerals\)|(?:capitalised word|mixed-case token) '.{1,30}' is not allowed here)$/, 'vocabulary'],
  [/^negation or hedging word '.{1,30}' is not allowed \(G1\)$/, 'hedge'],
  [/^only one of \{F1\.count\}\/\{F1\.count_live\}\/\{F1\.count_synthetic\} per insight \(G2\)$/, 'f1-count'],
  [/^time word '.{1,30}' in (?:a sentence|an insight) with a rendered value \(no rates(?:, G3)?\)$/, 'rate'],
  [/^hour window must run \{F1\.window_start_h\} to \{F1\.window_end_h\} \(G5\)$/, 'window'],
  [/^an F2\/F3 value may not share a sentence with 'cloud' \(G4\)$/, 'fact-scope'],
  [/^insight too long for the grammar \(more than \d+ tokens, R4A-01\)$/, 'grammar-budget'],
  [/^insight could not be parsed to the end by the grammar \(R4A-01\)$/, 'grammar-parse'],
  [/^quote mark outside a word is not allowed \(scare quotes, R4A-02\)$/, 'quote-mark'],
  [/^present-tense '.{1,20}' is not allowed; verified insights are past tense \(R4A-03\)$/, 'tense'],
  [/^more than 3 punctuation marks in a row \(R4A-06\)$/, 'punctuation-run'],
  [/^clause \d+ is empty or punctuation only \(R4A-06\)$/, 'empty-clause'],
  [/^clause \d+: a live or synthetic count stands alone, no nights\/hours\/receipts \(R4A-04\)$/, 'subset-count'],
  [/^clause \d+: an hour window needs on \{F1\.nights\} \(R3F-03\)$/, 'window'],
  [/^clause \d+ does not match an allowed value pattern \(subject verb value window citation\)$/, 'grammar'],
  [/^clause \d+ has no value: free prose is not allowed in an insight \(G6\)$/, 'prose'],
];

export function refereeFeedback(reasons: unknown): FeedbackCode[] {
  if (!Array.isArray(reasons) || reasons.length < 1 || reasons.length > 6 ||
      reasons.some(reason => typeof reason !== 'string' || !/^[\x20-\x7e]{1,95}$/.test(reason))) {
    throw new ExplainerError('invalid-response');
  }
  return [...new Set(reasons.map(reason =>
    reasonPatterns.find(([pattern]) => pattern.test(reason))?.[1] ?? 'unclassified'))];
}

export function repairGuidance(codes: readonly FeedbackCode[]): string[] {
  if (codes.includes('ledger')) return [];
  return codes.filter(code => code !== 'unclassified').map(code => REFEREE_FEEDBACK[code]);
}

// D7 insight-response.schema.json requires the verdict and the insight fields.
function isNonnegativeInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isAcceptedInsight(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { id, source, facts, text, ts_ms, synthetic, evidence, chain_head, receipts, stale } = value;
  return typeof id === 'string' && (source === 'ai' || source === 'rules') &&
    typeof facts === 'string' && typeof text === 'string' && isNonnegativeInteger(ts_ms) &&
    typeof synthetic === 'boolean' &&
    (evidence === 'signed-receipts' || evidence === 'simulator-counter' || evidence === 'mixed') &&
    (chain_head === undefined || isNonnegativeInteger(chain_head)) &&
    (receipts === undefined || typeof receipts === 'string') &&
    (stale === undefined || typeof stale === 'boolean');
}

export class QnxApiClient {
  private readonly factsOrigin: string;
  private readonly insightsOrigin: string;

  constructor(
    factsUrl: string,
    insightsUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
    credential?: string,
  ) {
    if (credential && (factsUrl.includes(credential) || insightsUrl.includes(credential))) {
      throw new ExplainerError('invalid-config');
    }
    this.factsOrigin = parseOrigin(factsUrl);
    this.insightsOrigin = parseOrigin(insightsUrl);
  }

  async fetchFacts(): Promise<Fact[]> {
    const response = await requestJson(this.fetchImpl, this.factsOrigin + '/api/facts', { method: 'GET' });
    return parseFacts(response.body);
  }

  async postInsight(text: string): Promise<Verdict> {
    const { status, body } = await requestJson(this.fetchImpl, this.insightsOrigin + '/api/insights', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': this.insightsOrigin,
        'X-Telltale-Driver': '1',
      },
      body: JSON.stringify({ text }),
    }, [200, 422]);
    if (isRecord(body)) {
      if (status === 200 && body.accepted === true && isAcceptedInsight(body.insight)) return { accepted: true };
      if (status === 422 && body.accepted === false) {
        return { accepted: false, feedback: refereeFeedback(body.reasons) };
      }
    }
    throw new ExplainerError('invalid-response');
  }
}
