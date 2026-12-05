/** Builds the prompt for the LLM from QNX facts */

import { Fact } from './types.js';

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
  'hundred', 'thousand', 'million', 'billion'
];

const NUMBER_WORD_REGEX = new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'i');

const SYSTEM_PROMPT = `You are an AI explainer for Telltale, a QNX-based automotive privacy system. Your job is to explain what the system detected about potential tracking, using ONLY the provided facts.

CRITICAL RULES:
1. Your response MUST be a single template string that the QNX referee will verify.
2. Numbers MUST ONLY appear through fact placeholders: {F1.count}, {F1.nights}, {F1.seq_from}, {F1.seq_to}, {F2.trips}, {F2.days}, {F3.requests}, {F3.uid}, {F1.window_end_h}.
3. Receipt citations MUST use the format: [#123] or [#{F1.seq_from}], [#{F1.seq_to}].
4. NEVER write any raw digits, coordinates, or numbers directly in the template.
5. NEVER write NUMBER WORDS (e.g., "one", "two", "three", "ten", "fifty", "hundred") — the referee rejects them.
6. NEVER include latitude/longitude or coordinate-like strings (e.g., -33.8688, 151.2093).
7. The template must cite at least one fact (the referee rejects empty citations).
8. Keep the template under 600 characters.
9. NEVER use a fact ID where a count goes (e.g., {F1.id} is invalid; use {F1.count}).

Available fact placeholders:
- F1 (overnight cloud polling): {F1.count}, {F1.nights}, {F1.seq_from}, {F1.seq_to}, {F1.window_end_h}
- F2 (BLE following): {F2.tag}, {F2.trips}, {F2.days}
- F3 (OBD location requests): {F3.device}, {F3.uid}, {F3.requests}, {F3.status}

Example valid template:
"While you slept, the cloud read your car's location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}])."

Respond with ONLY the template string, nothing else.`;

export function buildPrompt(facts: Fact[]): string {
  const factLines = facts.map(f => {
    const parts = [`Fact ${f.id} (${f.kind}, ${f.source}, evidence: ${f.evidence}):`];
    if (f.id === 'F1') {
      parts.push(`  count=${f.count}, nights=${f.nights}, seq_from=${f.seq_from}, seq_to=${f.seq_to}, window_end_h=${f.window_end_h}, synthetic=${f.synthetic}, chain_verified=${f.chain_verified}`);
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