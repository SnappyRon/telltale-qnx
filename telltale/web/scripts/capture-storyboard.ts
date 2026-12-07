import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createMockServer } from '../mock/server.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.resolve(WEB_ROOT, 'screenshots');

export function resolveBrowserExecutable(): string {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates: string[] = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];

  const pwCache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(pwCache)) {
    for (const entry of fs.readdirSync(pwCache).sort().reverse()) {
      if (entry.startsWith('chromium-')) {
        candidates.unshift(
          path.join(
            pwCache,
            entry,
            'chrome-mac-arm64',
            'Google Chrome for Testing.app',
            'Contents',
            'MacOS',
            'Google Chrome for Testing',
          ),
          path.join(
            pwCache,
            entry,
            'chrome-mac',
            'Chromium.app',
            'Contents',
            'MacOS',
            'Chromium',
          ),
        );
      }
    }
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    'No Chromium / Chrome binary found. Set CHROME_PATH to a local Chrome or Chromium executable.',
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function postControl(baseUrl: string, action: string) {
  const res = await fetch(`${baseUrl}/api/control`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telltale-Driver': '1',
      Origin: baseUrl,
    },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) {
    throw new Error(`Control ${action} failed: HTTP ${res.status}`);
  }
}

async function main() {
  if (!fs.existsSync(path.join(WEB_ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html missing — run "npm run build" before capturing screenshots.');
  }
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const paceScale = 0.5;
  const { server, closeAll, resetDemoState } = createMockServer({
    autoplay: false,
    paceScale,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 9095;
  const baseUrl = `http://127.0.0.1:${port}`;

  const executablePath = resolveBrowserExecutable();
  const browser = await chromium.launch({ executablePath, headless: true });

  const consoleErrors: string[] = [];
  const externalRequests: string[] = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      // The referee's 422 for "Try a bad AI answer" is the expected verdict, not a page error.
      if (
        msg.type() === 'error' &&
        !(/status of 422/.test(msg.text()) && /\/api\/insights$/.test(msg.location().url ?? ''))
      ) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith(baseUrl) && !url.startsWith('data:')) {
        externalRequests.push(url);
      }
    });

    // 1. Capture Lampline Driver + X-ray states (deterministic via §4 API controls)
    resetDemoState(false);
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="driver-view"]');
    await sleep(600);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Sharing.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-sharing.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Sharing.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    console.log('Captured Driver-Sharing.png + Xray-Sharing.png + 01-sharing.png');

    await postControl(baseUrl, 'discover_demo');
    await sleep(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Discovery.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-ai-discovery.png') });
    console.log('Captured Driver-Discovery.png + 02-ai-discovery.png');

    // T-WEB-5: insight evidence (Driver), accepted insights + a live rejection (X-ray)
    await page.click('[data-testid="driver-insight-evidence-btn"]');
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Insight-Evidence.png') });
    await page.click('[data-testid="driver-insight-evidence-btn"]');
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-ai-referee"]');
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Insights.png') });
    await page.click('[data-testid="xray-bad-ai-btn"]');
    await page.waitForSelector('[data-testid="xray-rejected-insight"] s[data-testid="rejected-text"]');
    await sleep(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-AiRejected.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    console.log('Captured Driver-Insight-Evidence.png + Xray-Insights.png + Xray-AiRejected.png');

    await postControl(baseUrl, 'unfollow_discreet');
    await sleep(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Discreet.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-discreet-mode.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Discreet.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    console.log('Captured Driver-Discreet.png + Xray-Discreet.png + 03-discreet-mode.png');

    await postControl(baseUrl, 'unfollow_on');
    await sleep(1200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-unfollow-cutoff.png') });

    // Capture clean Xray-Unfollow at 1920, 1440, and 1280 + Driver-Unfollow at 1440 and 1280
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Unfollow.png') });

    // Trigger non-compliant cloud retry storm and capture Xray-Noncompliant (1920x1080)
    await postControl(baseUrl, 'cloud_noncompliant_on');
    await sleep(1900);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Noncompliant.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-noncompliant-refused.png') });
    console.log('Captured Xray-Unfollow.png + Xray-Noncompliant.png + 05-noncompliant-refused.png');

    await page.setViewportSize({ width: 1440, height: 900 });
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Unfollow-1440.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow-1440.png') });

    await page.setViewportSize({ width: 1280, height: 800 });
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow-1280.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Unfollow-1280.png') });
    console.log('Captured Driver/Xray Unfollow at 1920, 1440, and 1280');

    // Return to 1920x1080 Driver and capture D6 Pending in both views
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    await sleep(250);
    await page.click('[data-testid="driver-mode-sharing"]');
    await page.waitForSelector('[data-testid="driver-pending-panel"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Pending.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Pending.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    console.log('Captured Driver-Pending.png + Xray-Pending.png');

    // Cancel pending, capture Tamper (copy), GuardianRestart, and Crash/SOS
    await page.click('[data-testid="cancel-request-btn"]');
    await sleep(350);

    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await postControl(baseUrl, 'tamper_demo');
    await sleep(450);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Tamper.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-ledger-tamper.png') });
    console.log('Captured Xray-Tamper.png + 08-ledger-tamper.png');

    await page.click('button:has-text("Verify Chain")');
    await sleep(350);
    await postControl(baseUrl, 'kill_guardian');
    await sleep(550);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-GuardianRestart.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-guardian-restart.png') });
    console.log('Captured Xray-GuardianRestart.png + 07-guardian-restart.png');

    await postControl(baseUrl, 'crash');
    await sleep(550);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-CrashSOS.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Crash.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-crash-sos-release.png') });
    console.log('Captured Xray-CrashSOS.png + Driver-Crash.png + 06-crash-sos-release.png');

    // T-WEB-5 / G1-C6: OBD unblock held until the in-car confirm (both views)
    await postControl(baseUrl, 'reset_demo');
    await sleep(400);
    await postControl(baseUrl, 'discover_demo');
    await postControl(baseUrl, 'obd_block');
    // Fresh page: the reset was posted outside the UI, so drop client-side moments (restart, verdicts).
    await page.goto(`${baseUrl}/?view=xray`, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(900);
    await page.waitForSelector('[data-testid="xray-unblock-obd-btn"]');
    await page.click('[data-testid="xray-unblock-obd-btn"]');
    await page.waitForSelector('[data-testid="xray-obd-unblock-pending"]');
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-ObdUnblockHeld.png') });
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-obd-unblock-pending"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-ObdUnblockHeld.png') });
    console.log('Captured Xray-ObdUnblockHeld.png + Driver-ObdUnblockHeld.png');

    if (consoleErrors.length > 0) {
      throw new Error(`Console errors encountered:\n${consoleErrors.join('\n')}`);
    }
    if (externalRequests.length > 0) {
      throw new Error(`External requests detected:\n${externalRequests.join('\n')}`);
    }

    console.log('All Phase 1 Driver + storyboard screenshots captured with 0 console errors.');
  } finally {
    await browser.close();
    closeAll();
    server.close();
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
