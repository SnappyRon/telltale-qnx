import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOCK_TEMPLATES, runRefereeFixtures } from '../src/mock.js';
import { validateTemplate } from '../src/prompt.js';
import { QnxApiClient } from '../src/qnx-api.js';
import { acceptedVerdict } from './fixtures.js';

test('the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates', () => {
  assert.deepEqual(Object.entries(MOCK_TEMPLATES).map(([name, text]) => [name, validateTemplate(text)]), [
    ['valid', { valid: true }],
    ['wrong_number', { valid: false, reason: 'Template contains raw digits' }],
    ['unknown_fact', { valid: false, reason: 'Template uses an unknown fact field or malformed citation' }],
    ['coordinates', { valid: false, reason: 'Template contains coordinates' }],
  ]);
});

test('AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected', () => {
  const forbidIo = [
    'import fs from "node:fs";',
    'import { syncBuiltinESMExports } from "node:module";',
    'const read = fs.readFileSync;',
    'fs.readFileSync = (file, ...args) => {',
    '  if (file === process.env.GEMINI_ENV_FILE) process.exit(70);',
    '  return read(file, ...args);',
    '};',
    'syncBuiltinESMExports();',
    'globalThis.fetch = () => process.exit(70);',
  ].join('\n');
  const result = spawnSync(process.execPath, [
    '--import', 'data:text/javascript,' + encodeURIComponent(forbidIo),
    '--import', 'tsx', 'src/index.ts', '--referee-fixtures',
  ], {
    encoding: 'utf8', timeout: 10_000,
    env: { PATH: process.env.PATH, AI_MOCK: '1', FACTS_URL: 'invalid-url',
      EXPLAINER_PROVIDER: 'invalid-provider', GEMINI_ENV_FILE: '/fixture-only-key-file' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Offline validation: 1 accepted \/ 3 rejected/);
});

const factsReply = { facts: [{
  id: 'F1', kind: 'overnight_polling', source: 'ledger', evidence: 'signed-receipts', count: 4, nights: 2,
  seq_from: 10, seq_to: 15, chain_verified: true,
}] };
const rejected = (reasons: string[]) => Response.json({ accepted: false, reasons }, { status: 422 });

test('live fixture mode checks the strict POST body and logs independent 200 and 422 fixture verdicts', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const replies = [
    Response.json(acceptedVerdict),
    rejected(["number '47' is not from a fact (use a placeholder)"]),
    rejected(['unknown fact id F9.count']),
    rejected(["'-' is allowed only between two letters (no minus sign)", "number '33' is not from a fact (use a placeholder)"]),
  ];
  const expected = [
    "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}]).",
    'Telltale recorded 47 for the cloud on {F1.nights}.',
    'Telltale recorded {F9.count} for the cloud on {F1.nights}.',
    'Telltale recorded -33.8688,151.2093 for the cloud on {F1.nights}.',
  ];
  let submitted = 0;
  const client = new QnxApiClient('http://fixture.invalid', 'http://fixture.invalid', async (url, init) => {
    if (String(url).endsWith('/api/facts')) return Response.json(factsReply);
    assert.equal(String(url), 'http://fixture.invalid/api/insights');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), { text: expected[submitted] });
    return replies[submitted++];
  });
  assert.equal(await runRefereeFixtures(client), true);
  assert.equal(submitted, 4);
  assert.deepEqual(log.mock.calls.map(call => call.arguments[0]), [
    'valid: accepted',
    'wrong_number: rejected - Use typed placeholders for numbers.',
    'unknown_fact: rejected - Cite only the listed fact fields and include a fact reference.',
    'coordinates: rejected - Use only the punctuation shown in the grammar. Use typed placeholders for numbers.',
    'QNX referee: 1 accepted / 3 rejected',
  ]);
});

test('a live acceptance needs the insight contract and a negative fixture needs classified reason evidence', async t => {
  const log = t.mock.method(console, 'log', () => {});
  for (const invalid of [
    { accepted: true },
    { accepted: true, insight: [] },
    { accepted: true, insight: {} },
    { ...acceptedVerdict, insight: { ...acceptedVerdict.insight, synthetic: undefined } },
    { ...acceptedVerdict, insight: { ...acceptedVerdict.insight, evidence: 'unknown' } },
    { ...acceptedVerdict, insight: { ...acceptedVerdict.insight, ts_ms: -1 } },
    { ...acceptedVerdict, insight: { ...acceptedVerdict.insight, chain_head: '16' } },
  ]) {
    const client = new QnxApiClient('http://fixture.invalid', 'http://fixture.invalid', async (url) =>
      Response.json(String(url).endsWith('/api/facts') ? factsReply : invalid));
    await assert.rejects(runRefereeFixtures(client), { code: 'invalid-response' });
  }
  assert.equal(log.mock.calls.length, 0);

  let submitted = 0;
  const client = new QnxApiClient('http://fixture.invalid', 'http://fixture.invalid', async (url) => {
    if (String(url).endsWith('/api/facts')) return Response.json(factsReply);
    if (submitted++ === 0) return Response.json(acceptedVerdict);
    return rejected(['untrusted response with no classified referee reason']);
  });
  assert.equal(await runRefereeFixtures(client), false);
  assert.equal(log.mock.calls[1]?.arguments[0], 'wrong_number: rejected - QNX did not provide a recognized rejection reason.');
});
