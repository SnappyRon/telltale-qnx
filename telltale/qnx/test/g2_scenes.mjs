// G2 live end-to-end scene driver (evidence harness, not product code).
// Runs on the Mac against a deployed target: HTTP + SSE to tt_httpd, console
// commands through tools/qemu/ssh.sh, screenshots of the live dashboard.
// Usage: node telltale/qnx/test/g2_scenes.mjs <screens-dir> <log.jsonl>
// Env: G2_URL (default http://localhost:9090). The caller guards the target.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const req = createRequire(path.join(root, 'telltale/web/package.json'));
const { chromium } = req('playwright-core');

const URL_ = (process.env.G2_URL ?? 'http://localhost:9090').replace(/\/+$/, '');
const [screens, logPath] = process.argv.slice(2);
if (!screens || !logPath) { console.error('usage: g2_scenes.mjs SCREENS LOG'); process.exit(2); }
fs.mkdirSync(screens, { recursive: true });
const logf = fs.openSync(logPath, 'w');
const iso = () => new Date().toISOString();
function log(kind, data) {
  const line = JSON.stringify({ t: iso(), kind, ...data });
  fs.writeSync(logf, line + '\n');
  console.log(line.length > 600 ? line.slice(0, 600) + '…' : line);
}

const ssh = (cmd) => {
  const t0 = Date.now();
  let out, code = 0;
  try { out = execFileSync(path.join(root, 'tools/qemu/ssh.sh'), [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { out = (e.stdout ?? '') + (e.stderr ?? ''); code = e.status ?? 1; }
  log('console', { cmd, code, ms: Date.now() - t0, out: out.trim() });
  return { out: out.trim(), code };
};
const H = { Origin: URL_, 'Content-Type': 'application/json', 'X-Telltale-Driver': '1' };
async function get(p) {
  const t0 = performance.now();
  const r = await fetch(URL_ + p);
  const body = await r.text();
  let json; try { json = JSON.parse(body); } catch { json = body; }
  return { status: r.status, json, ms: +(performance.now() - t0).toFixed(1) };
}
async function control(action) {
  const t0 = performance.now();
  const r = await fetch(URL_ + '/api/control', { method: 'POST', headers: H, body: JSON.stringify({ action }) });
  const body = await r.text();
  let json; try { json = JSON.parse(body); } catch { json = body; }
  const res = { action, status: r.status, json, ms: +(performance.now() - t0).toFixed(1) };
  log('control', res);
  return res;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// SSE recorder (everything tt_httpd pushes during the run).
const sse = [];
const sseAbort = new AbortController();
(async () => {
  try {
    const r = await fetch(URL_ + '/api/events', { signal: sseAbort.signal });
    const dec = new TextDecoder(); let buf = '';
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /^event: (.*)$/m.exec(block)?.[1]; const data = /^data: (.*)$/m.exec(block)?.[1];
        if (!ev) continue;
        let d; try { d = JSON.parse(data); } catch { d = data; }
        const e = { t: iso(), ev, d }; sse.push(e);
        if (ev !== 'disclosure' && ev !== 'refusal') log('sse', e);
      }
    }
  } catch (e) { if (!sseAbort.signal.aborted) log('sse-error', { msg: String(e) }); }
})();
const sseSince = (n, type) => sse.slice(n).filter((e) => !type || e.ev === type);
async function waitSse(n, type, pred = () => true, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const e = sseSince(n, type).find((x) => pred(x.d)); if (e) return e; await sleep(50); }
  return null;
}

const results = [];
function verdict(scene, expected, observed, pass) {
  results.push({ scene, expected, observed, pass });
  log('verdict', { scene, expected, observed, pass: pass ? 'PASS' : 'FAIL' });
}
const mode = async () => (await get('/api/state')).json.mode;

const browser = await chromium.launch({ executablePath: (await import(path.join(root, 'telltale/web/scripts/capture-storyboard.ts'))).resolveBrowserExecutable() });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${iso()} ${m.text()}`); });
await page.goto(URL_ + '/', { waitUntil: 'load' });
await page.waitForSelector('[data-testid="lampline-topbar"]', { timeout: 15000 });
async function view(which) { await page.click(`[data-testid="view-toggle-${which}"]`); await sleep(600); }
async function shot(name) {
  await sleep(1500); // let SSE + the 1 Hz state poll land in the DOM
  const f = path.join(screens, name + '.png');
  await page.screenshot({ path: f, fullPage: true });
  const lamps = await page.$$eval('[data-testid^="lamp-"]', (els) => els.map((e) => e.textContent?.replace(/\s+/g, ' ').trim()));
  const st = (await get('/api/state')).json;
  const flagged = [...st.obd, ...st.ble].filter((x) => x.status === 'flagged').length;
  log('screenshot', { file: path.relative(root, f), lamps, api_flagged: flagged });
  if (!lamps.some((l) => l.includes(flagged ? `${flagged} flagged` : 'None flagged'))) log('lamp-mismatch', { file: name, lamps, api_flagged: flagged });
}
const body = async () => (await page.textContent('body')) ?? '';

log('start', { url: URL_, state: (await get('/api/state')).json });
await view('driver'); await shot('00-initial-failclosed-unfollow');

// ---------- Scene 1: modes ----------
{
  let n = sse.length;
  const m0 = await mode();
  const r = await control('unfollow_off'); // loosening unfollow -> sharing: must be held
  const held = await waitSse(n, 'mode_request', (d) => d.status === 'held');
  const st = (await get('/api/state')).json;
  await shot('01a-loosen-to-sharing-held');
  verdict('1a loosen unfollow→sharing via HTTP', 'held: mode unchanged, pending.mode=sharing, SSE mode_request held',
    `start=${m0} resp=${r.status} ${JSON.stringify(r.json)}; mode=${st.mode} pending=${JSON.stringify(st.pending)}; sse=${JSON.stringify(held?.d)}`,
    m0 === 'unfollow' && st.mode === 'unfollow' && st.pending?.mode === 'sharing' && !!held);
  // wrong uid confirm (driver UI uid 200) must be refused by locd
  const bad = ssh('/data/telltale/ttctl as 200 /data/telltale/ttctl confirm; echo rc=$?');
  const stillHeld = (await get('/api/state')).json;
  verdict('1b confirm as uid 200 (not in-car)', 'refused (EACCES/EPERM), still held',
    `${bad.out.replace(/\n/g, ' | ')}; mode=${stillHeld.mode} pending=${!!stillHeld.pending}`,
    /rc=[1-9]/.test(bad.out) && stillHeld.mode === 'unfollow' && !!stillHeld.pending);
  n = sse.length;
  const ok = ssh('/data/telltale/ttctl confirm; echo rc=$?');
  const com = await waitSse(n, 'mode', (d) => d.mode === 'sharing');
  const m1 = await mode();
  await shot('01b-confirmed-sharing');
  verdict('1c ttctl confirm on console (root→uid 205)', 'committed, mode=sharing',
    `${ok.out.replace(/\n/g, ' | ')}; mode=${m1}; sse mode=${JSON.stringify(com?.d)}`, /rc=0/.test(ok.out) && m1 === 'sharing');
  for (const [act, want, label] of [['unfollow_discreet', 'discreet', '1d tighten sharing→discreet'], ['unfollow_on', 'unfollow', '1e tighten discreet→unfollow']]) {
    n = sse.length;
    const t0 = Date.now();
    const rr = await control(act);
    const ev = await waitSse(n, 'mode', (d) => d.mode === want, 3000);
    const st2 = (await get('/api/state')).json;
    await shot(`01${label[1] === 'd' ? 'c' : 'd'}-${want}-immediate`);
    verdict(label, `immediate: mode=${want}, no pending`, `resp=${rr.status} ${JSON.stringify(rr.json)} in ${rr.ms} ms; mode=${st2.mode} pending=${JSON.stringify(st2.pending ?? null)}; sse mode after ${ev ? Date.parse(ev.t) - t0 : '-'} ms`,
      rr.status === 200 && st2.mode === want && !st2.pending);
  }
  // expiry: loosen unfollow -> discreet, do nothing, expect expired after 15 s
  n = sse.length;
  const tReq = Date.now();
  const rx = await control('unfollow_discreet');
  const h = await waitSse(n, 'mode_request', (d) => d.status === 'held');
  await shot('01e-loosen-discreet-held');
  const exp = await waitSse(n, 'mode_request', (d) => d.status === 'expired', 20000);
  const tExp = exp ? Date.parse(exp.t) - tReq : null;
  const st3 = (await get('/api/state')).json;
  await shot('01f-loosen-expired-still-unfollow');
  verdict('1f loosening expires', 'held then expired after ~15 s; mode stays unfollow',
    `resp=${JSON.stringify(rx.json)} held=${!!h} expired after ${tExp} ms (SSE seen); mode=${st3.mode} pending=${JSON.stringify(st3.pending ?? null)}`,
    !!h && !!exp && tExp >= 14000 && tExp <= 17500 && st3.mode === 'unfollow' && !st3.pending);
  // cancel_request
  n = sse.length;
  await control('unfollow_off');
  await waitSse(n, 'mode_request', (d) => d.status === 'held');
  const rc = await control('cancel_request');
  const can = await waitSse(n, 'mode_request', (d) => d.status === 'cancelled');
  verdict('1g cancel_request', 'held request cancelled, mode stays unfollow', `resp=${rc.status} ${JSON.stringify(rc.json)} sse=${JSON.stringify(can?.d)} mode=${await mode()}`,
    rc.status === 200 && !!can && (await mode()) === 'unfollow');
  ssh('head -n 3 /dev/location-ctl');
}

// ---------- Scene 2: receipts, verify, tamper ----------
{
  const led = await get('/api/ledger');
  const v = await get('/api/ledger/verify');
  const kinds = {};
  for (const e of led.json.entries ?? []) kinds[`${e.client}|${e.precision}`] = (kinds[`${e.client}|${e.precision}`] ?? 0) + 1;
  log('ledger-kinds', { kinds });
  await view('driver'); await shot('02a-receipts-verified');
  const modeRcpts = (led.json.entries ?? []).filter((e) => /mode|confirm|cancel|expired/.test(e.precision)).map((e) => `${e.seq}:${e.client}|${e.precision}`);
  verdict('2a receipts + chain verify', 'ledger non-empty, mode changes receipted, verify ok:true',
    `entries=${led.json.entries?.length} (GET ${led.ms} ms); mode receipts=${modeRcpts.join(',')}; verify=${JSON.stringify(v.json)} (${v.ms} ms)`,
    v.json.ok === true && (led.json.entries?.length ?? 0) > 0);
  const n = sse.length;
  const t = await control('tamper_demo');
  const ev = await waitSse(n, 'ledger_verify', () => true, 3000);
  const v2 = await get('/api/ledger/verify');
  await shot('02b-tamper-detected');
  verdict('2b tamper test', 'copy verify ok:false with bad_entry; real ledger still ok:true',
    `tamper=${JSON.stringify(t.json)} (${t.ms} ms) sse=${JSON.stringify(ev?.d ?? null)}; real verify after=${JSON.stringify(v2.json)}`,
    t.json.verify?.ok === false && t.json.verify?.bad_entry != null && v2.json.ok === true);
  ssh('/data/telltale/ttctl as 200 cat /dev/location-ledger | tail -n 2');
}

// ---------- Scene 3: crash pulse -> SOS ----------
{
  const n = sse.length;
  await view('driver');
  const r = await control('crash');
  const ev = await waitSse(n, 'crash');
  const st = (await get('/api/state')).json;
  await shot('03-crash-sos-released');
  const dom = await body();
  verdict('3 crash pulse → SOS released', 'SSE crash with latency_us; state.sos_released=true; SOS flow exact',
    `resp=${r.status} ${JSON.stringify(r.json)} (${r.ms} ms); sse=${JSON.stringify(ev?.d)}; sos_released=${st.sos_released}; sos flow=${JSON.stringify(st.flows.find((f) => f.client === 'sos'))}; dashboard shows µs=${/\d+\s*µs/.test(dom)}`,
    r.status === 200 && ev && typeof ev.d.latency_us === 'number' && st.sos_released === true);
  ssh('grep -i "crash\\|sos" /data/telltale/super.log | tail -n 4');
}

// ---------- Scene 4: kill guardian -> restart ----------
{
  const before = (await get('/api/state')).json;
  const n = sse.length;
  const r = await control('kill_guardian');
  const ev = await waitSse(n, 'guardian_restart', () => true, 10000);
  const after = (await get('/api/state')).json;
  await shot('04-guardian-restarted');
  verdict('4 kill guardian → restart', 'new locd pid, restarts+1, mode_restored = mode before kill (schema: string enum), SSE guardian_restart',
    `pid ${before.guardian.pid}→${after.guardian.pid} restarts ${before.guardian.restarts}→${after.guardian.restarts} last_restart_ms=${after.guardian.last_restart_ms}; HTTP ${r.status} ${r.ms} ms; sse=${JSON.stringify(ev?.d)}; mode=${after.mode}`,
    r.status === 200 && after.guardian.pid !== before.guardian.pid && after.guardian.restarts === before.guardian.restarts + 1 && after.mode === before.mode && ev?.d?.mode_restored === before.mode);
  ssh('grep "locd" /data/telltale/super.log | tail -n 4');
  const v = await get('/api/ledger/verify');
  verdict('4b chain after restart', 'verify ok:true after guardian restart', JSON.stringify(v.json), v.json.ok === true);
}

// ---------- Scene 5: OBD ----------
{
  const dongle = () => get('/api/state').then((s) => s.json.obd.find((d) => d.device === 'unknown-dongle'));
  const d0 = await dongle();
  let n = sse.length;
  const b = await control('obd_block');
  await waitSse(n, 'obd', (d) => d.status === 'blocked', 4000);
  const d1 = await dongle();
  ssh('cat /dev/obd');
  await shot('05a-obd-blocked');
  verdict('5a OBD block (tightening)', 'immediate: unknown-dongle blocked', `before=${d0?.status} resp=${b.status} ${JSON.stringify(b.json)} (${b.ms} ms); after=${d1?.status}`,
    b.status === 200 && d1?.status === 'blocked');
  n = sse.length;
  const u = await control('obd_unblock');
  await sleep(800);
  const d2 = await dongle();
  const st = (await get('/api/state')).json;
  await shot('05b-obd-unblock-held');
  verdict('5b OBD unblock held', '{"ok":true,"pending":true}; still blocked until uid-205 confirm',
    `resp=${u.status} ${JSON.stringify(u.json)}; dongle=${d2?.status}; pending=${JSON.stringify(st.pending ?? null)}; sse=${JSON.stringify(sseSince(n).filter((e) => e.ev === 'obd_request' || e.ev === 'obd').map((e) => e.d))}`,
    u.json.ok === true && u.json.pending === true && d2?.status === 'blocked');
  n = sse.length;
  const c = ssh('/data/telltale/ttctl confirm; echo rc=$?');
  await sleep(1200);
  const d3 = await dongle();
  ssh('cat /dev/obd');
  await shot('05c-obd-unblock-confirmed');
  verdict('5c OBD unblock confirm (console uid 205)', 'committed; dongle back to flagged (not blocked)',
    `${c.out.replace(/\n/g, ' | ')}; dongle=${d3?.status}; sse=${JSON.stringify(sseSince(n).filter((e) => e.ev !== 'fact').map((e) => [e.ev, e.d]))}`,
    /rc=0/.test(c.out) && d3?.status !== 'blocked');
}

// ---------- Scene 6: BLE ----------
{
  const st = (await get('/api/state')).json;
  const tag = st.ble.find((t) => !t.known);
  await shot('06-ble-tracker-flagged');
  ssh('cat /dev/ble');
  verdict('6 BLE tracker flagged', 'unknown tag status=flagged with trips/days counts', `ble=${JSON.stringify(st.ble)}; sse ble events so far=${sseSince(0, 'ble').length}`,
    tag?.status === 'flagged' && tag.trips_seen > 0);
}

// ---------- Scene 7: synthetic week ----------
{
  const h0 = await get('/api/history?hours=168');
  const l0 = (await get('/api/ledger')).json.entries.length;
  const s = ssh('/data/telltale/ttctl seed-week; echo rc=$?');
  await sleep(1500);
  const h1 = await get('/api/history?hours=168');
  const l1 = (await get('/api/ledger')).json.entries.length;
  const syn = h1.json.records.filter((r) => r.synthetic).length;
  const v = await get('/api/ledger/verify');
  const again = ssh('/data/telltale/ttctl seed-week; echo rc=$?');
  const l2 = (await get('/api/ledger')).json.entries.length;
  const deny = ssh('/data/telltale/ttctl as 220 /data/telltale/ttctl seed-week; echo rc=$?');
  await view('xray'); await shot('07-synthetic-week-seeded');
  verdict('7 synthetic-week seed (console, root)', 'signed guardian receipts appear in /api/history marked synthetic; chain verifies; idempotent; uid 220 refused',
    `${s.out.replace(/\n/g, ' | ')}; history ${h0.json.records.length}→${h1.json.records.length} (synthetic=${syn}, top-level synthetic=${h1.json.synthetic}); ledger ${l0}→${l1}; verify=${JSON.stringify(v.json)}; 2nd seed: ${again.out.replace(/\n/g, ' | ')} ledger→${l2}; as uid 220: ${deny.out.replace(/\n/g, ' | ')}`,
    /rc=0/.test(s.out) && syn > 0 && l1 > l0 && v.json.ok === true && l2 - l1 < (l1 - l0) && /rc=[1-9]/.test(deny.out));
}

// ---------- Scene 8: facts / insights ----------
{
  await sleep(3000);
  const f = await get('/api/facts');
  const i = await get('/api/insights');
  await view('driver'); await shot('08a-driver-insight');
  await view('xray'); await shot('08b-xray-facts-insights');
  const ids = (f.json.facts ?? []).map((x) => `${x.id}:${x.evidence}`);
  verdict('8 facts / insights', 'counts-only facts F1–F3 with evidence; accepted insights with source + verified + provenance',
    `facts(${f.ms} ms)=${JSON.stringify(f.json)}; insights(${i.ms} ms)=${JSON.stringify(i.json).slice(0, 900)}`,
    f.status === 200 && ids.length >= 1 && i.status === 200 && Array.isArray(i.json.insights));
}

// ---------- Scene 9: bad AI answer ----------
{
  await view('xray');
  const respP = page.waitForResponse((r) => r.url().endsWith('/api/insights') && r.request().method() === 'POST', { timeout: 10000 });
  await page.click('[data-testid="xray-bad-ai-btn"]');
  const resp = await respP;
  const j = await resp.json().catch(() => null);
  await page.waitForSelector('[data-testid="rejected-reason"]', { timeout: 8000 }).catch(() => {});
  const reasons = await page.$$eval('[data-testid="rejected-reason"]', (els) => els.map((e) => e.textContent?.trim()));
  const struck = await page.$$eval('[data-testid="rejected-text"]', (els) => els.map((e) => e.textContent?.trim()));
  await shot('09-xray-bad-ai-rejected');
  verdict('9 "Try a bad AI answer" (UI click)', 'POST /api/insights → 422 with reasons; X-ray shows struck text + reasons',
    `HTTP ${resp.status()} body=${JSON.stringify(j)}; X-ray struck=${JSON.stringify(struck)} reasons=${JSON.stringify(reasons)}`,
    resp.status() === 422 && (j?.reasons?.length ?? 0) > 0 && reasons.length > 0);
}

// ---------- Scene 10: reset (signed) ----------
{
  const l0 = (await get('/api/ledger')).json.entries.length;
  const n = sse.length;
  const r = await control('reset_demo');
  await sleep(1500);
  const led = (await get('/api/ledger')).json.entries;
  const resetR = led.filter((e) => e.precision === 'demo-reset').map((e) => `${e.seq}:${e.client}|${e.precision}|${e.data}|mac=${e.mac.slice(0, 16)}…`);
  const st = (await get('/api/state')).json;
  const v = await get('/api/ledger/verify');
  await view('driver'); await shot('10-reset-signed');
  verdict('10 reset_demo (signed)', 'driver|demo-reset receipt in ledger; chain verifies; reset does not loosen (sharing held for confirm); SOS cleared',
    `resp=${r.status} ${JSON.stringify(r.json)} (${r.ms} ms); ledger ${l0}→${led.length}; reset receipts=${resetR.join(', ')}; mode=${st.mode} pending=${JSON.stringify(st.pending ?? null)} sos_released=${st.sos_released}; verify=${JSON.stringify(v.json)}; sse=${JSON.stringify(sseSince(n).filter((e) => !['fact', 'obd', 'ble'].includes(e.ev)).map((e) => [e.ev, e.d]))}`,
    r.status === 200 && resetR.length > 0 && v.json.ok === true && st.sos_released === false);
}

for (const w of [1920, 1440]) {
  await page.setViewportSize({ width: w, height: 1080 });
  await view('xray'); await shot(`11-xray-layout-${w}`);
}
log('console-errors', { consoleErrors });
log('summary', { results: results.map((r) => `${r.pass ? 'PASS' : 'FAIL'} ${r.scene}`) });
sseAbort.abort();
await browser.close();
fs.closeSync(logf);
process.exit(results.every((r) => r.pass) ? 0 : 1);
