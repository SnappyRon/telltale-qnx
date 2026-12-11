// Preflight driver: one headless Chrome page (1920x1080) on the live dashboard, stepped
// beat by beat over a tiny loopback HTTP API so each beat can be inspected before the next.
//   node pf-driver.mjs <dashboard-url> <out-dir> <ctl-port>
// GET /key?k=x | /click?text=LABEL[&exact=1] | /shot?name=FILE | /text | /wait?text=T&ms=N | /quit
// Every /api/control and /api/insights request the page makes is logged with its headers,
// status and response body (net.log), so the run shows the dashboard's own POSTs.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const [, , BASE, OUT, CTL] = process.argv;
const require = createRequire(path.resolve(process.cwd(), 'telltale/web/package.json'));
const { chromium } = require('playwright-core');

function chrome() {
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  for (const e of fs.readdirSync(cache).sort().reverse()) {
    if (!e.startsWith('chromium-')) continue;
    const p = path.join(cache, e, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (fs.existsSync(p)) return p;
  }
  throw new Error('no Chrome for Testing in the Playwright cache');
}

fs.mkdirSync(OUT, { recursive: true });
const netLog = fs.createWriteStream(path.join(OUT, 'net.log'), { flags: 'a' });
const ts = () => new Date().toISOString();
const t0 = Date.now();

const browser = await chromium.launch({ executablePath: chrome(), headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('response', async (res) => {
  const req = res.request();
  const u = new URL(req.url());
  if (req.method() !== 'POST') return;
  if (!/^\/api\/(control|insights|verify)/.test(u.pathname)) return;
  let body = '';
  try { body = (await res.text()).slice(0, 600); } catch { body = '(no body)'; }
  const h = await req.allHeaders();
  netLog.write(`${ts()} ${req.method()} ${u.pathname} req=${req.postData()} ` +
    `[Origin: ${h['origin']}; Content-Type: ${h['content-type']}; X-Telltale-Driver: ${h['x-telltale-driver']}] ` +
    `-> ${res.status()} ${body}\n`);
});
await page.goto(BASE, { waitUntil: 'load' });

async function bodyText() { return page.evaluate(() => document.body.innerText); }

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const q = (k) => u.searchParams.get(k);
  const reply = (s) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(s + '\n'); };
  try {
    if (u.pathname === '/key') { await page.keyboard.press(q('k')); reply(`${ts()} key ${q('k')}`); }
    else if (u.pathname === '/click') {
      const loc = page.getByRole('button', { name: q('text'), exact: q('exact') === '1' }).first();
      const started = Date.now();
      await loc.click({ timeout: 5000 });
      reply(`${ts()} clicked "${q('text')}" (+${Date.now() - started} ms)`);
    }
    else if (u.pathname === '/shot') {
      const f = path.join(OUT, q('name'));
      await page.screenshot({ path: f, fullPage: false });
      reply(`${ts()} ${f} ${fs.statSync(f).size} bytes`);
    }
    else if (u.pathname === '/text') reply(await bodyText());
    else if (u.pathname === '/wait') {
      const want = q('text'); const ms = Number(q('ms') || 20000); const s = Date.now();
      for (;;) {
        if ((await bodyText()).includes(want)) { reply(`${ts()} appeared "${want}" after ${Date.now() - s} ms`); break; }
        if (Date.now() - s > ms) { reply(`${ts()} NOT SEEN "${want}" within ${ms} ms`); break; }
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    else if (u.pathname === '/reload') { await page.reload({ waitUntil: 'load' }); reply(`${ts()} reloaded`); }
    else if (u.pathname === '/quit') { reply('bye'); await browser.close(); process.exit(0); }
    else reply('?');
  } catch (e) { res.writeHead(500); res.end(String(e) + '\n'); }
}).listen(Number(CTL), '127.0.0.1', () => console.log(`${ts()} driver ready on 127.0.0.1:${CTL} (t0=${t0})`));
