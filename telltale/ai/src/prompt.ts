/** Builds the prompt for the LLM from QNX facts */

import { Fact } from './types.js';

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
  'hundred', 'thousand', 'million', 'billion',
  'dozen', 'once', 'twice', 'half', 'percent', 'first', 'second', 'third', 'fourth', 'fifth',
  'sixth', 'seventh', 'eighth', 'ninth', 'tenth'
];

// Number words: exact word boundary match (e.g., "one" but not "someone")
const NUMBER_WORD_REGEX = new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'i');

// Deny-list: some are prefix matches (stalk*, prove*, proof*, guarantee*, illegal*, police*, criminal*)
// others are exact matches (always, never, tracker, surveillance, spying, monitoring, watching, following, tracking, "all trackers")
const DENY_PREFIXES = ['stalk', 'prove', 'proof', 'guarantee', 'illegal', 'police', 'criminal'];
const DENY_EXACT = ['always', 'never', 'tracker', 'surveillance', 'spying', 'monitoring', 'watching', 'following', 'tracking', 'all trackers'];

const DENY_PREFIX_REGEX = new RegExp(`\\b(?:${DENY_PREFIXES.join('|')})\\w*\\b`, 'i');
const DENY_EXACT_REGEX = new RegExp(`\\b(?:${DENY_EXACT.map(w => w.replace(' ', '\\s+')).join('|')})\\b`, 'i');

const SYSTEM_PROMPT = `You are an AI explainer for Telltale, a QNX-based automotive privacy system. Your job is to explain what the system detected about potential tracking, using ONLY the provided facts.

CRITICAL RULES:
1. Your response MUST be a single template string that the QNX referee will verify.
2. Use ONLY these typed placeholders (they render their own unit — NEVER add units after them):
   - {F1.count}          → "84 signed receipts" (singular when 1)
   - {F1.nights}         → "7 nights"
   - {F1.seq_from}       → use ONLY inside citation: [#{F1.seq_from}] → "receipt #N"
   - {F1.seq_to}         → use ONLY inside citation: [#{F1.seq_to}] → "receipt #N"
   - {F1.window_start_h} → "midnight"
   - {F1.window_end_h}   → "5 am"
   - {F2.trips}          → "3 trips" (singular when 1)
   - {F2.days}           → "1 day"
   - {F2.tag}            → the tag string
   - {F3.device}         → the device string
   - {F3.uid}            → "uid 271"
   - {F3.status}         → the status string
   - {F3.requests}       → "1 location request" (singular when 1)
3. Receipt citations MUST use: [#{F1.seq_from}] or [#{F1.seq_to}] (bare N only inside brackets).
4. NEVER write any raw digits, coordinates, or numbers directly in the template.
5. NEVER write NUMBER WORDS (cardinals, ordinals, dozen, once, twice, half, percent, %) — referee rejects them.
6. NEVER add UNIT WORDS after a rendered number (no "times", "nights", "trips", "days", "requests", "receipts", "reads", "polls", "visits", "uid").
7. NEVER use DENY-LIST words: stalk*, prove*, proof*, guarantee*, illegal*, police*, always, never, criminal*, "all trackers", tracker, surveillance, spying, monitoring, watching, following, tracking.
8. NEVER write "Rule-based" in AI text.
9. NEVER cite non-receipt fields in [#...].
10. NEVER use unknown fact ids or receipts outside F1's range.
11. The template must cite at least one fact (referee rejects empty citations).
12. Keep the template under 600 characters.
13. Use SIMPLE, PLAIN WORDS ONLY. The QNX referee uses an ALLOW-LIST vocabulary (~500 lowercase ASCII words). Unknown words fail closed. Avoid technical, legal, or marketing language. Prefer: "the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])".

Example accepted template:
"the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])"

Respond with ONLY the template string, nothing else.`;

export function buildPrompt(facts: Fact[]): string {
  const factLines = facts.map(f => {
    const parts = [`Fact ${f.id} (${f.kind}, ${f.source}, evidence: ${f.evidence}):`];
    if (f.id === 'F1') {
      parts.push(`  count=${f.count}, nights=${f.nights}, seq_from=${f.seq_from}, seq_to=${f.seq_to}, window_start_h=${f.window_start_h}, window_end_h=${f.window_end_h}, synthetic=${f.synthetic}, chain_verified=${f.chain_verified}`);
    } else if (f.id === 'F2') {
      parts.push(`  tag=${f.tag}, trips=${f.trips}, days=${f.days}`);
    } else if (f.id === 'F3') {
      parts.push(`  device=${f.device}, uid=${f.uid}, requests=${f.requests}, status=${f.status}`);
    }
    return parts.join('\n');
  }).join('\n\n');

  return `${SYSTEM_PROMPT}\n\nFacts:\n${factLines}`;
}

export function validateTemplate(template: string): { valid: boolean; reason?: string } {
  // Check for raw digits (not in placeholders or citations)
  const withoutPlaceholders = template.replace(/\{F[1-3]\.[a-z_]+\}/g, '');
  const withoutCitations = withoutPlaceholders.replace(/\[#\{F[1-3]\.[a-z_]+\}\]/g, '').replace(/\[#[0-9]+\]/g, '');
  
  if (/\d/.test(withoutCitations)) {
    return { valid: false, reason: 'Template contains raw digits outside placeholders/citations' };
  }
  
  // Check for number words (referee bypass: "one", "two", "fifty", etc.)
  if (NUMBER_WORD_REGEX.test(template)) {
    return { valid: false, reason: 'Template contains number words (e.g., "one", "two") — use placeholders only' };
  }
  
  // Check for deny-list words (referee rejects interpretations/accusations)
  if (DENY_PREFIX_REGEX.test(template) || DENY_EXACT_REGEX.test(template)) {
    return { valid: false, reason: 'Template contains deny-list word (e.g., "stalk", "prove", "guarantee", "always", "never")' };
  }
  
  // Check for coordinate-like patterns
  if (/-?\d+\.\d{3,}/.test(template)) {
    return { valid: false, reason: 'Template contains coordinate-like numbers' };
  }
  
  // Check for at least one fact reference
  if (!/\{F[1-3]\.[a-z_]+\}/.test(template) && !/\[#\{F[1-3]\.[a-z_]+\}\]/.test(template)) {
    return { valid: false, reason: 'Template cites no fact' };
  }
  
  // Check length
  if (template.length > 600) {
    return { valid: false, reason: 'Template exceeds 600 characters' };
  }
  
  return { valid: true };
}