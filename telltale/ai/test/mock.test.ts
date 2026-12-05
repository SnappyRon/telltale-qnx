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
    synthetic: true,
    chain_verified: true,
    window_end_h: 5,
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

test('valid mock response uses only placeholders and citations', () => {
  const template = getMockResponse('valid', sampleFacts);
  assert.ok(template.includes('{F1.count}'));
  assert.ok(template.includes('{F1.nights}'));
  assert.ok(template.includes('[#{F1.seq_from}]'));
  assert.ok(!/\d/.test(template.replace(/\{F[1-3]\.[a-z_]+\}/g, '').replace(/\[#\{F[1-3]\.[a-z_]+\}\]/g, '').replace(/\[#[0-9]+\]/g, '')));
});

test('wrong_number mock response contains raw digit', () => {
  const template = getMockResponse('wrong_number', sampleFacts);
  assert.ok(template.includes('47'));
});

test('unknown_fact_id mock response uses unknown fact id', () => {
  const template = getMockResponse('unknown_fact_id', sampleFacts);
  assert.ok(template.includes('{F9.count}'));
});

test('coordinates mock response contains coordinate-like numbers', () => {
  const template = getMockResponse('coordinates', sampleFacts);
  assert.ok(/-33\.8688/.test(template));
  assert.ok(/151\.2093/.test(template));
});

test('getAllMockResponses returns all four variants', () => {
  const responses = getAllMockResponses(sampleFacts);
  const variants: MockVariant[] = ['valid', 'wrong_number', 'unknown_fact_id', 'coordinates'];
  for (const variant of variants) {
    assert.ok(variant in responses);
    assert.strictEqual(typeof responses[variant], 'string');
    assert.ok(responses[variant].length > 0);
  }
});