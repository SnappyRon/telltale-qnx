/** Unit tests for mock responses */

import { test } from 'node:test';
import assert from 'node:assert';
import { getMockResponse, getAllMockResponses, MockVariant } from '../src/mock.js';
import { Fact } from '../src/types.js';

const sampleFacts: Fact[] = [
  {
    id: 'F1',
    kind: 'overnight_polling',
    source: 'ledger',
    evidence: 'signed-receipts',
    count: 504,
    nights: 7,
    seq_from: 2624,
    seq_to: 4971,
    window_start_h: 0,
    window_end_h: 5,
    synthetic: true,
    chain_verified: true,
  },
  {
    id: 'F2',
    kind: 'ble_following',
    source: 'ble',
    evidence: 'simulator-counter',
    tag: 'unknown-1',
    trips: 3,
    days: 1,
  },
  {
    id: 'F3',
    kind: 'obd_location_requests',
    source: 'obd',
    evidence: 'simulator-counter',
    device: 'unknown-dongle',
    uid: 271,
    requests: 1,
    status: 'blocked',
  },
];

test('valid mock response uses only typed placeholders, no units after', () => {
  const template = getMockResponse('valid', sampleFacts);
  assert.ok(template.includes('{F1.count}'));
  assert.ok(template.includes('{F1.nights}'));
  assert.ok(template.includes('[#{F1.seq_from}]'));
  // No "times", "nights", "receipts" after placeholders
  assert.ok(!/times|nights|receipts|trips|days|requests|uid|reads|polls|visits/.test(
    template.replace(/\{F[1-3]\.[a-z_]+\}/g, '').replace(/\[#\{F[1-3]\.[a-z_]+\}\]/g, '')
  ));
});

test('number_word mock response contains number word', () => {
  const template = getMockResponse('number_word', sampleFacts);
  assert.ok(/one hundred/.test(template));
});

test('wrong_slot mock response swaps count and nights placeholders', () => {
  const template = getMockResponse('wrong_slot', sampleFacts);
  assert.ok(template.includes('{F1.nights}')); // nights where count goes
  assert.ok(template.includes('{F1.count}'));  // count where nights goes
});

test('coordinates mock response contains coordinate-like numbers', () => {
  const template = getMockResponse('coordinates', sampleFacts);
  assert.ok(/-33\.8688/.test(template));
  assert.ok(/151\.2093/.test(template));
});

test('getAllMockResponses returns all four variants', () => {
  const responses = getAllMockResponses(sampleFacts);
  const variants: MockVariant[] = ['valid', 'number_word', 'wrong_slot', 'coordinates'];
  for (const variant of variants) {
    assert.ok(variant in responses);
    assert.strictEqual(typeof responses[variant], 'string');
    assert.ok(responses[variant].length > 0);
  }
});