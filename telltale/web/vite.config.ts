import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';

/**
 * DQ W1 / AUD-04: the bundle carries its own git short hash so a live frame can show which build is
 * on screen ("LIVE · QNX · <hash>"). A build from uncommitted web sources is marked "-dirty".
 */
function buildHash(): string {
  try {
    const hash = execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim();
    const dirty = execSync('git status --porcelain -- src mock index.html vite.config.ts package.json public', {
      encoding: 'utf8',
    }).trim();
    if (dirty && process.env.TT_RELEASE === '1') {
      // DQ F3: a recorded / deployed build must name a commit exactly.
      throw new Error(`TT_RELEASE build refused: uncommitted web sources\n${dirty}`);
    }
    return dirty ? `${hash}-dirty` : hash;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('TT_RELEASE')) throw err;
    return 'nogit';
  }
}

/**
 * W22 live-demo robustness: inline generated JS and CSS directly into dist/index.html
 * so QEMU user-mode networking serves the entire dashboard application in a single HTTP response.
 */
function inlineSingleFilePlugin(): Plugin {
  return {
    name: 'telltale-inline-single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlEntry = Object.values(bundle).find(
        (item) => item.type === 'asset' && item.fileName === 'index.html',
      );
      if (!htmlEntry || htmlEntry.type !== 'asset' || typeof htmlEntry.source !== 'string') {
        return;
      }

      let html = htmlEntry.source;
      const toDelete: string[] = [];

      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && fileName.endsWith('.css') && typeof item.source === 'string') {
          const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRe = new RegExp(
            `<link[^>]+href=["'](?:\\.\\/)?${escaped}["'][^>]*>`,
            'i',
          );
          if (linkRe.test(html)) {
            html = html.replace(linkRe, () => `<style>${item.source}</style>`);
            toDelete.push(fileName);
          }
        } else if (item.type === 'chunk' && item.isEntry && fileName.endsWith('.js')) {
          const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const scriptRe = new RegExp(
            `<script[^>]+src=["'](?:\\.\\/)?${escaped}["'][^>]*>\\s*<\\/script>`,
            'i',
          );
          if (scriptRe.test(html)) {
            html = html.replace(scriptRe, () => `<script type="module">${item.code}</script>`);
            toDelete.push(fileName);
          }
        }
      }

      htmlEntry.source = html;
      for (const fileName of toDelete) {
        delete bundle[fileName];
      }
    },
  };
}

// Relative base ('./') ensures static assets in dist/ load cleanly when served
// directly by tt_httpd on QNX (:9090) or any static server at root or subpath.
// `npm run dev` / `npm run preview` proxy /api to the local mock (default :8088);
// set TT_API_TARGET (for example http://localhost:9090) to proxy to a QNX target.
const API_TARGET = process.env.TT_API_TARGET ?? 'http://localhost:8088';

export default defineConfig({
  base: './',
  define: {
    __BUILD_HASH__: JSON.stringify(buildHash()),
  },
  plugins: [inlineSingleFilePlugin()],
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'preact',
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 4096,
    cssCodeSplit: false,
  },
});
