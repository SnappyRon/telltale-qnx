// Live video capture for the Telltale demo: performs Take 1 / Take 2 exactly as
// telltale/video/PREFLIGHT.md "Command sequence that worked", on TARGET C only.
//
//   node telltale/video/capture/capture.ts take1   # prep + beats 1-5, then the Take 2 reset; stops
//   node telltale/video/capture/capture.ts take2   # beats 6-9 (run after the real AI call)
//   CAPTURE_ONLY=8 node telltale/video/capture/capture.ts take2
//       # beat 8 retake (beat-8-r2.webm): opens the X-ray, writes READY-AI, waits for GO-AI (the
//       # Captain's real AI call happens in between; this script never calls a provider), then records.
//
// - Headless local Chrome (channel "chrome"), 1920x1080. The context records the whole take
//   (recordVideo -> takeN-full.webm); page.screencast records one clip per beat (beat-*.webm),
//   each a little longer than its SHOTLIST duration so the editor can trim.
// - Clicks go to the real dashboard buttons (the page's own POST /api/control with its own
//   headers); the X key switches views; a pointer decoration makes the mouse visible.
// - Console beats run the real command on QNX as root through tools/qemu/ssh.sh with
//   tools/qemu/target-c.env, and save the output with timestamps to beat-*.console.txt.
// - Refuses to run unless the ports are C's and C's lock is either free or held by this agent
//   (the Captain releases the lock before capturing; nobody else may hold it).
// - Beat 8 (r2 order): rejection first, then READY-AI mid-clip; the Captain makes the one real AI
//   call and touches GO-AI; the accepted insight arrives live next to the rejection. This script
//   never calls a provider.
// Output: $CAPTURE_OUT or ~/Desktop/telltale-capture (not in the repo).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const require = createRequire(path.join(ROOT, 'telltale/web/package.json'));
const { chromium } = require('playwright-core');

const PHASE = process.argv[2];
if (PHASE !== 'take1' && PHASE !== 'take2') {
  console.error('usage: capture.ts take1|take2');
  process.exit(2);
}
const ONLY8 = process.env.CAPTURE_ONLY === '8';
if (process.env.CAPTURE_ONLY && !ONLY8) { console.error('CAPTURE_ONLY supports only 8'); process.exit(2); }
const RUN = ONLY8 ? 'beat8-r2' : PHASE;
const OUT = process.env.CAPTURE_OUT ?? path.join(os.homedir(), 'Desktop/telltale-capture');
const ENV_FILE = path.join(ROOT, 'tools/qemu/target-c.env');
const MAIN_ENV = '/Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-c.env';
const BASE = 'http://localhost:9092/';
// CAPTURE_SHA: the build deployed on C, when docs-only commits have moved HEAD since the deploy.
const SHA = process.env.CAPTURE_SHA || execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const SIZE = { width: 1920, height: 1080 };

// ---- target C guard -------------------------------------------------------------------
const envFile = fs.existsSync(MAIN_ENV) ? MAIN_ENV : ENV_FILE;
const guard = execFileSync('bash', ['-c',
  'unset QNX_SSH_PORT QNX_TELEMETRY_PORT QNX_TARGET_DIR QNX_HOSTNAME QNX_GUEST_MAC QNX_MEM; . "$1"; ' +
  'echo "$QNX_SSH_PORT $QNX_TELEMETRY_PORT $QNX_TARGET_DIR"', '_', envFile], { encoding: 'utf8' }).trim().split(' ');
const [sshPort, httpPort, ...dirParts] = guard;
const targetDir = dirParts.join(' ');
if (sshPort !== '2224' || httpPort !== '9092') throw new Error(`REFUSE: target-c.env gave ${sshPort}/${httpPort}`);
// The beat-8 retake runs with C's lock released (the Captain makes the AI call meanwhile); it only
// clicks the dashboard's own buttons. Every other run needs the lock held by this agent.
const lockOwnerPath = path.join(targetDir, 'LOCK/owner');
const owner = fs.existsSync(lockOwnerPath) ? fs.readFileSync(lockOwnerPath, 'utf8').trim() : '(no lock)';
if (owner !== '(no lock)' && owner !== 'tt-qnx-principal-claude') throw new Error(`REFUSE: C LOCK owner is ${owner}`);

fs.mkdirSync(OUT, { recursive: true });
const utc = () => new Date().toISOString();
const logPath = path.join(OUT, `capture-log-${RUN}.jsonl`);
const log = (rec: Record<string, unknown>) => {
  fs.appendFileSync(logPath, JSON.stringify({ utc: utc(), ...rec }) + '\n');
  console.log(`${utc()} ${JSON.stringify(rec)}`);
};

// ---- QNX console (root over ssh to target C) ------------------------------------------
function ssh(cmd: string): Promise<{ out: string; code: number; startUtc: string; endUtc: string }> {
  const startUtc = utc();
  return new Promise((resolve) => {
    const p = spawn('bash', ['-c',
      'unset QNX_SSH_PORT QNX_TELEMETRY_PORT QNX_TARGET_DIR QNX_HOSTNAME QNX_GUEST_MAC QNX_MEM; . "$1"; ' +
      'export QNX_SSH_ISOLATE=1; [ "$QNX_SSH_PORT" = 2224 ] || exit 97; exec "$2/tools/qemu/ssh.sh" "$3" 2>&1',
      '_', envFile, ROOT, cmd]);
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ out, code: code ?? -1, startUtc, endUtc: utc() }));
  });
}

// ---- browser -----------------------------------------------------------------------------
const browser = await chromium.launch({ channel: 'chrome', headless: true });
// The retake waits up to 10 min for GO-AI, so it records only its screencast clip.
const context = await browser.newContext(ONLY8 ? { viewport: SIZE } : { viewport: SIZE, recordVideo: { dir: OUT, size: SIZE } });
const page = await context.newPage();
const net: string[] = [];
page.on('response', async (res: any) => {
  const req = res.request();
  if (req.method() !== 'POST') return;
  const h = await req.allHeaders();
  let body = '';
  try { body = (await res.text()).slice(0, 400); } catch { /* ignore */ }
  const line = `${utc()} POST ${new URL(req.url()).pathname} ${req.postData()} [Origin: ${h['origin']}; ` +
    `Content-Type: ${h['content-type']}; X-Telltale-Driver: ${h['x-telltale-driver']}] -> ${res.status()} ${body}`;
  net.push(line);
  fs.appendFileSync(path.join(OUT, `net-${RUN}.log`), line + '\n');
});

const text = (): Promise<string> => page.evaluate(() => document.body.innerText);
async function waitText(s: string, ms: number): Promise<boolean> {
  try {
    await page.waitForFunction((x: string) => document.body.innerText.includes(x), s, { timeout: ms, polling: 100 });
    return true;
  } catch { return false; }
}
async function apiState(): Promise<string> {
  const r = await fetch(`${BASE}api/state`);
  const j = await r.json();
  return JSON.stringify({ mode: j.mode, sos_released: j.sos_released, pending: j.pending ?? null });
}
const btn = (name: string, exact = false) => page.getByRole('button', { name, exact }).first();

await page.goto(BASE, { waitUntil: 'load' });
if (!(await waitText(`LIVE · QNX · web ${SHA}`, 10000))) throw new Error(`chip is not "LIVE · QNX · web ${SHA}"`);
log({ step: 'page', chip: `LIVE · QNX · web ${SHA}`, state: await apiState() });
await page.screencast.showActions({ cursor: 'pointer', duration: 500, style: { title: 'display:none' } });

// ---- one clip per beat --------------------------------------------------------------------
type Clip = { off: () => string; at: (s: number) => Promise<void>; mark: (what: string) => void; check: (label: string, want: string[]) => Promise<void>;
  console: (cmd: string, file?: string) => Promise<{ out: string; code: number }> };

async function beat(name: string, seconds: number, want: string[], body: (c: Clip) => Promise<void>) {
  await page.screencast.start({ path: path.join(OUT, `${name}.webm`), size: SIZE });
  const t0 = Date.now();
  const off = () => ((Date.now() - t0) / 1000).toFixed(2);
  const marks: string[] = [];
  const consoleFiles = new Map<string, string[]>();
  const c: Clip = {
    off,
    at: async (s) => { const d = t0 + s * 1000 - Date.now(); if (d > 0) await page.waitForTimeout(d); },
    mark: (what) => { marks.push(`+${off()} s ${what}`); },
    check: async (label, w) => {
      const body = await text();
      const seen = w.filter((s) => body.includes(s));
      const missing = w.filter((s) => !body.includes(s));
      marks.push(`+${off()} s check ${label}: seen ${JSON.stringify(seen)}${missing.length ? ` MISSING ${JSON.stringify(missing)}` : ''}`);
    },
    console: async (cmd, file = name) => {
      const o = off();
      const r = await ssh(cmd);
      if (!consoleFiles.has(file)) consoleFiles.set(file, []);
      consoleFiles.get(file)!.push(`[${r.startUtc}] [+${o} s in ${name}.webm] root@qnx-cockpit-c:/# ${cmd}`,
        r.out.replace(/\s+$/, ''), `[${r.endUtc}] exit=${r.code}`, '');
      marks.push(`+${o} s console: ${cmd} -> exit ${r.code}`);
      return r;
    },
  };
  const startUtc = utc();
  await body(c);
  await c.at(seconds);
  await c.check('end', want);
  const state = await apiState();
  await page.screencast.stop();
  for (const [f, lines] of consoleFiles) fs.writeFileSync(path.join(OUT, `${f}.console.txt`), lines.join('\n') + '\n');
  log({ beat: name, startUtc, seconds, marks, state });
}

// ---- Take 1 ---------------------------------------------------------------------------------
if (PHASE === 'take1') {
  // Prep (not recorded as a beat): fresh target starts in Unfollow -> Sharing via in-car confirm, seed week.
  await btn('Sharing').click();
  const held = await waitText('WAITING FOR IN-CAR CONFIRMATION', 5000);
  const conf = await ssh('/data/telltale/ttctl confirm');
  log({ step: 'prep Sharing', held, confirm: conf.out.trim(), code: conf.code });
  if (!(await waitText('Location goes to 2 places', 5000))) throw new Error('prep: Sharing not on screen');
  // seed-week returns EAGAIN (exit 2) until locd has a valid GNSS fix, e.g. right after a deploy.
  let seed = await ssh('/data/telltale/ttctl seed-week');
  for (let i = 0; i < 10 && seed.code !== 0 && /temporarily unavailable/.test(seed.out); i++) {
    log({ step: 'prep seed-week EAGAIN (no GNSS fix yet); retry in 2 s', out: seed.out.trim() });
    await page.waitForTimeout(2000);
    seed = await ssh('/data/telltale/ttctl seed-week');
  }
  let seeded = await waitText('Telltale recorded', 5000);
  if (!seeded) { await page.reload({ waitUntil: 'load' }); seeded = await waitText('Telltale recorded', 60000); }
  log({ step: 'prep seed-week', code: seed.code, sentenceOnScreen: seeded });
  if (!seeded) throw new Error('prep: F1 sentence never reached the Screen');
  await page.mouse.move(960, 600);

  await beat('beat-1', 24, [`LIVE · QNX · web ${SHA}`, 'Location goes to 2 places', '2 off-car', 'Exact location', 'Speed only', 'Ready'], async (c) => {
    await c.at(2); await c.console('pidin arguments');
    await c.at(8); await c.console('ls -l /dev/location* /dev/obd /dev/ble /dev/detect*');
  });
  await beat('beat-2a', 12, ['Telltale recorded', 'signed receipts for the cloud service', 'Bluetooth tag follows your car',
    'Port device asks for location', 'Block the port device'], async (c) => {
    await c.at(1.5); await page.getByText('Signs your car may be tracked').first().hover(); c.mark('hover tracker alert');
  });
  await beat('beat-2b', 14, ["Location flows through /dev/location, gated by each caller's uid.", 'BLOCKED', 'uid 271'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> X-ray');
    await c.at(3.5); await btn('Block uid 271').click(); c.mark('click Block uid 271');
    await waitText('Unblock uid 271', 3000); c.mark('BLOCKED shown');
  });
  await beat('beat-3a', 14, ['Cut off from the carmaker app', 'locations sent to the carmaker cloud', 'Signed log verified'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> Screen');
    await c.at(3); await btn('Unfollow Cut off').click(); c.mark('click Unfollow');
    await waitText('Cut off from the carmaker app', 3000); c.mark('headline shown');
  });
  await beat('beat-3b', 18, ['The carmaker app keeps retrying. Every read is refused.', 'FD REVOKED · EACCES', 'RETRYING'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> X-ray');
    await c.at(3); await c.check('before Retry', ['FD REVOKED · EACCES']);
    await c.at(5.5); await btn('Retry cloud').click(); c.mark('click Retry cloud');
    await waitText('keeps retrying', 3000); c.mark('headline shown');
  });
  await beat('beat-4a', 19, ['Crash: SOS has your exact location. The cloud is still cut off.', 'MSGREPLY · EXACT', '(emulated)', 'CLOUD STILL CUT OFF'], async (c) => {
    await c.at(1.5); await btn('Crash pulse').click(); c.mark('click Crash pulse');
    await waitText('Crash: SOS has', 3000); c.mark('headline shown');
  });
  await beat('beat-4b', 12, ['SOS has your exact location', 'Released by the crash signal to Emergency SOS (simulated).', 'GPS FIX SENT', 'CARMAKER APP STILL CUT OFF'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> Screen');
  });
  await beat('beat-5', 24, ['The guardian was killed and came back with Unfollow still on.', 'RESTARTED · UNFOLLOW', 'Respawned', 'Mode reloaded', 'Serving'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> X-ray');
    await c.at(3.5); await btn('Kill guardian').click(); c.mark('click Kill guardian');
    await waitText('came back with', 5000); c.mark('headline shown');
  });

  // Take 2 prep (before the AI call, so the reset cannot interfere with it).
  for (const cmd of ['/data/telltale/ttctl as 200 /data/telltale/ttctl reset', '/data/telltale/ttctl confirm', '/data/telltale/ttctl mode unfollow']) {
    const r = await ssh(cmd);
    log({ step: 'take2 prep', cmd, code: r.code, out: r.out.trim() });
  }
  log({ step: 'take2 prep done', state: await apiState() });
}

// ---- Beat 8 retake (CAPTURE_ONLY=8) ------------------------------------------------------------
if (PHASE === 'take2' && ONLY8) {
  log({ step: 'beat8-r2 start', lock: owner, state: await apiState() });
  await page.keyboard.press('x');
  if (!(await waitText('WHO GETS YOUR LOCATION', 5000))) throw new Error('X-ray did not open');
  await page.waitForTimeout(1500); // the view fade
  await page.mouse.move(1400, 960);
  const ready = path.join(OUT, 'READY-AI');
  const go = path.join(OUT, 'GO-AI');
  if (fs.existsSync(go)) fs.renameSync(go, `${go}.old-${Date.now()}`);
  fs.writeFileSync(ready, `${utc()} X-ray open on ${BASE} (web ${SHA}); touch GO-AI to start recording beat-8-r2\n`);
  log({ step: 'READY-AI written', path: ready });
  const waitStart = Date.now();
  while (!fs.existsSync(go)) {
    if (Date.now() - waitStart > 10 * 60 * 1000) {
      log({ step: 'GO-AI timeout after 10 min; nothing recorded' });
      await browser.close();
      process.exit(3);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  log({ step: 'GO-AI seen', waitedS: ((Date.now() - waitStart) / 1000).toFixed(1) });

  const SECONDS = 20;
  const staleLog: string[] = [];
  await beat('beat-8-r2', SECONDS, ['An AI answer was rejected before it reached the driver.', 'REJECTED · NEVER SHOWN', 'POST /api/insights → 422'], async (c) => {
    // Stale monitor: the API flag and the on-screen provenance, every 200 ms, transitions only.
    let aiId = '';
    let lastApi = '', lastDom = '';
    let running = true;
    const monitor = (async () => {
      while (running) {
        try {
          const j = await (await fetch(`${BASE}api/insights`)).json();
          const ai = j.insights.find((i: any) => i.source === 'ai');
          if (ai) aiId = ai.id;
          const api = ai ? `${ai.id} stale:${ai.stale}` : 'no AI insight';
          if (api !== lastApi) { staleLog.push(`+${c.off()} s ${utc()} API ${api}`); lastApi = api; }
          const dom = aiId ? await page.evaluate((id: string) => {
            const el = document.querySelector(`[data-insight-id="${id}"] [data-testid="insight-provenance"]`);
            return el ? el.textContent!.trim() : 'row not shown';
          }, aiId) : 'no AI row';
          if (dom !== lastDom) { staleLog.push(`+${c.off()} s ${utc()} SCREEN "${dom}"`); lastDom = dom; }
        } catch (e) { staleLog.push(`+${c.off()} s monitor error ${String(e).slice(0, 120)}`); }
        await new Promise((r) => setTimeout(r, 200));
      }
    })();
    if (!(await waitText('1 AI ·', 4000))) {
      c.mark('"1 AI ·" not on screen after 4 s; reloading');
      await page.reload({ waitUntil: 'load' });
      await page.keyboard.press('x');
      await waitText('1 AI ·', 4000);
    }
    await c.check('accepted AI insight', ['1 AI ·']);
    await c.at(1);
    const row = page.locator('[data-testid="xray-insight-row"]', { has: page.locator('.ll-ai-src.is-ai') }).first();
    await row.locator('button.ll-ai-text').click(); c.mark(`click AI row (${aiId}) -> full wording`);
    const full = (await row.locator('button.ll-ai-text').textContent())?.trim() ?? '';
    const prov = (await row.locator('[data-testid="insight-provenance"]').textContent())?.trim() ?? '';
    c.mark(`AI row: "${prov}" / "${full}" -> ${/stale/.test(prov) ? 'STALE' : 'not stale'}`);
    await c.at(4); await btn('Try a bad AI answer').click(); c.mark('click Try a bad AI answer');
    await waitText('rejected before it reached', 3000); c.mark('headline shown');
    await c.check('I1 next to the rejection', ['REJECTED · NEVER SHOWN', full.slice(0, 40)]);
    await c.at(SECONDS - 0.1);
    running = false;
    await monitor;
  });
  log({ step: 'stale timeline (beat-8-r2.webm offsets)', staleLog });
}

// ---- Take 2 ---------------------------------------------------------------------------------
if (PHASE === 'take2' && !ONLY8) {
  const ins = await (await fetch(`${BASE}api/insights`)).json();
  const ai = ins.insights.filter((i: any) => i.source === 'ai');
  log({ step: 'take2 start', lock: owner, state: await apiState(), aiInsights: ai.map((i: any) => ({ id: i.id, text: i.text, stale: i.stale })) });
  if (ai.length) throw new Error('take2: an AI insight already exists; beat 8 needs it to arrive live');
  const READY = path.join(OUT, 'READY-AI');
  const GO = path.join(OUT, 'GO-AI');
  for (const f of [READY, GO]) if (fs.existsSync(f)) fs.renameSync(f, `${f}.old-${Date.now()}`);
  await page.mouse.move(960, 600);

  let seq = '';
  await beat('beat-6', 20, ['CONFIRMED · UID 205'], async (c) => {
    await c.at(1); await btn('Sharing').click(); c.mark('6a click Sharing');
    await waitText('Still cut off while waiting', 3000);
    await c.check('6a', ['Still cut off while waiting', 'Resume sharing requested', 'WAITING FOR IN-CAR CONFIRMATION', 'expires by itself after 15 s',
      'Turning tracking back on waits for confirmation on the in-car control. This screen can only send the request.']);
    await c.at(4.5); c.mark('6b start');
    await c.console('/data/telltale/ttctl as 200 /data/telltale/ttctl confirm', 'beat-6b');
    await page.keyboard.press('x'); c.mark('6b key X -> X-ray');
    await waitText('is held at the gate', 3000);
    await c.check('6b', ['Resume sharing is held at the gate until the car confirms.', 'NEEDS UID 205', 'CONFIRM-REFUSED']);
    await c.at(10); c.mark('6c start');
    const r = await c.console('/data/telltale/ttctl confirm', 'beat-6c');
    seq = (r.out.match(/request seq=(\d+)/) ?? [])[1] ?? '';
    await waitText('Sharing resumed', 3000); c.mark('6c notice shown');
    await c.check('6c (transient notice)', ['Confirmed by the in-car control. Sharing resumed.']);
  });
  // locd's own slog2 lines for the held request (the console prompt the shot list shows in 6b).
  const slog = seq ? (await ssh(`slog2info | grep "Request #${seq}"`)).out.replace(/\s+$/, '') : '';
  if (slog) fs.appendFileSync(path.join(OUT, 'beat-6b.console.txt'),
    `# locd slog2 lines for request #${seq} (QNX timestamps; on the console: slog2info -w)\n${slog}\n`);

  await beat('beat-7a', 12, ['PROOF ANCHOR', 'Chain verified', 'intact'], async (c) => {
    await c.at(1); await btn('Unfollow', true).click(); c.mark('click Unfollow (X-ray mode bar)');
    await waitText('PROOF ANCHOR', 3000);
    await c.at(3.5); await btn('Verify Chain').click(); c.mark('click Verify Chain');
  });
  await beat('beat-7b', 14, ['Tamper test: an edited copy of the log is caught at entry', 'EDITED · MAC MISMATCH', 'Copy: edit caught at', 'Live chain:'], async (c) => {
    await c.at(1); await btn('Tamper test (copy)').click(); c.mark('click Tamper test (copy); no re-verify (PREFLIGHT 7b)');
  });
  // Beat 8 (r2 order): rules only -> bad answer rejected (422) -> READY-AI at ~+7 s -> the Captain's
  // real call -> the accepted AI insight arrives live next to the rejection; hold 8 s after it shows.
  const b8: string[] = [];
  await beat('beat-8', 0, [], async (c) => {
    let running = true;
    let lastApi = '', lastDom = '', lastRej = '';
    const monitor = (async () => {
      while (running) {
        try {
          const j = await (await fetch(`${BASE}api/insights`)).json();
          const a = j.insights.find((i: any) => i.source === 'ai');
          const api = a ? `${a.id} source:ai stale:${a.stale}` : 'no AI insight';
          if (api !== lastApi) { b8.push(`+${c.off()} s ${utc()} API ${api}`); lastApi = api; }
          const dom = await page.evaluate(() => {
            const row = [...document.querySelectorAll('[data-testid="xray-insight-row"]')].find((r) => r.querySelector('.ll-ai-src.is-ai'));
            if (!row) return 'no AI row';
            const b = row.querySelector('button.ll-ai-text');
            return `"${row.querySelector('[data-testid="insight-provenance"]')!.textContent!.trim()}" expanded:${b?.getAttribute('aria-expanded')}`;
          });
          if (dom !== lastDom) { b8.push(`+${c.off()} s ${utc()} SCREEN AI row ${dom}`); lastDom = dom; }
          const rej = await page.evaluate(() => document.querySelector('.ll-ai-reject-card') ? 'rejection card shown'
            : document.querySelector('[data-testid="rejected-earlier"]') ? 'rejection collapsed to "Earlier:" line' : 'no rejection');
          if (rej !== lastRej) { b8.push(`+${c.off()} s ${utc()} SCREEN ${rej}`); lastRej = rej; }
        } catch (e) { b8.push(`+${c.off()} s monitor error ${String(e).slice(0, 120)}`); }
        await new Promise((r) => setTimeout(r, 200));
      }
    })();
    await c.check('rules only', ['0 AI ·', 'RULES']);
    await c.at(2); await btn('Try a bad AI answer').click(); c.mark('click Try a bad AI answer');
    await waitText('rejected before it reached', 3000); c.mark('headline shown');
    await c.check('rejection', ['An AI answer was rejected before it reached the driver.', 'REJECTED · NEVER SHOWN', 'POST /api/insights → 422']);
    await c.at(7);
    fs.writeFileSync(READY, `${utc()} beat-8 recording on ${BASE} (web ${SHA}), rejection on screen; touch GO-AI after the call\n`);
    c.mark('READY-AI written');
    const w0 = Date.now();
    while (!fs.existsSync(GO) && Date.now() - w0 < 180_000) await new Promise((r) => setTimeout(r, 100));
    if (!fs.existsSync(GO)) {
      c.mark('GO-AI timeout (3 min); finishing the clip');
      await c.check('timeout end', ['REJECTED · NEVER SHOWN']);
      await page.waitForTimeout(2000);
    } else {
      c.mark('GO-AI seen');
      const row = page.locator('[data-testid="xray-insight-row"]', { has: page.locator('.ll-ai-src.is-ai') }).first();
      try {
        await row.waitFor({ state: 'visible', timeout: 60_000 });
        const shownAt = Date.now();
        c.mark('AI insight row first shown');
        await page.waitForTimeout(300);
        const txt = row.locator('button.ll-ai-text');
        if ((await txt.getAttribute('aria-expanded')) !== 'true') { await txt.click(); c.mark('click AI row -> full wording'); }
        else c.mark('AI row already open (auto-opens while the rejection card is fresh)');
        const prov = (await row.locator('[data-testid="insight-provenance"]').textContent())?.trim() ?? '';
        const full = (await txt.textContent())?.trim() ?? '';
        c.mark(`AI row: "${prov}" / "${full}" -> ${/stale/.test(prov) ? 'STALE' : 'not stale'}`);
        await c.check('AI insight next to the rejection', ['1 AI ·', 'REJECTED · NEVER SHOWN', full.slice(0, 40)]);
        const d = shownAt + 8000 - Date.now(); if (d > 0) await page.waitForTimeout(d);
        await c.check('8 s after the AI insight appeared', ['REJECTED · NEVER SHOWN', full.slice(0, 40)]);
      } catch { c.mark('GO-AI seen but no AI insight row within 60 s'); }
    }
    running = false;
    await monitor;
    fs.rmSync(READY, { force: true });
  });
  log({ step: 'beat-8 AI/stale/rejection timeline (beat-8.webm offsets)', timeline: b8 });
  await beat('beat-9', 9, [`LIVE · QNX · web ${SHA}`, 'Cut off from the carmaker app', 'PROOF IT IS OFF', 'Counts, receipts and timings come from QNX'], async (c) => {
    await c.at(1); await page.keyboard.press('x'); c.mark('key X -> Screen');
  });
}

const video = page.video();
await context.close();
if (video) await video.saveAs(path.join(OUT, `${PHASE}-full.webm`)).then(() => video.delete());
if (ONLY8) fs.rmSync(path.join(OUT, 'READY-AI'), { force: true });
await browser.close();
log({ step: 'done', phase: RUN, posts: net.length });
