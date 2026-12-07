import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOCK_TEMPLATES, runRefereeFixtures } from '../src/mock.js';
import { validateTemplate } from '../src/prompt.js';
import { QnxApiClient } from '../src/qnx-api.js';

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

test('live fixture mode sends all four verdict cases to its injected referee transport', async t => {
  const log = t.mock.method(console, 'log', () => {});
  let submitted = 0;
  const client = new QnxApiClient('http://fixture.invalid', 'http://fixture.invalid', async (url, init) => {
    if (String(url).endsWith('/api/facts')) return Response.json({ facts: [{
      id: 'F1', kind: 'overnight_polling', source: 'ledger', evidence: 'signed-receipts', count: 4, nights: 2,
      seq_from: 10, seq_to: 15, chain_verified: true,
    }] });
    assert.equal(String(url), 'http://fixture.invalid/api/insights');
    const text = JSON.parse(String(init?.body)).text;
    assert.equal(text, Object.values(MOCK_TEMPLATES)[submitted++]);
    return validateTemplate(text).valid
      ? Response.json({ accepted: true })
      : Response.json({ accepted: false, reasons: ["number '47' is not from a fact (use a placeholder)"] }, { status: 422 });
  });
  assert.equal(await runRefereeFixtures(client), true);
  assert.equal(submitted, 4);
  assert.equal(log.mock.calls.at(-1)?.arguments[0], 'QNX referee: 1 accepted / 3 rejected');
});
