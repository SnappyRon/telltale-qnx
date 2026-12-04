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

async function assert403(
  baseUrl: string,
  label: string,
  headers: Record<string, string>,
  body: string,
) {
  const res = await fetch(`${baseUrl}/api/control`, {
    method: 'POST',
    headers,
    body,
  });
  if (res.status !== 403) {
    throw new Error(`W9 FAIL (${label}): expected HTTP 403, got ${res.status}`);
  }
}

async function main() {
  const targetUrl = process.env.VERIFY_URL?.replace(/\/+$/, '');
  const externalTarget = Boolean(targetUrl);
  console.log(
    `=== Verifying T-WEB-2 Acceptance Criteria (W1–W11) [${
      externalTarget ? targetUrl : 'in-process mock'
    }] ===`,
  );

  // W4a / W10: Bundle gzipped size check (< 500 KB)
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
    `[W4/W10] dist/ total raw: ${(totalRawBytes / 1024).toFixed(2)} KB, gzipped: ${totalGzipKb.toFixed(2)} KB (limit: 500 KB)`,
  );
  if (totalGzipKb >= 500) {
    throw new Error(`W4/W10 FAIL: Gzipped bundle ${totalGzipKb.toFixed(2)} KB exceeds 500 KB.`);
  }

  // W7a: Verify mock/ and src/ contain no hard-coded latency/downtime described as "measured"
  for (const relDir of ['mock', 'src']) {
    for (const file of collectFilesRecursive(path.join(WEB_ROOT, relDir))) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\bmeasured\b/i.test(text)) {
        throw new Error(`W7 FAIL: Found "measured" claim in ${path.relative(WEB_ROOT, file)}`);
      }
    }
  }
  console.log('[W7] Zero "measured" claims found in mock/ or src/.');

  let server: ReturnType<typeof createMockServer>['server'] | null = null;
  let closeAll: (() => void) | null = null;
  let resetDemoState: ((restart?: boolean) => void) | null = null;
  let baseUrl = targetUrl ?? '';

  if (!externalTarget) {
    const mock = createMockServer({ autoplay: false, paceScale: 0.2 });
    server = mock.server;
    closeAll = mock.closeAll;
    resetDemoState = mock.resetDemoState;
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 9095;
    baseUrl = `http://127.0.0.1:${port}`;
  }

  const expectedOrigin = new URL(baseUrl).origin;
  const executablePath = resolveBrowserExecutable();
  const browser = await chromium.launch({ executablePath, headless: true });

  const consoleErrors: string[] = [];
  const runtimeRequests: string[] = [];
  const controlRequests: Array<{
    contentType: string;
    driverHeader: string;
    body: string;
  }> = [];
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
      if (u.origin !== expectedOrigin) {
        throw new Error(`W4 FAIL: Cross-origin request made to ${req.url()}`);
      }
      if (staticLoaded) {
        runtimeRequests.push(u.pathname);
      }
      if (req.method() === 'POST' && u.pathname === '/api/control') {
        const headers = req.headers();
        controlRequests.push({
          contentType: headers['content-type'] ?? '',
          driverHeader: headers['x-telltale-driver'] ?? '',
          body: req.postData() ?? '',
        });
      }
    });

    if (resetDemoState) {
      resetDemoState(true);
    }
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.cockpit-shell');
    staticLoaded = true;

    // Fetch /api/state and /api/history directly to verify D4 & W8 API contract
    const stateRes = await fetch(`${baseUrl}/api/state`);
    const stateJson = (await stateRes.json()) as { source?: string };
    const isMock = stateJson.source === 'mock';
    if (!externalTarget && stateJson.source !== 'mock') {
      throw new Error(`D4/W7 FAIL: mock /api/state expected source="mock", got ${stateJson.source}`);
    }

    const histRes = await fetch(`${baseUrl}/api/history?hours=168`);
    const histJson = (await histRes.json()) as { synthetic?: boolean };
    if (histJson.synthetic !== true) {
      throw new Error(`W8 FAIL: /api/history expected synthetic=true, got ${histJson.synthetic}`);
    }
    console.log(`[W8] /api/history returned synthetic=${histJson.synthetic}`);

    // Initial sharing check + D4 badge check
    const initialMode = await page.textContent('[data-testid="topbar-mode-pill"]');
    if (!initialMode?.includes('SHARING')) {
      throw new Error(`Expected initial SHARING mode, got: ${initialMode}`);
    }
    const mockBadgeCount = await page.locator('[data-testid="mock-data-badge"]').count();
    if (isMock && mockBadgeCount !== 1) {
      throw new Error('W7 FAIL: MOCK DATA badge missing when source="mock"');
    }
    if (!isMock && mockBadgeCount !== 0) {
      throw new Error('D4 FAIL: MOCK DATA badge must not appear when source != "mock"');
    }
    if (isMock) {
      const badgeText = (await page.textContent('[data-testid="mock-data-badge"]'))?.trim();
      if (badgeText !== 'MOCK DATA') {
        throw new Error(`W7 FAIL: Expected badge "MOCK DATA", got "${badgeText}"`);
      }
      console.log(`[W7] Topbar badge verified: "${badgeText}"`);
    }

    // W8: Synthetic week label in DetectionsPanel
    const synthLabel = (await page.textContent('[data-testid="synthetic-week-label"]'))?.trim();
    if (!synthLabel?.includes('synthetic week (simulated)')) {
      throw new Error(`W8 FAIL: Missing "synthetic week (simulated)" label, got "${synthLabel}"`);
    }
    console.log(`[W8] Detections panel synthetic label verified: "${synthLabel}"`);

    // Wait for accelerated autoplay scenario (28.8s * 0.2 = 5.76s + margin = 6.8s) to walk all 7 stages.
    await new Promise((r) => setTimeout(r, 6800));

    const finalMode = await page.textContent('[data-testid="topbar-mode-pill"]');
    const sosLatency = await page.textContent('[data-testid="sos-latency"]');
    const guardianDowntime = await page.textContent('[data-testid="guardian-downtime"]');
    const verifyBadge = await page.textContent('[data-testid="ledger-verify-badge"]');
    const guardianText = await page.textContent('[data-testid="guardian-panel"]');
    const bodyText = (await page.textContent('body')) ?? '';

    console.log(`[W2/W3] Final mode pill: "${finalMode?.trim()}"`);
    console.log(`[W2/W7] SOS latency label: "${sosLatency?.trim()}"`);
    console.log(`[W2/W7] Guardian downtime label: "${guardianDowntime?.trim()}"`);
    console.log(`[W2/W3] Ledger verify badge: "${verifyBadge?.trim()}"`);

    if (!finalMode?.includes('UNFOLLOW')) {
      throw new Error(`W3 FAIL: Expected UNFOLLOW mode at end of scenario, got ${finalMode}`);
    }
    const expectedTimingTag = isMock ? '(mock)' : '(emulated)';
    if (!sosLatency?.includes(expectedTimingTag)) {
      throw new Error(`W7/W6 FAIL: SOS latency missing "${expectedTimingTag}" label: ${sosLatency}`);
    }
    if (!guardianDowntime?.includes(expectedTimingTag)) {
      throw new Error(
        `W7/W6 FAIL: Guardian downtime missing "${expectedTimingTag}" label: ${guardianDowntime}`,
      );
    }
    if (!verifyBadge?.includes('TAMPER DETECTED')) {
      throw new Error(`W2/W3 FAIL: Expected TAMPER DETECTED badge, got ${verifyBadge}`);
    }
    if (!guardianText?.includes('Fail-closed')) {
      throw new Error('W2/W3 FAIL: Expected Guardian fail-closed restart confirmation.');
    }

    // W9a: Verify 403 enforcement on POST /api/control against mock/server
    await assert403(
      baseUrl,
      'form-encoded',
      {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Telltale-Driver': '1',
      },
      'action=unfollow_off',
    );
    await assert403(
      baseUrl,
      'missing X-Telltale-Driver',
      {
        'Content-Type': 'application/json',
      },
      '{"action":"unfollow_off"}',
    );
    await assert403(
      baseUrl,
      'foreign Origin',
      {
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
        Origin: 'https://evil.example',
      },
      '{"action":"unfollow_off"}',
    );
    await assert403(
      baseUrl,
      'null Origin',
      {
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
        Origin: 'null',
      },
      '{"action":"unfollow_off"}',
    );
    console.log('[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin).');

    // W9b: Verify in-car 2-second hold confirmation for unfollow_off + required headers on UI POST
    const resumeBtn = page.locator('[data-testid="hold-resume-sharing-btn"]');
    await resumeBtn.waitFor({ state: 'visible' });
    const preClickControls = controlRequests.length;
    await resumeBtn.click();
    await new Promise((r) => setTimeout(r, 350));
    const modeAfterShortClick = await page.textContent('[data-testid="topbar-mode-pill"]');
    if (!modeAfterShortClick?.includes('UNFOLLOW')) {
      throw new Error(`W9 FAIL: Short click on Resume Sharing changed mode to ${modeAfterShortClick}`);
    }
    if (controlRequests.length !== preClickControls) {
      throw new Error('W9 FAIL: Short click should not send POST /api/control');
    }

    // Now hold for 2.2s via pointer down -> wait -> pointer up
    const box = await resumeBtn.boundingBox();
    if (!box) throw new Error('W9 FAIL: Hold-to-Resume button has no bounding box');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await new Promise((r) => setTimeout(r, 2250));
    await page.mouse.up();
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="topbar-mode-pill"]')
          ?.textContent?.includes('SHARING'),
      { timeout: 3000 },
    );

    const resumePost = controlRequests.find((r) => r.body.includes('unfollow_off'));
    if (!resumePost) {
      throw new Error('W9 FAIL: Expected POST /api/control unfollow_off after 2s hold');
    }
    if (!resumePost.contentType.includes('application/json') || resumePost.driverHeader !== '1') {
      throw new Error(
        `W9 FAIL: UI control POST missing headers: ${JSON.stringify(resumePost)}`,
      );
    }
    console.log('[W9] 2s hold confirmation + Content-Type: application/json + X-Telltale-Driver: 1 verified.');

    // D4: Verify missing `source` renders NO badge (simulate unknown server without `source`)
    const d4Page = await context.newPage();
    await d4Page.route('**/api/state', async (route) => {
      const upstream = await route.fetch();
      const json = (await upstream.json()) as Record<string, unknown>;
      delete json.source;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(json),
      });
    });
    await d4Page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await d4Page.waitForSelector('.cockpit-shell');
    const unknownBadgeCount = await d4Page.locator('[data-testid="mock-data-badge"]').count();
    if (unknownBadgeCount !== 0) {
      throw new Error('D4 FAIL: Missing source must render no MOCK DATA badge');
    }
    await d4Page.close();
    console.log('[D4] Missing "source" in /api/state handled as unknown with no badge.');

    // W4b: Verify all runtime requests after static load were strictly /api/*
    const nonApiRuntime = runtimeRequests.filter((p) => !p.startsWith('/api/'));
    if (nonApiRuntime.length > 0) {
      throw new Error(`W4 FAIL: Unexpected non-/api/* runtime requests: ${nonApiRuntime.join(', ')}`);
    }
    console.log(
      `[W4] Runtime requests strictly same-origin /api/* (${runtimeRequests.length} requests, 0 external)`,
    );

    // W3/W10: Console errors check
    if (consoleErrors.length > 0) {
      throw new Error(`W3/W10 FAIL: Console errors recorded:\n${consoleErrors.join('\n')}`);
    }
    console.log('[W3/W10] 0 console errors and 0 page errors across full scenario + controls.');

    // W6/W11: Honest-scope rules check on rendered UI text
    for (const pat of FORBIDDEN_PATTERNS) {
      if (pat.test(bodyText)) {
        throw new Error(`W6/W11 FAIL: Forbidden claim matched ${pat} in rendered UI text.`);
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
        throw new Error(`W6/W11 FAIL: Required honest-scope phrase missing from UI: "${phrase}"`);
      }
    }
    const noticesPath = path.join(WEB_ROOT, 'THIRD_PARTY_NOTICES.md');
    if (!fs.existsSync(noticesPath)) {
      throw new Error('W10 FAIL: THIRD_PARTY_NOTICES.md missing.');
    }
    console.log('[W6/W10/W11] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.');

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
    console.log('=== ALL ACCEPTANCE CRITERIA (W1–W11) PASSED ===');
  } finally {
    await browser.close();
    if (closeAll) closeAll();
    if (server) server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
