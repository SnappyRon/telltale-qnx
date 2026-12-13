// One offline render of the project's Screen components, used as a texture.
// No server, live data, actions or edits to the web app.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const edit = resolve(import.meta.dirname, '..');
const web = resolve(edit, '../../web');
const out = resolve(edit, 'out/v8/style');
mkdirSync(out, { recursive: true });
// A linked edit worktree can use the main checkout's installed modules.
const gitDir = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'],
                            { cwd: edit, encoding: 'utf8' }).trim();
const modules = [resolve(web, 'node_modules'), resolve(dirname(gitDir), 'telltale/web/node_modules')]
  .find(path => ['esbuild', 'playwright-core', 'preact'].every(name => existsSync(resolve(path, name))));
assert(modules, 'Install the web dependencies before making the Screen still');
const local = createRequire(resolve(modules, '../package.json'));
const { chromium } = local('playwright-core');
const { build } = local('esbuild');

const bundle = await build({
  stdin: {
    resolveDir: web, loader: 'tsx', contents: `
      import { render } from 'preact';
      import { TopBar } from './src/components/TopBar';
      import { DriverView } from './src/components/DriverView';
      const now = new Date(2026,11,10,18,10).getTime();
      const state = {
        source: 'mock', mode: 'sharing', sos_released: false,
        position: {kmh: 0}, ble: [],
        obd: [{device: 'unknown-dongle', uid: 271, status: 'blocked', requests: 1, last_pid: 'gps'}],
        flows: [
          {client: 'navigation', precision: 'exact', served: 1, refused: 0, leaves_car: false},
          {client: 'cloud', precision: 'exact', served: 1, refused: 0, leaves_car: true},
          {client: 'insurer', precision: 'speed', served: 1, refused: 0, leaves_car: true},
          {client: 'sos', precision: 'none', served: 0, refused: 0, leaves_car: true},
        ],
      };
      render(<div class="cockpit-shell ll-shell" data-mode={state.mode} data-view="driver">
        <TopBar state={state} view="driver" lastDataMs={now} linkLost={false}
                liveVerify={null} verifyError={false} guardianRestartRecent={false} />
        <div class="ll-view-stage">
          <DriverView state={state} ledger={[]} facts={[]} insights={[]} stripEvents={[]}
                      nowMs={now} lastEventTsByClient={{cloud:now,insurer:now}}
                      liveVerify={null} linkLost={false} busyAction={null} />
        </div>
      </div>, document.body);
    `
  },
  bundle: true, write: false, nodePaths: [modules], jsx: 'automatic', jsxImportSource: 'preact',
});
const read = name => readFileSync(resolve(web, name), 'utf8');
const css = read('src/lampline.css').replaceAll(/url\(['"]\.\/fonts\/([\w.-]+)['"]\)/g, (_, name) =>
  'url(data:font/woff2;base64,' + readFileSync(resolve(web, 'public/fonts', name)).toString('base64') + ')');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3, reducedMotion: 'reduce', offline: true,
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => { if (!req.url().startsWith('data:')) errors.push(req.url()); });
  // Use a single column of the real components at centre-display aspect.
  // This is an illustration. Keep the view selector and omit the source
  // badge instead of claiming a connection to a live target.
  await page.setContent(`<style>${css}
    .ll-shell .ll-driver-main {display:block; padding:24px 32px}
    .ll-shell .ll-driver-left {gap:22px}
    .ll-driver-right, .ll-driver-left > :not(.ll-hero,.ll-tile-band,.ll-mode-bar) {display:none}
    .ll-shell .ll-tile {min-height:212px}
    .ll-shell .ll-headline {font-size:43px}
    .ll-shell .ll-subheadline {font-size:19px}
    .ll-shell .ll-tile-title {font-size:21px}
    .ll-shell .ll-tile-word {font-size:29px}
    .ll-shell .ll-tile-meta, .ll-shell .ll-tile-sub {font-size:15px}
    .ll-shell .ll-topbar {height:82px; grid-template-columns:145px auto 308px; padding:0 32px}
    .ll-topbar .ll-mock-badge {display:none}
    .ll-shell .ll-lamp--amber-outline .ll-lamp-val {font-size:18px}
    .ll-shell .ll-lamp--amber-outline .ll-lamp-title {font-size:15px}
  </style><body></body>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.deepEqual(errors, []);
  const lamp = page.locator('.ll-lamp--amber-outline');
  assert.match(await lamp.innerText(), /LOCATION OUT\s+2 off-car/i);
  assert.equal(await page.locator('.ll-tile').count(), 4);
  assert(!(await page.getByTestId('mock-data-badge').isVisible()));
  assert(!/MOCK DATA|LIVE · QNX/i.test(await page.locator('body').innerText()));
  assert.equal(await page.getByTestId('view-toggle-driver').getAttribute('aria-pressed'), 'true');
  const mode = await page.locator('.ll-mode-bar').boundingBox();
  const clip = {x:0, y:0, width:1280, height:Math.ceil(mode.y+mode.height+24)};
  const cloud = await page.getByTestId('tile-cloud').boundingBox();
  const location = await lamp.boundingBox();
  const layout = {clip, cloud, location};
  console.log(layout);
  writeFileSync(resolve(out, 'screen.json'), JSON.stringify(layout));
  await page.screenshot({ path: resolve(out, 'screen.png'), clip, animations: 'disabled' });
} finally {
  await browser.close();
}
