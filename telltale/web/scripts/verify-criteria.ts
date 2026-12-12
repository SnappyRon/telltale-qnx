import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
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
  // D8: never claim these about the in-car confirm.
  /physical\s+button/i,
  /only\s+the\s+driver/i,
  /coercion/i,
  // CONFIRM-WORKFLOW Errata (Auditor): root (e.g. SSH as root) is trusted and can confirm, so no
  // absolute "nobody can" claims and nothing about root access.
  /no\s+one\s+can/i,
  /impossible\s+to/i,
  /root\s+access/i,
  /phone\s+or\s+the\s+internet/i,
  // DQ-1 W5 (AUD-01, AUD-11, ARCH-07, rulings 5/7/10): unbacked claims stay out of the UI.
  /\bparked\b/i,
  /emergency\s+services/i,
  /\bor\s+phone\b/i,
  /A\/B\s+only/i,
  /\u{1F6E1}/u,
  /first\s+ever/i,
  /blocks\s+all\s+(?:obd\s+)?trackers/i,
  /impossible\s+on\s+linux/i,
  /decoy\s+location/i,
  /no\s+one\s+can\s+track\s+you/i,
  /nobody\s+can\s+track\s+you/i,
  /\b(?:AirTag|Apple|Tile|SmartTag|Mercedes|Tesla|Ford|FCA|Toyota|Porsche|BMW|OnStar|AirGuard)\b/i,
];

const DRIVER_FORBIDDEN_ENGINEERING: ReadonlyArray<RegExp> = [
  /\buid\s*\d+/i,
  /\bpid\s*\d+/i,
  /\bFIFO\b/,
  /\/dev\/[a-z]/,
  /\b[0-9a-f]{32,64}\b/i,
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

async function assertRawHttp403(
  baseUrl: string,
  label: string,
  headers: Record<string, string>,
  body: string,
) {
  const target = new URL(`${baseUrl}/api/control`);
  const status = await new Promise<number>((resolve, reject) => {
    const req = http.request(
      {
        hostname: target.hostname,
        port: Number(target.port),
        path: target.pathname,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': String(Buffer.byteLength(body)),
        },
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
  if (status !== 403) {
    throw new Error(`W9 FAIL (${label}): expected HTTP 403, got ${status}`);
  }
}

// C1/C2 on a live QNX target: locd holds any loosening (including reset_demo's
// return to sharing) until the in-car console (uid 205) confirms. The verifier
// plays the driver in the car by running `ttctl confirm` on the QNX console
// over ssh (tools/qemu/ssh.sh; source tools/qemu/target-b.env first for B).
// It never confirms through HTTP.
async function confirmIfHeld(baseUrl: string): Promise<void> {
  const st = (await (await fetch(`${baseUrl}/api/state`)).json()) as { pending?: { mode?: string } };
  if (st.pending?.mode) {
    const sshScript = path.resolve(WEB_ROOT, '..', '..', 'tools', 'qemu', 'ssh.sh');
    execFileSync(sshScript, ['/data/telltale/ttctl confirm'], { stdio: 'ignore' });
  }
}

async function main() {
  const targetUrl = process.env.VERIFY_URL?.replace(/\/+$/, '');
  const externalTarget = Boolean(targetUrl);
  const w22LiveUrl = process.env.W22_LIVE_URL?.replace(/\/+$/, '');
  console.log(
    `=== Verifying T-WEB-4/T-WEB-5 Acceptance Criteria (W1–W27) [${
      externalTarget ? targetUrl : 'in-process mock'
    }] ===`,
  );

  // W4a / W10 / W18 / M3: Bundle gzipped size check (< 150 KB JS+CSS excluding fonts; < 500 KB total)
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('W1/W4 FAIL: dist/ directory not found.');
  }
  const distFiles = collectFilesRecursive(DIST_DIR);
  let totalRawBytes = 0;
  let totalGzipBytes = 0;
  let appOnlyGzipBytes = 0;
  let fontFileCount = 0;
  for (const f of distFiles) {
    const buf = fs.readFileSync(f);
    const gz = zlib.gzipSync(buf).length;
    totalRawBytes += buf.length;
    totalGzipBytes += gz;
    if (f.endsWith('.woff2')) {
      fontFileCount += 1;
    } else {
      appOnlyGzipBytes += gz;
    }
  }
  const totalGzipKb = totalGzipBytes / 1024;
  const appOnlyGzipKb = appOnlyGzipBytes / 1024;
  console.log(
    `[W4/W10/W18] dist/ total raw: ${(totalRawBytes / 1024).toFixed(2)} KB, total gzipped: ${totalGzipKb.toFixed(2)} KB (limit 500 KB), JS+CSS+HTML gzipped: ${appOnlyGzipKb.toFixed(2)} KB (W18 limit: 150 KB)`,
  );
  if (totalGzipKb >= 500) {
    throw new Error(`W4/W10 FAIL: Total gzipped bundle ${totalGzipKb.toFixed(2)} KB exceeds 500 KB.`);
  }
  if (appOnlyGzipKb >= 150) {
    throw new Error(`W18 FAIL: JS+CSS gzipped ${appOnlyGzipKb.toFixed(2)} KB exceeds 150 KB.`);
  }
  if (fontFileCount !== 5) {
    throw new Error(`M3 FAIL: Expected 5 self-hosted OFL woff2 font files in dist/fonts/, found ${fontFileCount}`);
  }
  // W22: verify single-file build (no separate .js or .css files in dist/)
  const separateBundles = distFiles.filter((f) => f.endsWith('.js') || f.endsWith('.css'));
  if (separateBundles.length > 0) {
    throw new Error(`W22 FAIL: Expected single-file inlined index.html, found separate assets: ${separateBundles.join(', ')}`);
  }
  // DQ W13: the OFL licence text ships with the fonts.
  for (const lic of ['OFL-Barlow.txt', 'OFL-JetBrainsMono.txt']) {
    const licPath = path.join(DIST_DIR, 'fonts', lic);
    if (!fs.existsSync(licPath) || !fs.readFileSync(licPath, 'utf8').includes('SIL OPEN FONT LICENSE Version 1.1')) {
      throw new Error(`W13 FAIL: dist/fonts/${lic} missing or not the OFL 1.1 text`);
    }
  }
  console.log('[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified (OFL licence texts shipped).');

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
  // W24: the referee's 422 for the deliberate bad AI answer is a contract verdict, not a page error.
  // Chromium logs every 4xx as a console error; exactly that one (POST /api/insights -> 422) is
  // counted here instead, and W24 asserts it happened. Every other console error still fails W3.
  let refereeRejection422s = 0;
  // CONFIRM-WORKFLOW W-4: locd's EBUSY reaches the browser as HTTP 500 from /api/control (as on QNX).
  // Only while that one step runs is that exact network log counted (and asserted) instead of failing W3.
  let expectEbusy = false;
  let ebusy500s = 0;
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
        if (
          /status of 422/.test(msg.text()) &&
          /\/api\/insights$/.test(msg.location().url ?? '')
        ) {
          refereeRejection422s += 1;
          return;
        }
        if (expectEbusy && /status of 500/.test(msg.text()) && /\/api\/control$/.test(msg.location().url ?? '')) {
          ebusy500s += 1;
          return;
        }
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.origin !== expectedOrigin) {
        throw new Error(`W4/W18 FAIL: Cross-origin request made to ${req.url()}`);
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
    } else {
      await fetch(`${baseUrl}/api/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telltale-Driver': '1',
          Origin: expectedOrigin,
        },
        body: JSON.stringify({ action: 'reset_demo' }),
      });
      await confirmIfHeld(baseUrl);
    }
    // Live QNX target behind QEMU user-mode port forwarding: under bursts of
    // parallel connections the host-side forwarder resets ~6% of them (the
    // same burst inside the guest: 0/120; see qnx/test/M2_RESULTS.md). A reset
    // of the module script leaves an empty page, so retry the initial load
    // (bounded, and logged), never the assertions themselves.
    for (let attempt = 1; ; ++attempt) {
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      try {
        await page.waitForSelector('[data-testid="driver-view"]', { timeout: externalTarget ? 8000 : 30000 });
        break;
      } catch (e) {
        if (!externalTarget || attempt >= 3) throw e;
        console.log(`[load] attempt ${attempt}: dashboard shell not rendered (transport reset); reloading`);
      }
    }
    staticLoaded = true;

    // Fetch /api/state and /api/history directly to verify D4 & W8 & W12 initial state
    const stateRes = await fetch(`${baseUrl}/api/state`);
    const stateJson = (await stateRes.json()) as {
      source?: string;
      mode?: string;
      proof?: unknown;
    };
    const isMock = stateJson.source === 'mock';
    if (!externalTarget && stateJson.source !== 'mock') {
      throw new Error(`D4/W7 FAIL: mock /api/state expected source="mock", got ${stateJson.source}`);
    }
    if (stateJson.mode === 'sharing' && stateJson.proof !== undefined) {
      throw new Error('W12 FAIL: /api/state must omit "proof" when mode !== "unfollow"');
    }
    const initialProofCount = await page.locator('[data-testid="proof-card"]').count();
    if (stateJson.mode === 'sharing' && initialProofCount !== 0) {
      throw new Error('W12 FAIL: Proof card must not appear in sharing mode');
    }
    console.log('[W12] Proof card and API "proof" absent in sharing mode.');

    const histRes = await fetch(`${baseUrl}/api/history?hours=168`);
    const histJson = (await histRes.json()) as { synthetic?: boolean; records?: { synthetic?: boolean }[] };
    // W8 + D7 amendment (G3a-08): on QNX the top-level flag is computed - true
    // exactly when every returned record comes from the labelled synthetic
    // week. The mock's history is all synthetic, so it must still say true.
    const recs = histJson.records ?? [];
    const allSynthetic = recs.length > 0 && recs.every((r) => r.synthetic !== false);
    if (typeof histJson.synthetic !== 'boolean' || histJson.synthetic !== allSynthetic) {
      throw new Error(
        `W8 FAIL: /api/history synthetic=${histJson.synthetic} but ${recs.filter((r) => r.synthetic === false).length} of ${recs.length} records are live`,
      );
    }
    if (!externalTarget && histJson.synthetic !== true) {
      throw new Error('W8 FAIL: the mock history must be all synthetic (synthetic=true)');
    }
    console.log(`[W8] /api/history returned synthetic=${histJson.synthetic}`);

    // Initial checks: D4 badge, M1/M2 tiles, zero engineering identifiers in Driver view
    const tileMetas = await page.locator('.ll-tile-meta').allTextContents();
    if (tileMetas.length !== 4 || tileMetas.some((t) => t.trim().length < 4)) {
      throw new Error(`M2 FAIL: Expected 4 non-empty Driver tile middle metadata bands, got: ${JSON.stringify(tileMetas)}`);
    }
    const driverText = (await page.textContent('[data-testid="driver-view"]')) ?? '';
    for (const pat of DRIVER_FORBIDDEN_ENGINEERING) {
      if (pat.test(driverText)) {
        throw new Error(`Driver view leaked engineering identifier matching ${pat}`);
      }
    }
    if (!externalTarget) {
      const initialUnfollowLamp = await page.textContent('[data-testid="topbar-mode-pill"]');
      if (!initialUnfollowLamp?.includes('Off')) {
        throw new Error(`Expected initial Unfollow lamp Off, got: ${initialUnfollowLamp}`);
      }
      const initialTrackersLamp = await page.textContent('[data-testid="lamp-trackers"]');
      if (!initialTrackersLamp?.includes('None flagged')) {
        throw new Error(`M1 FAIL: Expected Trackers lamp "None flagged" in calm Sharing, got: ${initialTrackersLamp}`);
      }
      const watchingChipCount = await page.locator('[data-testid="driver-watching-chip"]').count();
      if (watchingChipCount !== 1) {
        throw new Error('M1 FAIL: Expected WATCHING chip for monitoring unknown BLE tag in calm Sharing');
      }
    }
    console.log('[M1/M2] Driver view state, non-hollow tiles, and zero engineering identifiers verified.');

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

    // F-04 / W17 / W20: Verify pixel-identical TopBar geometry across Driver <-> QNX X-ray toggle via 'X' key
    const driverHeaderRect = await page.locator('[data-testid="lampline-topbar"]').boundingBox();
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="xray-view"]');
    const xrayHeaderRect = await page.locator('[data-testid="lampline-topbar"]').boundingBox();
    if (
      !driverHeaderRect ||
      !xrayHeaderRect ||
      Math.round(driverHeaderRect.height) !== 88 ||
      Math.round(driverHeaderRect.height) !== Math.round(xrayHeaderRect.height) ||
      Math.round(driverHeaderRect.x) !== Math.round(xrayHeaderRect.x)
    ) {
      throw new Error(
        `F-04 FAIL: Header geometry shifted on toggle: driver=${JSON.stringify(driverHeaderRect)} xray=${JSON.stringify(xrayHeaderRect)}`,
      );
    }
    const xrayPressed = await page.getAttribute('[data-testid="view-toggle-xray"]', 'aria-pressed');
    if (xrayPressed !== 'true') {
      throw new Error(`W20 FAIL: Expected aria-pressed="true" on QNX X-ray toggle, got ${xrayPressed}`);
    }
    console.log('[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).');

    // W8: Synthetic week label in X-ray history panel (wait briefly for staged bootstrap fetchHistory on QEMU)
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="synthetic-week-label"]')
          ?.textContent?.includes('synthetic week (simulated)'),
      { timeout: 6000 },
    );
    const synthLabel = (await page.textContent('[data-testid="synthetic-week-label"]'))?.trim();
    if (!synthLabel?.includes('synthetic week (simulated)')) {
      throw new Error(`W8 FAIL: Missing "synthetic week (simulated)" label, got "${synthLabel}"`);
    }
    console.log(`[W8] Detections panel synthetic label verified: "${synthLabel}"`);

    if (externalTarget) {
      for (const act of [
        'unfollow_discreet',
        'unfollow_on',
        'cloud_noncompliant_on',
        'crash',
        'kill_guardian',
        'tamper_demo',
      ]) {
        await fetch(`${baseUrl}/api/control`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Telltale-Driver': '1',
            Origin: expectedOrigin,
          },
          body: JSON.stringify({ action: act }),
        });
        await new Promise((r) => setTimeout(r, 900));
      }
      await new Promise((r) => setTimeout(r, 1200));
    } else {
      // Wait for accelerated autoplay scenario (28.8s * 0.2 = 5.76s + margin = 6.8s) to walk all 7 stages.
      await new Promise((r) => setTimeout(r, 6800));
    }

    const finalMode = await page.textContent('[data-testid="topbar-mode-pill"]');
    const sosLatency = await page.textContent('[data-testid="sos-latency"]');
    const sosE2eLatency = await page.textContent('[data-testid="sos-e2e-latency"]');
    const guardianDowntime = await page.textContent('[data-testid="guardian-downtime"]');
    const verifyBadge = await page.textContent('[data-testid="ledger-verify-badge"]');
    const guardianText = await page.textContent('[data-testid="guardian-panel"]');
    const bodyText = (await page.textContent('body')) ?? '';

    console.log(`[W2/W3] Final Unfollow lamp: "${finalMode?.trim()}"`);
    console.log(`[W2/W7/W13] SOS guardian latency label: "${sosLatency?.trim()}"`);
    console.log(`[D3/W13] SOS e2e latency label: "${sosE2eLatency?.trim()}"`);
    console.log(`[W2/W7] Guardian downtime label: "${guardianDowntime?.trim()}"`);
    console.log(`[W2/W3] Ledger verify badge: "${verifyBadge?.trim()}"`);

    if (!finalMode?.includes('On')) {
      throw new Error(`W3 FAIL: Expected UNFOLLOW On at end of scenario, got ${finalMode}`);
    }
    const expectedTimingTag = isMock ? '(mock)' : '(emulated)';
    if (!sosLatency?.includes(expectedTimingTag)) {
      throw new Error(`W7/W6 FAIL: SOS latency missing "${expectedTimingTag}" label: ${sosLatency}`);
    }
    if (!sosE2eLatency?.includes(expectedTimingTag)) {
      throw new Error(
        `W13 FAIL: SOS e2e latency missing "${expectedTimingTag}" label: ${sosE2eLatency}`,
      );
    }
    if (!guardianDowntime?.includes(expectedTimingTag)) {
      throw new Error(
        `W7/W6 FAIL: Guardian downtime missing "${expectedTimingTag}" label: ${guardianDowntime}`,
      );
    }
    if (!verifyBadge || !/Copy: edit caught at #\d+/.test(verifyBadge)) {
      throw new Error(`W2/W3/F-12 FAIL: Expected copy-test badge "Copy: edit caught at #<n>", got ${verifyBadge}`);
    }
    if (!guardianText?.includes('Fail-closed')) {
      throw new Error('W2/W3 FAIL: Expected Guardian fail-closed restart confirmation.');
    }

    // F-12 / W12: Verify ProofCard in unfollow (copy-test keeps live log verified & Receipts lamp unlit; re-verify clears copy-test)
    const proofCard = page.locator('[data-testid="proof-card"]');
    await proofCard.waitFor({ state: 'visible' });
    const receiptsLamp = (await page.textContent('[data-testid="lamp-receipts"]'))?.trim();
    if (!receiptsLamp?.includes('Verified')) {
      throw new Error(`F-12 FAIL: Copy-test tamper must keep topbar Receipts lamp Verified, got: ${receiptsLamp}`);
    }
    console.log(`[F-12/W12] Copy-test caught while live Receipts lamp stayed Verified.`);

    // Re-verify intact chain and check live API numbers match ProofCard (bracketed for live refusal rate)
    await page.click('button:has-text("Verify Chain")');
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="ledger-verify-badge"]')
          ?.textContent?.includes('Chain verified'),
      { timeout: 3000 },
    );
    const unfollowState = (await (await fetch(`${baseUrl}/api/state`)).json()) as {
      proof?: {
        since_seq: number;
        since_ts_ms: number;
        refused: number;
        cloud_disclosures: number;
        verified: boolean;
      };
    };
    if (!unfollowState.proof || !unfollowState.proof.verified || unfollowState.proof.cloud_disclosures !== 0) {
      throw new Error(`W12 FAIL: Unexpected /api/state proof: ${JSON.stringify(unfollowState.proof)}`);
    }
    type ProofNow = { proof?: { refused: number; cloud_disclosures: number } };
    let lastSample = '';
    let matched = false;
    let statePolls = 0;
    const countPoll = (r: { url(): string }) => {
      if (r.url().endsWith('/api/state')) statePolls++;
    };
    page.on('response', countPoll);
    for (let attempt = 0; attempt < 4 && !matched; ++attempt) {
      await new Promise((r) => setTimeout(r, 1600));
      const before = (await (await fetch(`${baseUrl}/api/state`)).json()) as ProofNow;
      const domRefused = Number(await page.textContent('[data-testid="proof-refused-count"]'));
      const domCloud = Number(await page.textContent('[data-testid="proof-cloud-disclosures"]'));
      const after = (await (await fetch(`${baseUrl}/api/state`)).json()) as ProofNow;
      lastSample = `DOM(refused=${domRefused}, cloud=${domCloud}) vs API before=${JSON.stringify(before.proof)} after=${JSON.stringify(after.proof)}; page state polls so far=${statePolls}`;
      if (before.proof && after.proof) {
        const lo = Math.min(before.proof.refused, after.proof.refused) - 10;
        const hi = Math.max(before.proof.refused, after.proof.refused);
        matched = domRefused >= lo && domRefused <= hi && domCloud === after.proof.cloud_disclosures;
      }
    }
    page.off('response', countPoll);
    if (!matched) {
      throw new Error(`W12 FAIL: ProofCard mismatch ${lastSample}`);
    }
    console.log(`[W12] Proof card intact verified ✓ (${lastSample})`);

    // W9a / N1: Verify 403 enforcement on POST /api/control against mock/server (incl. missing Origin per N1)
    await assertRawHttp403(
      baseUrl,
      'missing Origin (N1)',
      {
        Host: new URL(baseUrl).host,
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
      },
      '{"action":"unfollow_off"}',
    );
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
    await assertRawHttp403(
      baseUrl,
      'spoofed Host without Origin',
      {
        Host: 'attacker.example',
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
      },
      '{"action":"unfollow_off"}',
    );
    await assertRawHttp403(
      baseUrl,
      'spoofed Host with matching spoofed Origin',
      {
        Host: 'attacker.example',
        Origin: 'http://attacker.example',
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
      },
      '{"action":"unfollow_off"}',
    );
    await assertRawHttp403(
      baseUrl,
      'missing X-Telltale-Driver without Origin',
      {
        Host: new URL(baseUrl).host,
        'Content-Type': 'application/json',
      },
      '{"action":"unfollow_off"}',
    );
    console.log(
      '[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).',
    );

    // W17 / D6: Switch back to Driver view via 'X' and verify D6 pending loosening + cancel_request
    await page.keyboard.press('x');
    await page.waitForSelector('[data-testid="driver-view"]');
    await page.click('[data-testid="driver-mode-sharing"]');
    await page.waitForSelector('[data-testid="driver-pending-panel"]');
    // D8: pending wording (sub-line, body, demo note) and the Screen toggle label.
    const pendText = (await page.textContent('[data-testid="driver-view"]')) ?? '';
    for (const want of [
      'Turning tracking back on waits for confirmation on the in-car control. This screen can only send the request.',
      'Confirm on the in-car control to resume.',
      'Demo: the QNX console stands in for the in-car control.',
    ]) {
      if (!pendText.includes(want)) throw new Error(`D8 FAIL: pending UI lacks "${want}"`);
    }
    const toggleLabel = ((await page.textContent('[data-testid="view-toggle-driver"]')) ?? '').trim();
    if (toggleLabel !== 'Screen') throw new Error(`D8 FAIL: view toggle must read "Screen", got "${toggleLabel}"`);
    const footNote = ((await page.textContent('[data-testid="screen-footer-note"]')) ?? '').replace(/\s+/g, ' ');
    if (!footNote.includes("the car's centre display (simulated in a browser)")) {
      throw new Error(`D8 FAIL: footer note missing, got "${footNote}"`);
    }
    if ((await page.getAttribute('[data-testid="driver-mode-sharing"]', 'title')) !== 'Needs the in-car control') {
      throw new Error('D8 FAIL: loosening mode button must carry the "Needs the in-car control" tooltip');
    }
    console.log('[D8] Screen toggle + footer note; pending sub-line, body and demo note; in-car tooltip verified.');
    const pendDescribedBy = await page.getAttribute('[data-testid="driver-mode-sharing"]', 'aria-describedby');
    if (pendDescribedBy !== 'pend-h') {
      throw new Error(`D6/W20 FAIL: Expected aria-describedby="pend-h" on requested segment, got ${pendDescribedBy}`);
    }
    const pendingModeLamp = await page.textContent('[data-testid="topbar-mode-pill"]');
    if (!pendingModeLamp?.includes('On')) {
      throw new Error(`D6 FAIL: Mode must remain Unfollow while loosening is pending, got ${pendingModeLamp}`);
    }
    await page.click('[data-testid="cancel-request-btn"]');
    await page.waitForSelector('[data-testid="driver-pending-panel"]', { state: 'detached' });

    if (externalTarget) {
      // Also verify real in-car console confirmation via ttctl (uid 205) on live QNX:
      await page.click('[data-testid="driver-mode-sharing"]');
      await page.waitForSelector('[data-testid="driver-pending-panel"]');
      await confirmIfHeld(baseUrl);
      await page.waitForFunction(
        () =>
          document
            .querySelector('[data-testid="topbar-mode-pill"]')
            ?.textContent?.includes('Off'),
        { timeout: 4000 },
      );
      const proofAfterConfirm = await page.locator('[data-testid="proof-card"]').count();
      if (proofAfterConfirm !== 0) {
        throw new Error('W12/C1 FAIL: Proof card must disappear after in-car console confirms Sharing');
      }
      console.log('[C1/D6/W12] Live in-car console confirm (ttctl uid 205) -> Sharing + Proof card hidden verified.');
    }

    const resumePost = controlRequests.find((r) => r.body.includes('unfollow_off'));
    const cancelPost = controlRequests.find((r) => r.body.includes('cancel_request'));
    if (!resumePost || !cancelPost) {
      throw new Error('D6/W17 FAIL: Expected POST /api/control unfollow_off and cancel_request');
    }
    if (!resumePost.contentType.includes('application/json') || resumePost.driverHeader !== '1') {
      throw new Error(`W9 FAIL: UI control POST missing headers: ${JSON.stringify(resumePost)}`);
    }
    console.log('[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.');

    // D4 & W13: Verify missing `source` renders NO badge, and QNX source + missing `e2e_latency_us`
    // renders `(emulated)` gracefully with zero errors.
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

    const qnxProbePage = await context.newPage();
    await qnxProbePage.route('**/api/state', async (route) => {
      const upstream = await route.fetch();
      const json = (await upstream.json()) as Record<string, unknown>;
      json.source = 'qnx';
      json.sos_released = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(json),
      });
    });
    await qnxProbePage.route('**/api/events', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        body: 'id: 9001\nevent: crash\ndata: {"latency_us":42,"ts_ms":1796382533470}\n\n',
      });
    });
    await qnxProbePage.goto(`${baseUrl}/?view=xray`, { waitUntil: 'domcontentloaded' });
    await qnxProbePage.waitForSelector('[data-testid="sos-latency"]');
    const qnxBadgeCount = await qnxProbePage.locator('[data-testid="mock-data-badge"]').count();
    const qnxSosText = (await qnxProbePage.textContent('[data-testid="sos-latency"]'))?.trim();
    const qnxE2eCount = await qnxProbePage.locator('[data-testid="sos-e2e-latency"]').count();
    if (qnxBadgeCount !== 0) {
      throw new Error('D4 FAIL: source="qnx" must render no MOCK DATA badge');
    }
    if (qnxSosText !== '42 µs (emulated)') {
      throw new Error(`W13 FAIL: Expected "42 µs (emulated)", got "${qnxSosText}"`);
    }
    if (qnxE2eCount !== 0) {
      throw new Error('W13 FAIL: Missing e2e_latency_us should not render an e2e timing row');
    }
    await qnxProbePage.close();
    console.log('[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.');

    // ===================== T-WEB-5: W23–W27 (D7: QNX referees the AI) + R3-05 =====================
    {
      const apiHeaders = {
        'Content-Type': 'application/json',
        'X-Telltale-Driver': '1',
        Origin: expectedOrigin,
      };
      type ApiInsight = {
        id: string;
        source: 'ai' | 'rules';
        facts: string;
        text: string;
        ts_ms: number;
        synthetic: boolean;
        evidence: string;
        chain_head?: number;
        receipts?: string;
      };
      type ApiFact = { id: string; count?: number; trips?: number; requests?: number; synthetic?: boolean };
      const getJson = async <T,>(p: string): Promise<T> => (await (await fetch(`${baseUrl}${p}`)).json()) as T;

      // The discovery moment: the mock's harness helper, or on QNX the console seed (uid 0; never HTTP).
      if (!externalTarget) {
        resetDemoState?.(false);
        await fetch(`${baseUrl}/api/control`, {
          method: 'POST',
          headers: apiHeaders,
          body: JSON.stringify({ action: 'discover_demo' }),
        });
      } else {
        const f0 = await getJson<{ facts: ApiFact[] }>('/api/facts');
        if (!f0.facts.some((f) => f.id === 'F1')) {
          const sshScript = path.resolve(WEB_ROOT, '..', '..', 'tools', 'qemu', 'ssh.sh');
          execFileSync(sshScript, ['/data/telltale/ttctl seed-week 4'], { stdio: 'ignore' });
        }
      }
      // Document loads are not runtime requests (same rule as the initial load).
      staticLoaded = false;
      await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
      await page.waitForSelector('[data-testid="driver-view"]');
      await page.waitForTimeout(300);
      staticLoaded = true;

      // ---- W23: Driver insight card in plain words with the right source label ----
      await page.waitForSelector('[data-testid="driver-insight-card"]', { timeout: externalTarget ? 15000 : 8000 });
      const insights = (await getJson<{ insights: ApiInsight[] }>('/api/insights')).insights;
      const facts = (await getJson<{ facts: ApiFact[] }>('/api/facts')).facts;
      const shownSource = await page.getAttribute('[data-testid="driver-insight-card"]', 'data-source');
      const shownLabel = ((await page.textContent('[data-testid="driver-insight-source"]')) ?? '').trim();
      const shownText = ((await page.textContent('[data-testid="driver-insight-text"]')) ?? '').trim();
      const expectedLabel = shownSource === 'ai' ? 'Explained by AI · checked by your car' : 'Rule-based summary';
      if (shownLabel !== expectedLabel) {
        throw new Error(`W23 FAIL: Driver insight source label "${shownLabel}" (source ${shownSource}), expected "${expectedLabel}"`);
      }
      const match = insights.find((i) => i.source === shownSource && i.text.endsWith(shownText));
      if (!match) {
        throw new Error(`W23 FAIL: Driver insight text is not an accepted /api/insights text: "${shownText}"`);
      }
      if (match.synthetic) {
        const syn = ((await page.textContent('[data-testid="insight-synthetic-label"]')) ?? '').trim();
        if (syn !== 'synthetic demo week') {
          throw new Error(`W23 FAIL: synthetic insight must show "synthetic demo week", got "${syn}"`);
        }
      }
      await page.click('[data-testid="driver-insight-evidence-btn"]');
      const evidence = (await page.textContent('[data-testid="driver-insight-evidence"]')) ?? '';
      const range = /^#(\d+)-#(\d+)$/.exec(match.receipts ?? '');
      if (range && !evidence.includes(`#${range[1]} to #${range[2]}`)) {
        throw new Error(`W23 FAIL: "Show evidence" must show the receipt range ${match.receipts}, got "${evidence}"`);
      }
      const driverTextAll = (await page.textContent('[data-testid="driver-view"]')) ?? '';
      for (const pat of DRIVER_FORBIDDEN_ENGINEERING) {
        if (pat.test(driverTextAll)) {
          throw new Error(`W23 FAIL: Driver view (with insights) leaked an engineering identifier matching ${pat}`);
        }
      }
      // G3a-10: on-screen counts come from /api/facts (never counted in the browser).
      const f1 = facts.find((f) => f.id === 'F1');
      const f2 = facts.find((f) => f.id === 'F2');
      if (f2?.trips !== undefined && !driverTextAll.includes(`${f2.trips} trips`)) {
        throw new Error(`W23/G3a-10 FAIL: Driver tracker count must be F2.trips=${f2.trips} from /api/facts`);
      }
      console.log(`[W23] Driver insight ${match.id} (${shownSource}) "${expectedLabel}"${match.synthetic ? ' + synthetic demo week' : ''}; evidence ${match.receipts || '(counter)'}; 0 engineering identifiers.`);

      // ---- W23/W25: X-ray shows accepted insights with provenance ----
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="xray-ai-referee"]');
      const referee = ((await page.textContent('[data-testid="referee-wording"]')) ?? '').trim();
      if (referee !== "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.") {
        throw new Error(`W23 FAIL: X-ray referee wording must be the approved line, got "${referee}"`);
      }
      if (/verifies the AI|verified the AI's claims|verifies .*claims/i.test(await page.textContent('body') ?? '')) {
        throw new Error('W23 FAIL: forbidden wording ("QNX verifies the AI\'s claims") on screen');
      }
      const rows = page.locator('[data-testid="xray-insight-row"]');
      const rowCount = await rows.count();
      const wantRows = Math.min(insights.length, 4);
      if (rowCount !== wantRows) {
        throw new Error(`W25 FAIL: expected ${wantRows} accepted insight rows, got ${rowCount}`);
      }
      for (let i = 0; i < rowCount; i++) {
        const id = await rows.nth(i).getAttribute('data-insight-id');
        const ins = insights.find((x) => x.id === id);
        if (!ins) throw new Error(`W25 FAIL: row ${id} is not in /api/insights`);
        const prov = ((await rows.nth(i).locator('[data-testid="insight-provenance"]').textContent()) ?? '').trim();
        const factIds = ins.facts.split(',').join('+');
        if (!prov.includes(factIds)) throw new Error(`W25 FAIL: ${id} provenance "${prov}" lacks fact ids ${factIds}`);
        if (ins.receipts && !prov.includes(ins.receipts.replace('-', '–'))) {
          throw new Error(`W25 FAIL: ${id} provenance "${prov}" lacks receipt range ${ins.receipts}`);
        }
        if (typeof ins.chain_head === 'number' && !prov.includes(`head ${ins.chain_head}`)) {
          throw new Error(`W25 FAIL: ${id} provenance "${prov}" lacks chain head ${ins.chain_head}`);
        }
      }
      if (f1 && !((await page.textContent('[data-testid="fact-F1"]')) ?? '').includes(`${f1.count} receipts`)) {
        throw new Error('W25/G3a-10 FAIL: X-ray F1 count must come from /api/facts');
      }
      console.log(`[W25] ${rowCount}/${insights.length} accepted insights shown in the X-ray, each with fact ids, receipt range and chain head.`);

      // ---- W24: a rejected insight appears live with the referee's reasons ----
      const badRespP = page.waitForResponse(
        (r) => r.url().endsWith('/api/insights') && r.request().method() === 'POST',
      );
      await page.click('[data-testid="xray-bad-ai-btn"]');
      const badResp = await badRespP;
      const badBody = (await badResp.json()) as { accepted: boolean; reasons?: string[] };
      if (badResp.status() !== 422 || badBody.accepted !== false || !badBody.reasons?.length) {
        throw new Error(`W24 FAIL: bad AI answer must get 422 {accepted:false, reasons}, got ${badResp.status()} ${JSON.stringify(badBody)}`);
      }
      if (!badBody.reasons.some((r) => /^number '52' is not from a fact/.test(r))) {
        throw new Error(`W24 FAIL: expected the referee's number reason, got ${JSON.stringify(badBody.reasons)}`);
      }
      await page.waitForSelector('[data-testid="xray-rejected-insight"] s[data-testid="rejected-text"]');
      const struck = ((await page.textContent('[data-testid="rejected-text"]')) ?? '').trim();
      if (struck !== 'Your car was checked 52 times overnight, on four nights.') {
        throw new Error(`W24 FAIL: struck-through rejected text mismatch: "${struck}"`);
      }
      const uiReasons = (await page.locator('[data-testid="rejected-reason"]').allTextContents()).map((t) => t.replace(/^✕\s*/, '').trim());
      if (JSON.stringify(uiReasons) !== JSON.stringify(badBody.reasons)) {
        throw new Error(`W24 FAIL: UI reasons ${JSON.stringify(uiReasons)} != referee reasons ${JSON.stringify(badBody.reasons)}`);
      }
      // Visual r1 F-1: every referee reason (and the struck text) is fully readable at 1920x1080.
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('[data-testid="rejected-reason"], [data-testid="rejected-text"]')]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis')
          .map((e) => e.textContent),
      );
      if (clipped.length > 0) {
        throw new Error(`W24/F-1 FAIL: referee reasons truncated at 1920: ${JSON.stringify(clipped)}`);
      }
      const afterInsights = (await getJson<{ insights: ApiInsight[] }>('/api/insights')).insights;
      if (afterInsights.some((i) => i.text.includes('52'))) {
        throw new Error('W24 FAIL: the rejected answer must never appear in /api/insights');
      }
      if (refereeRejection422s < 1) {
        throw new Error('W24 FAIL: expected the 422 network verdict for the bad AI answer');
      }
      console.log(`[W24] Rejected live: "${struck}" struck through with ${uiReasons.length} referee reasons (${uiReasons.join(' | ')}); none truncated (F-1).`);

      // ---- R3-05: insight and reason strings render as text, never as HTML ----
      const markup = 'Check <b>x</b> and <a href="#">y</a> stay text.';
      await page.route('**/api/insights', async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const up = await route.fetch();
        const json = (await up.json()) as { insights: ApiInsight[] };
        json.insights.push({ ...json.insights.find((i) => i.facts.includes('F1'))!, id: 'I999', source: 'ai', text: markup, ts_ms: Date.now() + 60_000 });
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(json) });
      });
      staticLoaded = false;
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('[data-testid="driver-view"]');
      await page.waitForTimeout(300);
      staticLoaded = true;
      await page.waitForFunction(() => document.querySelector('[data-testid="driver-insight-text"]')?.textContent?.includes('<b>x</b>'), undefined, { timeout: 8000 });
      const driverEls = await page.locator('[data-testid="driver-insight-card"] b, [data-testid="driver-insight-card"] a').count();
      if (driverEls !== 0) throw new Error('R3-05 FAIL: Driver insight rendered markup as HTML');
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="xray-insight-row"][data-insight-id="I999"]', { timeout: 8000 });
      const rowText = (await page.locator('[data-testid="xray-insight-row"][data-insight-id="I999"] .ll-ai-text').textContent()) ?? '';
      const injectedEls = await page.locator('[data-testid="xray-accepted-insights"] b, [data-testid="xray-accepted-insights"] a').count();
      if (!rowText.includes('<b>x</b>') || injectedEls !== 0) {
        throw new Error(`R3-05 FAIL: X-ray must show the literal markup (got "${rowText}", ${injectedEls} injected elements)`);
      }
      await page.unroute('**/api/insights');
      const srcFiles = collectFilesRecursive(path.join(WEB_ROOT, 'src'));
      for (const f of srcFiles) {
        if (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(fs.readFileSync(f, 'utf8'))) {
          throw new Error(`R3-05 FAIL: ${path.relative(WEB_ROOT, f)} uses innerHTML`);
        }
      }
      console.log('[R3-05] "<b>x</b>" insight text shown literally in X-ray and Driver; 0 elements injected; no innerHTML in src/.');

      // ---- W26: OBD unblock is held until the in-car confirm (G1-C6) ----
      await page.waitForSelector('[data-testid="xray-view"]');
      const blockBtn = page.locator('[data-testid="xray-block-obd-btn"]');
      if ((await blockBtn.count()) > 0) {
        await blockBtn.first().click();
      }
      await page.waitForSelector('[data-testid="xray-unblock-obd-btn"]', { timeout: 8000 });
      const unblockRespP = page.waitForResponse((r) => r.url().endsWith('/api/control') && (r.request().postData() ?? '').includes('obd_unblock'));
      await page.click('[data-testid="xray-unblock-obd-btn"]');
      const unblockBody = (await (await unblockRespP).json()) as { ok: boolean; pending?: boolean };
      if (!unblockBody.ok || unblockBody.pending !== true) {
        throw new Error(`W26 FAIL: obd_unblock must answer {ok:true,pending:true}, got ${JSON.stringify(unblockBody)}`);
      }
      await page.waitForSelector('[data-testid="xray-obd-unblock-pending"]', { timeout: 6000 });
      const stAfter = await getJson<{ obd: Array<{ uid: number; status: string }> }>('/api/state');
      if (!stAfter.obd.some((d) => d.uid === 271 && d.status === 'blocked')) {
        throw new Error('W26 FAIL: the device must stay blocked while the unblock is held');
      }
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="driver-obd-unblock-pending"]', { timeout: 6000 });
      const driverPend = ((await page.textContent('[data-testid="driver-obd-unblock-pending"]')) ?? '').trim();
      // D8 wording: same rule and words as the mode loosening.
      for (const want of [
        'Unblock requested',
        'Unblocking the port device waits for confirmation on the in-car control.',
        'This screen can only send the request; until then it stays blocked.',
        'Demo: the QNX console stands in for the in-car control.',
      ]) {
        if (!driverPend.includes(want)) throw new Error(`W26/D8 FAIL: Driver OBD pending text lacks "${want}": "${driverPend}"`);
      }
      console.log('[W26] OBD unblock held: {ok,pending}; device stays blocked; X-ray "held in locd" + Screen "Unblock requested · … waits for confirmation on the in-car control" (D8).');

      if (!externalTarget) {
        resetDemoState?.(false);
      }
    }

    // ============ CONFIRM-WORKFLOW (Deputy): M-1 mock car console, W-3 expiry, W-4 EBUSY, W-5 restart ============
    if (externalTarget) {
      // Guard: the real tt_httpd has no /mock/* routes (the mock car console exists only in the mock).
      const mockPost = await fetch(`${baseUrl}/mock/in-car-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: expectedOrigin },
        body: JSON.stringify({ uid: 205 }),
      });
      if (mockPost.status !== 404) {
        throw new Error(`M-1 FAIL: QNX tt_httpd must answer 404 for POST /mock/in-car-confirm, got ${mockPost.status}`);
      }
      console.log('[M-1] Live target answers 404 for /mock/in-car-confirm (no mock routes on QNX).');
    } else {
      const h = { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: expectedOrigin };
      const ctl = (action: string) =>
        fetch(`${baseUrl}/api/control`, { method: 'POST', headers: h, body: JSON.stringify({ action }) });
      const stateNow = async () => (await (await fetch(`${baseUrl}/api/state`)).json()) as { mode: string; pending?: unknown };
      resetDemoState?.(false);
      staticLoaded = false;
      await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
      await page.waitForSelector('[data-testid="driver-view"]');
      await page.waitForTimeout(300);
      staticLoaded = true;
      if ((await page.locator('[data-testid="mock-console-strip"]').count()) !== 0) {
        throw new Error('M-1 FAIL: the mock car console must not show while nothing is held');
      }
      // M-1: request -> wrong uid refused -> in-car confirm -> switch.
      await ctl('unfollow_on');
      await page.waitForFunction(() => document.querySelector('[data-testid="topbar-mode-pill"]')?.textContent?.includes('On'), undefined, { timeout: 6000 });
      await page.click('[data-testid="driver-mode-sharing"]');
      await page.waitForSelector('[data-testid="driver-pending-panel"]');
      await page.waitForSelector('[data-testid="mock-console-strip"]');
      const strip = ((await page.textContent('[data-testid="mock-console-strip"]')) ?? '').replace(/\s+/g, ' ');
      if (!strip.includes('MOCK') || !strip.includes('ttctl confirm') || !strip.includes('Not QNX')) {
        throw new Error(`M-1 FAIL: the mock console must be labelled MOCK / not QNX: "${strip}"`);
      }
      // DQ X8: the mock-only line lives in the mock console strip, never in the pending panel.
      const pendingPanel = (await page.textContent('[data-testid="driver-pending-panel"]')) ?? '';
      if (!strip.includes('Mock data: no QNX console is connected.') || pendingPanel.includes('Mock data')) {
        throw new Error(`M-1/X8 FAIL: "Mock data: no QNX console is connected." must be in the mock strip only: "${strip}"`);
      }
      await page.click('[data-testid="mock-wrong-confirm-btn"]');
      await page.waitForSelector('[data-testid="mock-console-result"]');
      const wrong = (await page.textContent('[data-testid="mock-console-result"]')) ?? '';
      if (!/Refused/.test(wrong) || !/uid 200/.test(wrong) || !(await stateNow()).pending) {
        throw new Error(`M-1 FAIL: a uid-200 confirm must be refused and leave the request held: "${wrong}"`);
      }
      const led1 = (await (await fetch(`${baseUrl}/api/ledger`)).json()) as { entries: Array<{ client: string; precision: string }> };
      if (!led1.entries.some((e) => e.client === 'uid-200' && e.precision === 'confirm-refused')) {
        throw new Error('M-1 FAIL: the refused confirm must be signed (uid-200|confirm-refused), as locd does');
      }
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="xray-confirm-refused"]', { timeout: 6000 });
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="driver-view"]');
      await page.click('[data-testid="mock-confirm-btn"]');
      await page.waitForSelector('[data-testid="driver-pending-panel"]', { state: 'detached', timeout: 6000 });
      const afterConfirm = await stateNow();
      const led2 = (await (await fetch(`${baseUrl}/api/ledger`)).json()) as { entries: Array<{ client: string; precision: string }> };
      if (afterConfirm.mode !== 'sharing' || !led2.entries.some((e) => e.client === 'in-car' && e.precision === 'mode-confirm')) {
        throw new Error(`M-1 FAIL: the in-car confirm must switch to sharing with an in-car|mode-confirm receipt (mode=${afterConfirm.mode})`);
      }
      console.log('[M-1] Mock car console (MOCK, not QNX): uid 200 refused + signed + X-ray EACCES chip; uid 205 confirm -> Sharing + in-car|mode-confirm.');

      // W-5: a guardian restart drops a held request; the pending panel clears.
      await ctl('unfollow_on');
      await page.waitForFunction(() => document.querySelector('[data-testid="topbar-mode-pill"]')?.textContent?.includes('On'), undefined, { timeout: 6000 });
      await page.click('[data-testid="driver-mode-sharing"]');
      await page.waitForSelector('[data-testid="driver-pending-panel"]');
      await ctl('kill_guardian');
      await page.waitForSelector('[data-testid="driver-pending-panel"]', { state: 'detached', timeout: 6000 });
      if ((await stateNow()).pending) throw new Error('W-5 FAIL: the restarted guardian must not keep a held request');
      console.log('[W-5] Guardian restart: the held mode request ended (expired, as locd signs it); the pending panel cleared; mode restored (unfollow).');

      // W-4: one held request at a time. A mode request is held; then the OBD unblock -> EBUSY -> calm notice.
      await ctl('discover_demo');
      await ctl('obd_block');
      await ctl('unfollow_on');
      await page.waitForFunction(() => document.querySelector('[data-testid="topbar-mode-pill"]')?.textContent?.includes('On'), undefined, { timeout: 6000 });
      await page.click('[data-testid="driver-mode-sharing"]');
      await page.waitForSelector('[data-testid="driver-pending-panel"]');
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="xray-unblock-obd-btn"]', { timeout: 6000 });
      expectEbusy = true;
      await page.click('[data-testid="xray-unblock-obd-btn"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="app-notice"]')?.textContent?.includes('Another request is waiting for the in-car control.'), undefined, { timeout: 6000 });
      expectEbusy = false;
      if (ebusy500s < 1) throw new Error('W-4 FAIL: expected the EBUSY (HTTP 500) answer from /api/control');
      const stBusy = (await (await fetch(`${baseUrl}/api/state`)).json()) as { mode: string; obd: Array<{ uid: number; status: string }> };
      if (stBusy.mode !== 'unfollow' || !stBusy.obd.some((d) => d.uid === 271 && d.status === 'blocked')) {
        throw new Error('W-4 FAIL: nothing may change on EBUSY');
      }
      console.log('[W-4] EBUSY (one held request at a time): "Another request is waiting for the in-car control." Nothing changed.');

      // W-3: the held mode request expires after 15 s -> "Request expired. Nothing changed."
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="driver-view"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="app-notice"]')?.textContent?.includes('Request expired. Nothing changed.'), undefined, { timeout: 20000 });
      await page.waitForSelector('[data-testid="driver-pending-panel"]', { state: 'detached', timeout: 4000 });
      if ((await stateNow()).mode !== 'unfollow') throw new Error('W-3 FAIL: an expired request must change nothing');
      console.log('[W-3] Expiry: "Request expired. Nothing changed." (4 s, no countdown); the pending panel cleared; still Unfollow.');

      // Guard: the mock console never renders when the source is QNX.
      const qnxPage = await context.newPage();
      await qnxPage.route('**/api/state', async (route) => {
        const json = (await (await route.fetch()).json()) as Record<string, unknown>;
        json.source = 'qnx';
        json.pending = { mode: 'sharing', since_ts_ms: Date.now(), seq: 1 };
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(json) });
      });
      await qnxPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await qnxPage.waitForSelector('[data-testid="driver-pending-panel"]');
      if ((await qnxPage.locator('[data-testid="mock-console-strip"]').count()) !== 0) {
        throw new Error('M-1 FAIL: the mock car console must never render when source="qnx"');
      }
      await qnxPage.close();
      console.log('[M-1] source="qnx": the mock car console is never rendered. Live 404 for /mock/* runs with VERIFY_URL.');
      resetDemoState?.(false);
    }

    // ======================= G2 regressions (live G2 run defects D1-D4, D6) =======================
    {
      const h = { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: expectedOrigin };
      const ctl = (action: string) =>
        fetch(`${baseUrl}/api/control`, { method: 'POST', headers: h, body: JSON.stringify({ action }) });
      const headline = async () => ((await page.textContent('.ll-xheadline')) ?? '').trim();

      // D4: the Trackers lamp always equals the flagged count in /api/state (sampled, both views).
      for (let i = 0; i < 8; i++) {
        const st = (await (await fetch(`${baseUrl}/api/state`)).json()) as {
          obd: Array<{ status: string }>;
          ble: Array<{ status: string }>;
        };
        const want = st.obd.filter((d) => d.status === 'flagged').length + st.ble.filter((b) => b.status === 'flagged').length;
        await page.waitForTimeout(1600); // one state poll later
        const lamp = ((await page.textContent('[data-testid="lamp-trackers"]')) ?? '').replace(/\s+/g, ' ');
        const st2 = (await (await fetch(`${baseUrl}/api/state`)).json()) as typeof st;
        const want2 = st2.obd.filter((d) => d.status === 'flagged').length + st2.ble.filter((b) => b.status === 'flagged').length;
        const shown = /(\d+) flagged/.exec(lamp)?.[1];
        const ok = want === 0 && want2 === 0 ? /None flagged/.test(lamp) : shown === String(want) || shown === String(want2);
        if (!ok) throw new Error(`G2-D4 FAIL: Trackers lamp "${lamp}" != /api/state flagged (${want}/${want2})`);
        if (i === 3) await page.keyboard.press('x');
      }
      console.log('[G2-D4] Trackers lamp equals the /api/state flagged count (8 samples, both views).');

      // D1: X-ray layout clean at every width from 1280 to 1920 (no center text under the right rail).
      const xp = await context.newPage();
      for (const w of [1280, 1366, 1440, 1521, 1536, 1600, 1680, 1728, 1800, 1880, 1920]) {
        await xp.setViewportSize({ width: w, height: w >= 1900 ? 1080 : 900 });
        if (w === 1280) {
          await xp.goto(`${baseUrl}/?view=xray`, { waitUntil: 'domcontentloaded' });
          await xp.waitForSelector('[data-testid="xray-view"]');
        }
        await xp.waitForTimeout(250);
        const r = await xp.evaluate(() => {
          const railEl = document.querySelector('.ll-xray-right');
          const rail = railEl?.getBoundingClientRect();
          const bad: string[] = [];
          for (const el of Array.from(document.querySelectorAll('.ll-xray-center *'))) {
            if (el.children.length || !el.textContent?.trim()) continue;
            const b = el.getBoundingClientRect();
            if (rail && b.width > 0 && b.right > rail.left + 1) bad.push(`${el.textContent.trim().slice(0, 24)}@${Math.round(b.right)}`);
          }
          return { bad, sw: document.documentElement.scrollWidth };
        });
        if (r.bad.length > 0 || r.sw > w) {
          throw new Error(`G2-D1 FAIL at ${w}px: ${JSON.stringify(r.bad.slice(0, 4))}, scrollWidth ${r.sw}`);
        }
      }
      await xp.close();
      console.log('[G2-D1] X-ray clean at 1280, 1366, 1440, 1521, 1536, 1600, 1680, 1728, 1800, 1880 and 1920 px.');

      // D2: the newest moment wins the X-ray headline (tamper -> bad AI -> crash -> restart).
      if (!(await page.locator('[data-testid="xray-view"]').count())) await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="xray-view"]');
      await page.click('[data-testid="xray-tamper-btn"]');
      await page.waitForFunction(() => document.querySelector('.ll-xheadline')?.textContent?.startsWith('Tamper test'), undefined, { timeout: 8000 });
      await page.click('[data-testid="xray-bad-ai-btn"]');
      await page.waitForFunction(() => document.querySelector('.ll-xheadline')?.textContent?.includes('An AI answer was rejected'), undefined, { timeout: 8000 });
      await ctl('crash');
      await page.waitForFunction(() => document.querySelector('.ll-xheadline')?.textContent?.startsWith('Crash: SOS has your exact location'), undefined, { timeout: 8000 });
      await ctl('kill_guardian');
      await page.waitForFunction(() => document.querySelector('.ll-xheadline')?.textContent?.startsWith('The guardian was killed'), undefined, { timeout: 12000 });
      console.log(`[G2-D2] Newest moment wins the headline: tamper -> AI rejected -> crash -> restart ("${(await headline()).slice(0, 40)}…").`);

      // D3: a reset that this browser did not send still clears the stale moments.
      if (externalTarget) {
        await ctl('reset_demo');
        await confirmIfHeld(baseUrl);
      } else {
        resetDemoState?.(false);
      }
      await page.waitForFunction(
        () => {
          const hl = document.querySelector('.ll-xheadline')?.textContent ?? '';
          // The restart card (not the always-present "Running" card, which shares the test id).
          return !/^(Tamper test|Crash:|The guardian was killed|An AI answer was rejected)/.test(hl) &&
            !document.body.textContent?.includes('Guardian killed and restarted');
        },
        { timeout: 10000 },
      );
      console.log(`[G2-D3] Reset sent outside this browser cleared the tamper/crash/restart/rejection moments ("${(await headline()).slice(0, 40)}…").`);
      await page.keyboard.press('x');
      await page.waitForSelector('[data-testid="driver-view"]');
    }

    // W4b: Verify all runtime requests after static load were strictly /api/* (or fonts)
    const nonApiRuntime = runtimeRequests.filter(
      (p) =>
        !p.startsWith('/api/') &&
        !p.startsWith('/fonts/') &&
        // MOCK ONLY: the mock car console's route (never requested against QNX: the strip needs source=mock)
        !(!externalTarget && p === '/mock/in-car-confirm'),
    );
    if (nonApiRuntime.length > 0) {
      throw new Error(`W4 FAIL: Unexpected non-/api/* runtime requests: ${nonApiRuntime.join(', ')}`);
    }
    console.log(
      `[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (${runtimeRequests.length} requests, 0 external)`,
    );

    // W3/W10: Console errors check
    if (consoleErrors.length > 0) {
      throw new Error(`W3/W10 FAIL: Console errors recorded:\n${consoleErrors.join('\n')}`);
    }
    console.log('[W3/W10] 0 console errors and 0 page errors across full scenario + controls.');

    // W6/W11/W21: Honest-scope rules check on rendered UI text
    for (const pat of FORBIDDEN_PATTERNS) {
      if (pat.test(bodyText)) {
        throw new Error(`W6/W11/W21 FAIL: Forbidden claim matched ${pat} in rendered UI text.`);
      }
    }
    // DQ-1 W5: the footer depends on the source ("illustrative" only on mock data).
    if (externalTarget && /illustrative/i.test(bodyText)) {
      throw new Error('W5 FAIL: "illustrative" must not appear on live QNX data.');
    }
    const requiredPhrases = [
      'BLE, OBD and GNSS are simulated',
      externalTarget ? 'QEMU timings are emulated' : 'Mock data: values are illustrative',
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
    console.log('[W6/W10/W11/W21] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.');

    // W5 / W19: Screenshot files check
    const expectedScreenshots = [
      '01-sharing.png',
      '02-ai-discovery.png',
      '03-discreet-mode.png',
      '04-unfollow-cutoff.png',
      '05-noncompliant-refused.png',
      '06-crash-sos-release.png',
      '07-guardian-restart.png',
      '08-ledger-tamper.png',
      'Driver-Sharing.png',
      'Driver-Discovery.png',
      'Driver-Discreet.png',
      'Driver-Unfollow.png',
      'Driver-Pending.png',
      'Driver-Crash.png',
      'Driver-Unfollow-1440.png',
      'Driver-Unfollow-1280.png',
      'Xray-Sharing.png',
      'Xray-Discreet.png',
      'Xray-Unfollow.png',
      'Xray-Noncompliant.png',
      'Xray-Unfollow-1440.png',
      'Xray-Unfollow-1280.png',
      'Xray-Pending.png',
      'Xray-CrashSOS.png',
      'Xray-GuardianRestart.png',
      'Xray-Tamper.png',
      // T-WEB-5
      'Driver-Insight-Evidence.png',
      'Xray-Insights.png',
      'Xray-AiRejected.png',
      'Xray-ObdUnblockHeld.png',
      'Driver-ObdUnblockHeld.png',
    ];
    for (const shot of expectedScreenshots) {
      const p = path.join(WEB_ROOT, 'screenshots', shot);
      if (!fs.existsSync(p) || fs.statSync(p).size < 10_000) {
        throw new Error(`W5/W19 FAIL: Missing or empty screenshot ${shot}`);
      }
    }
    console.log(`[W5/W19] All ${expectedScreenshots.length} screenshots verified.`);

    // W22: 10 consecutive page loads against live QNX server if W22_LIVE_URL is set
    if (w22LiveUrl) {
      console.log(`[W22] Running 10 consecutive page loads against ${w22LiveUrl}...`);
      let livePasses = 0;
      for (let i = 1; i <= 10; i++) {
        const liveCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        const livePage = await liveCtx.newPage();
        const liveErrs: string[] = [];
        livePage.on('pageerror', (e) => liveErrs.push(e.message));
        try {
          await livePage.goto(`${w22LiveUrl}/`, { waitUntil: 'domcontentloaded', timeout: 12000 });
          await livePage.waitForSelector('[data-testid="driver-view"]', { timeout: 10000 });
          if (liveErrs.length > 0) {
            throw new Error(`pageerror: ${liveErrs.join('; ')}`);
          }
          livePasses += 1;
          console.log(`  W22 load ${i}/10: OK`);
        } finally {
          await liveCtx.close();
        }
      }
      if (livePasses !== 10) {
        throw new Error(`W22 FAIL: Only ${livePasses}/10 live page loads succeeded`);
      }
      console.log('[W22] 10/10 consecutive live page loads passed.');
    }

    console.log('[W27] Bundle (W18 < 150 KB gz, single file), no external requests (W4) and 0 console errors (W3) re-checked with the D7 UI; contract: npm run contract.');
    console.log('=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===');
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
