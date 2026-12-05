// Measurement tool (G1-C5): N cold dashboard loads against a live target,
// counting failed requests (e.g. connection resets through QEMU's user-mode
// port forward) and whether the cockpit rendered.
// Usage: node scripts/probe-loads.ts http://127.0.0.1:9091 10
import { chromium } from 'playwright-core';
import { resolveBrowserExecutable } from './capture-storyboard.ts';

const base = (process.argv[2] ?? 'http://127.0.0.1:9091').replace(/\/+$/, '');
const n = Number(process.argv[3] ?? 10);
const browser = await chromium.launch({ executablePath: resolveBrowserExecutable(), headless: true });
let loadsWithFailure = 0;
let rendered = 0;
let failedRequests = 0;
let totalRequests = 0;
for (let i = 1; i <= n; i++) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const fails: string[] = [];
  page.on('request', () => totalRequests++);
  page.on('requestfailed', (r) => {
    // An SSE stream torn down by closing the page is not a transport failure.
    if (r.failure()?.errorText === 'net::ERR_ABORTED') return;
    fails.push(`${r.url().replace(base, '')} ${r.failure()?.errorText}`);
  });
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const ok = (await page.locator('.cockpit-shell').count()) > 0;
  if (ok) rendered++;
  if (fails.length > 0) loadsWithFailure++;
  failedRequests += fails.length;
  console.log(`load ${i}: rendered=${ok} failed=${fails.length}${fails.length ? ' ' + fails.join(' | ') : ''}`);
  await ctx.close();
}
await browser.close();
console.log(
  `SUMMARY ${base}: loads=${n} rendered=${rendered}/${n} loads_with_a_failed_request=${loadsWithFailure}/${n} ` +
    `failed_requests=${failedRequests}/${totalRequests}`,
);
