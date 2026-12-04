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

async function main() {
  if (!fs.existsSync(path.join(WEB_ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html missing — run "npm run build" before capturing screenshots.');
  }
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  // Capture directly from the mock's scripted autoplay scenario so every number and transition
  // in screenshots/ is 100% reproducible by running `npm run mock`.
  const paceScale = 0.5;
  const { server, closeAll, resetDemoState } = createMockServer({
    autoplay: false,
    paceScale,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 9090;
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
      if (msg.type() === 'error') {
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

    // Start scripted scenario at t=0 right as page loads.
    const t0 = Date.now();
    resetDemoState(true);
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.cockpit-shell');

    const waitUntilScenarioMs = async (scenarioMs: number) => {
      const targetElapsed = Math.round(scenarioMs * paceScale);
      const nowElapsed = Date.now() - t0;
      if (targetElapsed > nowElapsed) {
        await sleep(targetElapsed - nowElapsed);
      }
    };

    // Scenario schedule in mock/server.ts:
    // 0ms: sharing | 4200ms: discovery | 8200ms: discreet | 11800ms: unfollow |
    // 15000ms: noncompliant | 19600ms: crash | 23500ms: guardian_restart | 28800ms: tamper_demo
    const captures: ReadonlyArray<{ atMs: number; file: string }> = [
      { atMs: 2_400, file: '01-sharing.png' },
      { atMs: 5_800, file: '02-ai-discovery.png' },
      { atMs: 9_800, file: '03-discreet-mode.png' },
      { atMs: 13_200, file: '04-unfollow-cutoff.png' },
      { atMs: 16_800, file: '05-noncompliant-refused.png' },
      { atMs: 21_400, file: '06-crash-sos-release.png' },
      { atMs: 25_200, file: '07-guardian-restart.png' },
      { atMs: 30_200, file: '08-ledger-tamper.png' },
    ];

    for (const step of captures) {
      await waitUntilScenarioMs(step.atMs);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, step.file) });
      console.log(`Captured ${step.file}`);
    }

    if (consoleErrors.length > 0) {
      throw new Error(`Console errors encountered:\n${consoleErrors.join('\n')}`);
    }
    if (externalRequests.length > 0) {
      throw new Error(`External requests detected:\n${externalRequests.join('\n')}`);
    }

    console.log('All 8 storyboard screenshots captured at 1920x1080 with 0 console errors.');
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
