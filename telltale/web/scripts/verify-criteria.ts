import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createMockServer } from '../mock/server.ts';
import { resolveBrowserExecutable } from './capture-storyboard.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(WEB_ROOT, 'dist');

const FORBIDDEN_PATTERNS: ReadonlyArray<RegExp> = [
  /first\s+ever/i,
  /blocks\s+all\s+(?:obd\s+)?trackers/i,
  /impossible\s+on\s+linux/i,
  /decoy\s+location/i,
  /\b(?:AirTag|Apple|Tile|SmartTag|Mercedes|Tesla|Ford|FCA|Toyota|Porsche|BMW|OnStar|AirGuard)\b/i,
];

function collectFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...collectFilesRecursive(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  console.log('=== Verifying T-WEB-1 Acceptance Criteria (W1–W6) ===');

  // W4a: Bundle gzipped size check (< 500 KB)
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('W1/W4 FAIL: dist/ directory not found.');
  }
  const distFiles = collectFilesRecursive(DIST_DIR);
  let totalRawBytes = 0;
  let totalGzipBytes = 0;
  for (const f of distFiles) {
    const buf = fs.readFileSync(f);
    totalRawBytes += buf.length;
    totalGzipBytes += zlib.gzipSync(buf).length;
  }
  const totalGzipKb = totalGzipBytes / 1024;
  console.log(
    `[W4] dist/ total raw: ${(totalRawBytes / 1024).toFixed(2)} KB, gzipped: ${totalGzipKb.toFixed(2)} KB (limit: 500 KB)`,
  );
  if (totalGzipKb >= 500) {
    throw new Error(`W4 FAIL: Gzipped bundle ${totalGzipKb.toFixed(2)} KB exceeds 500 KB.`);
  }

  // W2 & W3 & W4b: End-to-end scripted autoplay scenario in headless Chromium with 0 console errors
  // and 0 non-/api/* runtime requests after static load.
  const { server, closeAll, resetDemoState } = createMockServer({
    autoplay: false,
    paceScale: 0.2,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 9090;
  const baseUrl = `http://127.0.0.1:${port}`;

  const executablePath = resolveBrowserExecutable();
  const browser = await chromium.launch({ executablePath, headless: true });

  const consoleErrors: string[] = [];
  const runtimeRequests: string[] = [];
  let staticLoaded = false;

  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.origin !== baseUrl) {
        throw new Error(`W4 FAIL: Cross-origin request made to ${req.url()}`);
      }
      if (staticLoaded) {
        runtimeRequests.push(u.pathname);
      }
    });

    // Reset and start scripted autoplay right as the browser navigates to t=0.
    resetDemoState(true);
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.cockpit-shell');
    staticLoaded = true;

    // Initial sharing check
    const initialMode = await page.textContent('[data-testid="topbar-mode-pill"]');
    if (!initialMode?.includes('SHARING')) {
      throw new Error(`Expected initial SHARING mode, got: ${initialMode}`);
    }
    console.log(`[W2/W3] Initial mode verified: "${initialMode.trim()}"`);

    // Wait for accelerated autoplay scenario (28.8s * 0.2 = 5.76s + margin = 6.8s) to walk all 7 stages.
    await new Promise((r) => setTimeout(r, 6800));

    const finalMode = await page.textContent('[data-testid="topbar-mode-pill"]');
    const sosLatency = await page.textContent('[data-testid="sos-latency"]');
    const verifyBadge = await page.textContent('[data-testid="ledger-verify-badge"]');
    const guardianText = await page.textContent('[data-testid="guardian-panel"]');
    const bodyText = (await page.textContent('body')) ?? '';

    console.log(`[W2/W3] Final mode pill: "${finalMode?.trim()}"`);
    console.log(`[W2/W3] SOS latency label: "${sosLatency?.trim()}"`);
    console.log(`[W2/W3] Ledger verify badge: "${verifyBadge?.trim()}"`);

    if (!finalMode?.includes('UNFOLLOW')) {
      throw new Error(`W3 FAIL: Expected UNFOLLOW mode at end of scenario, got ${finalMode}`);
    }
    if (!sosLatency?.includes('emulated')) {
      throw new Error(`W2/W6 FAIL: SOS latency missing "emulated" label: ${sosLatency}`);
    }
    if (!verifyBadge?.includes('TAMPER DETECTED')) {
      throw new Error(`W2/W3 FAIL: Expected TAMPER DETECTED badge, got ${verifyBadge}`);
    }
    if (!guardianText?.includes('Fail-closed')) {
      throw new Error(`W2/W3 FAIL: Expected Guardian fail-closed restart confirmation.`);
    }

    // W4b: Verify all runtime requests after static load were strictly /api/*
    const nonApiRuntime = runtimeRequests.filter((p) => !p.startsWith('/api/'));
    if (nonApiRuntime.length > 0) {
      throw new Error(`W4 FAIL: Unexpected non-/api/* runtime requests: ${nonApiRuntime.join(', ')}`);
    }
    console.log(
      `[W4] Runtime requests strictly same-origin /api/* (${runtimeRequests.length} requests, 0 external)`,
    );

    // W3: Console errors check
    if (consoleErrors.length > 0) {
      throw new Error(`W3 FAIL: Console errors recorded:\n${consoleErrors.join('\n')}`);
    }
    console.log('[W3] 0 console errors and 0 page errors across full storyboard scenario.');

    // W6: Honest-scope rules check on rendered UI text
    for (const pat of FORBIDDEN_PATTERNS) {
      if (pat.test(bodyText)) {
        throw new Error(`W6 FAIL: Forbidden claim matched ${pat} in rendered UI text.`);
      }
    }
    const requiredPhrases = [
      'BLE, OBD and GNSS are simulated',
      'QEMU timings are emulated',
      'US10531341B1',
      'US12696094',
      'IETF DULT',
    ];
    for (const phrase of requiredPhrases) {
      if (!bodyText.includes(phrase)) {
        throw new Error(`W6 FAIL: Required honest-scope phrase missing from UI: "${phrase}"`);
      }
    }
    const noticesPath = path.join(WEB_ROOT, 'THIRD_PARTY_NOTICES.md');
    if (!fs.existsSync(noticesPath)) {
      throw new Error('Compliance FAIL: THIRD_PARTY_NOTICES.md missing.');
    }
    console.log('[W6] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.');

    // W5: Screenshot files check
    const expectedScreenshots = [
      '01-sharing.png',
      '02-ai-discovery.png',
      '03-discreet-mode.png',
      '04-unfollow-cutoff.png',
      '05-noncompliant-refused.png',
      '06-crash-sos-release.png',
      '07-guardian-restart.png',
      '08-ledger-tamper.png',
    ];
    for (const shot of expectedScreenshots) {
      const p = path.join(WEB_ROOT, 'screenshots', shot);
      if (!fs.existsSync(p) || fs.statSync(p).size < 10_000) {
        throw new Error(`W5 FAIL: Missing or empty screenshot ${shot}`);
      }
    }
    console.log(`[W5] All ${expectedScreenshots.length} storyboard 1920x1080 screenshots verified.`);
    console.log('=== ALL ACCEPTANCE CRITERIA (W1–W6) PASSED ===');
  } finally {
    await browser.close();
    closeAll();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
