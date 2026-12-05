/** Unit tests for prompt validation */

import { test } from 'node:test';
import assert from 'node:assert';
import { validateTemplate } from '../src/prompt.js';

test('valid template with placeholders and citations passes', () => {
  const template = 'While you slept, the cloud read your car\'s location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}]).';
  const result = validateTemplate(template);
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

test('template with coordinate-like pattern fails', () => {
  const template = 'Your car was at -33.8688,151.2093 on {F1.nights} nights.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  // Coordinates are caught as raw digits first
  assert.ok(result.reason?.includes('raw digits') || result.reason?.includes('coordinate'));
});

test('template with no fact reference fails', () => {
  const template = 'Someone may be tracking you.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('cites no fact'));
});

test('template exceeding 600 chars fails', () => {
  // Template with valid placeholders but too long
  const template = 'While you slept, the cloud read your car\'s location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}]).'.repeat(10);
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, false);
  assert.ok(result.reason?.includes('600') || result.reason?.includes('character'));
});

test('valid template with F2 and F3 placeholders passes', () => {
  const template = 'Unknown tag {F2.tag} seen {F2.trips} times over {F2.days} days. Device {F3.device} (uid {F3.uid}) made {F3.requests} requests.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});

test('template with receipt citation [#123] passes', () => {
  const template = 'Proof: receipt [#123] shows {F1.count} reads.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});

test('template with fact-based receipt citation [#{F1.seq_from}] passes', () => {
  const template = 'First receipt [#{F1.seq_from}] confirms {F1.count} reads.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});

test('template with number word in middle of word passes (e.g., "someone")', () => {
  // "someone" contains "one" but should not trigger
  const template = 'Someone may be tracking you {F1.count} times.';
  const result = validateTemplate(template);
  assert.strictEqual(result.valid, true);
});