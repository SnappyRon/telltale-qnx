/** Builds the prompt for the LLM from QNX facts */

import type { Fact } from './types.js';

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


// Leave room for the referee to expand placeholders into rendered values.
const MAX_TEMPLATE_LENGTH = 400;

// R4 control template from telltale/qnx/test/run_ai.sh.
export const ACCEPTED_TEMPLATE = "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}]).";

const SYSTEM_PROMPT = [
  'Explain only the listed Telltale facts. Return one JSON object with exactly one key, text, whose value is the template string.',
  'Use only the listed placeholders. Each renders its own unit. Use a separate value clause per fact, with no free prose.',
  'F1 grammar: Telltale recorded {F1.count} for the cloud on {F1.nights}. Use Telltale as the subject and recorded as the only action. Use only one F1 count per insight.',
  'If a subset count is listed, it may replace the total only as a standalone clause: Telltale recorded {F1.count_live} for the cloud. Or: Telltale recorded {F1.count_synthetic} for the cloud. A subset cannot take nights, hours or citations.',
  'An F1 total count may include an hour window after the nights clause as between {F1.window_start_h} and {F1.window_end_h}. State the nights whenever a count has an hour window.',
  'The total count may end with one of these citations: (from receipt [#{F1.seq_from}]) or (receipts [#{F1.seq_from}] to [#{F1.seq_to}]). Use seq_from for a single citation and both placeholders in order for a range. Keep the word from in the single citation.',
  'F2 grammar: An unknown tag was seen on {F2.trips} across {F2.days}. Use was seen on or was detected on. F3 grammar: An unknown device made {F3.requests}.',
  'Use at most ' + MAX_TEMPLATE_LENGTH + ' characters in the template. Start with a capital letter and end with a period.',
  'Use simple ASCII words and punctuation. Use past tense. Omit literal digits, number words, coordinates, hedging, negation, labels, and rates. Avoid quote marks, empty clauses and punctuation runs.',
  'Accepted example for F1 (use only if F1 is listed): ' + JSON.stringify({ text: ACCEPTED_TEMPLATE }),
].join('\n');

export function buildPrompt(facts: readonly Fact[]): string {
  const lines = facts.map(fact => {
    switch (fact.id) {
      case 'F1': {
        const subsets = [
          fact.count_live === undefined ? '' : ' {F1.count_live}=' + fact.count_live + '.',
          fact.count_synthetic === undefined ? '' : ' {F1.count_synthetic}=' + fact.count_synthetic + '.',
        ].join('');
        return 'F1 receipts recorded for the cloud: {F1.count}=' + fact.count +
          ', {F1.nights}=' + fact.nights + '. Hour slots: {F1.window_start_h} and {F1.window_end_h}. ' +
          'Citation slots: [#{F1.seq_from}] and [#{F1.seq_to}].' + subsets;
      }
      case 'F2':
        return 'F2 repeated tag sightings, simulator counts: {F2.trips}=' + fact.trips + ', {F2.days}=' + fact.days + '.';
      case 'F3':
        return 'F3 diagnostic location requests, simulator counts: {F3.requests}=' + fact.requests + '.';
    }
  });
  return SYSTEM_PROMPT + '\n\nAvailable facts and placeholders:\n' + lines.join('\n');
}

export function normalizeTemplate(template: string): string {
  return template
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[ \t\r\n\u00a0\u2000-\u200a\u202f]+/g, ' ')
    .replace(/^ +| +$/g, '');
}

export function validateTemplate(template: string): { valid: true } | { valid: false; reason: string } {
  if (/[^\x20-\x7e]/.test(template)) return { valid: false, reason: 'Template must be printable ASCII' };
  if (template.length > MAX_TEMPLATE_LENGTH) {
    return { valid: false, reason: 'Template exceeds ' + MAX_TEMPLATE_LENGTH + ' characters' };
  }
  if (!/^[A-Z]/.test(template) || !template.endsWith('.')) {
    return { valid: false, reason: 'Template must start with a capital letter and end with a period' };
  }
  if (/-?\d+\.\d{3,}/.test(template)) return { valid: false, reason: 'Template contains coordinates' };

  const withoutFields = template
    .replace(/\[#\{F1\.seq_(?:from|to)\}\]/g, '')
    .replace(/\{(?:F1\.(?:count|count_live|count_synthetic|nights|window_start_h|window_end_h)|F2\.(?:trips|days)|F3\.requests)\}/g, '');
  if (/[{}[\]]/.test(withoutFields)) {
    return { valid: false, reason: 'Template uses an unknown fact field or malformed citation' };
  }
  if (/\d/.test(withoutFields)) return { valid: false, reason: 'Template contains raw digits' };
  if (NUMBER_WORD_REGEX.test(withoutFields)) return { valid: false, reason: 'Template contains number words' };
  if (DENY_PREFIX_REGEX.test(withoutFields) || DENY_EXACT_REGEX.test(withoutFields)) {
    return { valid: false, reason: 'Template contains a deny-list word' };
  }
  if (template === withoutFields) return { valid: false, reason: 'Template cites no fact' };
  return { valid: true };
}
