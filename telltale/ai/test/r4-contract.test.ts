import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ACCEPTED_TEMPLATE, buildPrompt, validateTemplate } from '../src/prompt.js';
import { MOCK_TEMPLATES } from '../src/mock.js';
import { refereeFeedback, REFEREE_FEEDBACK, repairGuidance } from '../src/qnx-api.js';

const r4 = '13c92c410d48efd1383b61039babdf16dbbc37e4';
const qnx = new URL('../../qnx/', import.meta.url);
const current = readFileSync(new URL('src/detect.c', qnx), 'utf8');
const hasR4Fix = current.includes('receipt citation in the wrong role');
const r4Worktree = new URL('../../../../r4/', import.meta.url);
function readRefereeFile(path: string): string {
  if (hasR4Fix) return readFileSync(new URL(path, qnx), 'utf8');
  // Before integration, read the pinned revision via the R4 worktree. The shared
  // Git object also works when running from a checkout without sibling worktrees.
  const repo = existsSync(new URL('.git', r4Worktree)) ? r4Worktree : qnx;
  return execFileSync('git', ['show', r4 + ':telltale/qnx/' + path], {
    cwd: fileURLToPath(repo), encoding: 'utf8',
  });
}

test('the prompt and valid mock use the R4 control and every prose word is in vocab.h', () => {
  const script = readRefereeFile('test/run_ai.sh');
  const control = script.match(/^ok_insight "R4 control template" "([^"\n]+)"$/m);
  assert.ok(control, 'R4 control template is present in run_ai.sh');
  assert.equal(ACCEPTED_TEMPLATE, control[1]);
  assert.equal(MOCK_TEMPLATES.valid, control[1]);
  const prompt = buildPrompt([]);
  assert.ok(prompt.includes('Accepted example for F1 (use only if F1 is listed): ' +
    JSON.stringify({ text: control[1] })));

  const table = readRefereeFile('src/vocab.h').match(/\bvocab\[\]\s*=\s*\{([\s\S]*?)\};/);
  assert.ok(table, 'vocab.h defines the referee word table');
  const words = new Set([...table[1].matchAll(/"([a-z']+)"/g)].map(match => match[1]));
  const prose = ACCEPTED_TEMPLATE.replace(/\[#\{[^{}]+\}\]|\{[^{}]+\}/g, ' ');
  assert.ok(words.size > 0);
  const unknown = (prose.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? []).filter(word => !words.has(word));
  assert.deepEqual(unknown, []);
  const windowControl = script.match(/^ok_insight "R4 control window\+range" "([^"\n]+)"$/m);
  assert.ok(windowControl);
  assert.equal(validateTemplate(windowControl[1]).valid, true);
  for (const label of ['live', 'synthetic']) {
    const subset = script.match(new RegExp('^ok_insight "R4A-04 control ' + label + ' alone" "([^"]+)"$', 'm'));
    assert.ok(subset);
    assert.equal(validateTemplate(subset[1]).valid, true);
  }
  assert.equal(validateTemplate(control[1].replace('[#{F1.seq_from}]', '[#12]')).valid, false);
});

test('each R4 detect.c rejection format has a specific safe feedback code', () => {
  const source = readRefereeFile('src/detect.c');
  const formats = [...source.matchAll(/\bG?REASON\("([^"\n]+)"(?:\s+(PRIu64))?/g)]
    .flatMap(([, format, integerMacro]) => {
      if (format === 'clause %d: %s') {
        const details = [...source.matchAll(/\*why = "([^"\n]+)";/g)];
        assert.ok(details.length >= 3);
        return details.map(([, detail]) => ('clause 2: ' + detail).slice(0, 95));
      }
      if (format.startsWith('insight too long for the grammar')) return format.replace('%d', '320');
      if (integerMacro) return format.slice(0, -1) + '12';
      if (format.startsWith('%s ')) return format.replace('%s', 'mixed-case token').replace('%.30s', 'bad');
      return format.replace(/%%|%02x|%d|%llu|%c|%(?:\.\d+)?s/g, slot => ({
        '%%': '%', '%02x': '7f', '%d': '2', '%llu': '12', '%c': '>', '%s': '47',
      })[slot] ?? 'bad').slice(0, 95);
    });
  assert.ok(formats.length >= 30);
  formats.push('source=rules is produced only by QNX; writers may submit source=ai', 'missing source=ai line');
  for (const example of formats) {
    const codes = refereeFeedback([example]);
    assert.equal(codes.length, 1);
    assert.notEqual(codes[0], 'unclassified', example);
    assert.ok(REFEREE_FEEDBACK[codes[0]]);
  }
  assert.deepEqual(refereeFeedback(['untrusted remote text']), ['unclassified']);
  assert.deepEqual(repairGuidance(['ledger', 'grammar']), []);
  assert.deepEqual(repairGuidance(['unclassified']), []);
});
