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
      if (msg.type() === 'error') consoleErrors.push(msg.text());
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

    // 1. Capture Lampline Phase 1 Driver states (deterministic via §4 API controls)
    resetDemoState(false);
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="driver-view"]');
    await sleep(600);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Sharing.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-sharing.png') });
    console.log('Captured Driver-Sharing.png + 01-sharing.png');

    await postControl(baseUrl, 'discover_demo');
    await sleep(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Discovery.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-ai-discovery.png') });
    console.log('Captured Driver-Discovery.png + 02-ai-discovery.png');

    await postControl(baseUrl, 'unfollow_discreet');
    await sleep(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Discreet.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-discreet-mode.png') });
    console.log('Captured Driver-Discreet.png + 03-discreet-mode.png');

    await postControl(baseUrl, 'unfollow_on');
    await postControl(baseUrl, 'cloud_noncompliant_on');
    await sleep(1600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-unfollow-cutoff.png') });
    console.log('Captured Driver-Unfollow.png + 04-unfollow-cutoff.png');

    // Capture laptop sizes (1440x900 and 1280x800) for Driver-Unfollow
    await page.setViewportSize({ width: 1440, height: 900 });
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow-1440.png') });
    console.log('Captured Driver-Unfollow-1440.png');

    await page.setViewportSize({ width: 1280, height: 800 });
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Unfollow-1280.png') });
    console.log('Captured Driver-Unfollow-1280.png');

    // Return to 1920x1080 and capture D6 Pending state
    await page.setViewportSize({ width: 1920, height: 1080 });
    await sleep(250);
    await page.click('[data-testid="driver-mode-sharing"]');
    await page.waitForSelector('[data-testid="driver-pending-panel"]');
    await sleep(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Pending.png') });
    console.log('Captured Driver-Pending.png');

    // Cancel pending, trigger Crash/SOS
    await page.click('[data-testid="cancel-request-btn"]');
    await sleep(350);
    await postControl(baseUrl, 'crash');
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Driver-Crash.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-crash-sos-release.png') });
    console.log('Captured Driver-Crash.png + 06-crash-sos-release.png');

    // Switch to QNX X-ray via keyboard 'X' on the same moment for X-ray storyboard shots
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'Xray-Unfollow.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-noncompliant-refused.png') });
    console.log('Captured Xray-Unfollow.png + 05-noncompliant-refused.png');

    await postControl(baseUrl, 'kill_guardian');
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-guardian-restart.png') });
    console.log('Captured 07-guardian-restart.png');

    await postControl(baseUrl, 'tamper_demo');
    await sleep(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-ledger-tamper.png') });
    console.log('Captured 08-ledger-tamper.png');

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
