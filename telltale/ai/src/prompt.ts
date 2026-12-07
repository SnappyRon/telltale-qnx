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


export const ACCEPTED_TEMPLATE = "the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])";

const SYSTEM_PROMPT = [
  'Explain only the listed Telltale facts. Return exactly one JSON object with a text string.',
  'Use only the listed placeholders. They render their own units. Never add a unit after a placeholder.',
  'Receipt citations use [#{F1.seq_from}] or [#{F1.seq_to}] if listed. Cite at least one fact.',
  'Do not use literal digits, number words, coordinates, accusations, or labels such as Rule-based, real, or synthetic.',
  'Use simple plain ASCII words and punctuation, respecting QNX vocabulary. Keep text under 600 characters.',
  'Accepted example (use its placeholders only if listed): ' + JSON.stringify({ text: ACCEPTED_TEMPLATE }),
].join('\n');

export function buildPrompt(facts: readonly Fact[]): string {
  const lines = facts.map(fact => {
    switch (fact.id) {
      case 'F1':
        return 'F1 cloud location reads, signed receipts: {F1.count}=' + fact.count +
          ', {F1.nights}=' + fact.nights + '. Citation slots: [#{F1.seq_from}] and [#{F1.seq_to}].';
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
    .replace(/[\t\r\n\u00a0\u2000-\u200a\u202f]+/g, ' ')
    .replace(/^ +| +$/g, '');
}

export function validateTemplate(template: string): { valid: true } | { valid: false; reason: string } {
  if (/[^\x20-\x7e]/.test(template)) return { valid: false, reason: 'Template must be printable ASCII' };
  if (template.length > 600) return { valid: false, reason: 'Template exceeds 600 characters' };
  if (/-?\d+\.\d{3,}/.test(template)) return { valid: false, reason: 'Template contains coordinates' };

  const withoutFields = template
    .replace(/\[#\{F1\.seq_(?:from|to)\}\]/g, '')
    .replace(/\{(?:F1\.(?:count|nights)|F2\.(?:trips|days)|F3\.requests)\}/g, '');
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
