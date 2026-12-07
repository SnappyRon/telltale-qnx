import { defineConfig, type Plugin } from 'vite';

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
export default defineConfig({
  base: './',
  plugins: [inlineSingleFilePlugin()],
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'preact',
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:9090',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:9090',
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
