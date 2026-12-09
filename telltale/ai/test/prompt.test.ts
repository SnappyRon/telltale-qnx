/** Unit tests for prompt validation */

import { test } from 'node:test';
import assert from 'node:assert';
import { ACCEPTED_TEMPLATE, buildPrompt, normalizeTemplate, validateTemplate } from '../src/prompt.js';

test('valid template with typed placeholders (no units after) passes', () => {
  const result = validateTemplate(ACCEPTED_TEMPLATE);
  assert.strictEqual(result.valid, true);
});

test('template with raw digits fails', () => {
  const template = 'The cloud read your location 47 times.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('raw digits'));
});

test('template with number words fails (referee bypass)', () => {
  const template = 'The cloud read your location one hundred times.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('number words'));
});

test('template with "two" fails', () => {
  const template = 'It happened two times.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('number words'));
});

test('template with "fifty" fails', () => {
  const template = 'The count was fifty.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('number words'));
});

test('template with deny-list prefix "stalked" fails', () => {
  const template = 'You are being stalked {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with deny-list prefix "proves" fails', () => {
  const template = 'This proves {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with deny-list word "guarantee" fails', () => {
  const template = 'We guarantee {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with deny-list word "always" fails', () => {
  const template = 'This always happens {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with deny-list word "never" fails', () => {
  const template = 'This never happens {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with coordinate-like pattern fails', () => {
  const template = 'Your car was at -33.8688,151.2093 on {F1.nights} nights.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.equal(result.reason, 'Template contains coordinates');
});

test('template with no fact reference fails', () => {
  const template = 'Something happened.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('cites no fact'));
});

test('the prompt and local validator enforce an inclusive 400-character template cap', () => {
  assert.match(buildPrompt([]), /Use at most 400 characters in the template/);
  const atLimit = ACCEPTED_TEMPLATE.replace(' ', ' '.repeat(401 - ACCEPTED_TEMPLATE.length));
  assert.equal(atLimit.length, 400);
  assert.equal(validateTemplate(atLimit).valid, true);
  assert.deepEqual(validateTemplate(atLimit.replace(' ', '  ')), {
    valid: false, reason: 'Template exceeds 400 characters',
  });
});

test('the prompt and local validator require an opening capital and a final period', () => {
  assert.match(buildPrompt([]), /Start with a capital letter and end with a period/);
  for (const text of [
    't' + ACCEPTED_TEMPLATE.slice(1),
    ACCEPTED_TEMPLATE.slice(0, -1),
    ACCEPTED_TEMPLATE.slice(0, -1) + '!',
  ]) {
    assert.deepEqual(validateTemplate(text), {
      valid: false, reason: 'Template must start with a capital letter and end with a period',
    });
  }
});

test('valid template with F2 and F3 placeholders passes', () => {
  const template = 'An unknown tag was seen on {F2.trips} across {F2.days}. An unknown device made {F3.requests}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});

test('template with fact-based receipt citation [#{F1.seq_from}] passes', () => {
  const result = validateTemplate(ACCEPTED_TEMPLATE);
  assert.strictEqual(result.valid, true);
});

test('template with number word in middle of word passes (e.g., "someone")', () => {
  // "someone" contains "one" but should not trigger word boundary
  const template = 'Someone saw it {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});

test('template with "tracking" (deny-list exact) fails', () => {
  const template = 'This is tracking {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with "surveillance" (deny-list exact) fails', () => {
  const template = 'This is surveillance {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with "criminal" (deny-list prefix) fails', () => {
  const template = 'This is criminal activity {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});

test('template with "all trackers" (deny-list exact phrase) fails', () => {
  const template = 'All trackers are bad {F1.count}.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('deny-list'));
});
test('normalization replaces common punctuation and spaces, then rejects remaining Unicode', () => {
  const text = normalizeTemplate("  The car’s location\u00a0{F1.count}.  ");
  assert.equal(text, "The car's location {F1.count}.");
  assert.equal(validateTemplate(text).valid, true);
  assert.equal(validateTemplate(normalizeTemplate('the car ★ {F1.count}')).valid, false);
});

test('normalization collapses ordinary and mixed whitespace before the template cap', () => {
  const padded = '   ' + ACCEPTED_TEMPLATE
    .replace('recorded ', 'recorded' + ' '.repeat(400))
    .replace('for the cloud', 'for  \t\u00a0  the cloud') + '   ';
  assert.ok(padded.length > 400);
  const normalized = normalizeTemplate(padded);
  assert.equal(normalized, ACCEPTED_TEMPLATE);
  assert.equal(validateTemplate(normalized).valid, true);
});
