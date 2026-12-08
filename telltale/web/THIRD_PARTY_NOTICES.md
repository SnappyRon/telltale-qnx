# Third-Party Open Source Notices (`telltale/web/`)

All application code, mock server logic, styling, and vector artwork (`public/favicon.svg`, vehicle X-ray SVG, smartphone map SVG, and Telltale lamp iconography) in `telltale/web/` are original work authored for Telltale under the repository's **MIT License**.

All npm dependencies (runtime and development/build) use permissive OSI-approved licenses (**MIT**, **Apache-2.0**, **BSD-3-Clause**, or **ISC**). No external fonts, map tiles, CDNs, or third-party media assets are loaded at runtime.

---

## 1. Runtime Dependencies & Self-Hosted Fonts (bundled into `dist/`)

Only one runtime library (`preact`, ~4 KB gzipped) is bundled into the static dashboard assets served by `tt_httpd`:

| Package / Asset | Version | License | Upstream Repository |
|---|---|---|---|
| `preact` | `10.29.8` | MIT | https://github.com/preactjs/preact |
| `Barlow` (`barlow-400/600/700.woff2`) | Latin subset | SIL OFL 1.1 | https://github.com/jpt/barlow |
| `Barlow Condensed` (`barlow-condensed-600.woff2`) | Latin subset | SIL OFL 1.1 | https://github.com/jpt/barlow |
| `JetBrains Mono` (`jetbrains-mono-400.woff2`, weights 400–700) | Latin subset | SIL OFL 1.1 | https://github.com/JetBrains/JetBrainsMono |

**Font licences shipped with the fonts (DQ W13):** the full SIL Open Font License 1.1 text, with each family's copyright line, is in `public/fonts/` and is copied by the build into `dist/fonts/`, next to the font files that `tt_httpd` serves:
- `fonts/OFL-Barlow.txt` covers Barlow and Barlow Condensed (Copyright 2017 The Barlow Project Authors);
- `fonts/OFL-JetBrainsMono.txt` covers JetBrains Mono (Copyright 2020 The JetBrains Mono Project Authors).

The fonts are unmodified upstream Latin subsets and keep their Reserved Font Names.

### Preact License Notice

```text
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Direct Development, Build & Verification Dependencies (not bundled into `dist/`)

| Package | Version | License | Purpose | Upstream Repository |
|---|---|---|---|---|
| `@types/node` | `22.20.7` | MIT | Node.js TypeScript type definitions for `mock/` and `scripts/` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `playwright-core` | `1.65.2` | Apache-2.0 | Headless browser automation for 1920×1080 storyboard captures and W1–W6 verification | https://github.com/microsoft/playwright |
| `typescript` | `5.9.3` | Apache-2.0 | Static type checking (`tsc --noEmit`) | https://github.com/microsoft/TypeScript |
| `vite` | `6.4.6` | MIT | Static asset bundler (`vite build`) and local dev server | https://github.com/vitejs/vite |

---

## 3. Transitive Build-Time Dependencies (`package-lock.json`, not bundled into `dist/`)

| Package | Version | License | Upstream Repository |
|---|---|---|---|
| `@esbuild/*` (platform binaries) | `0.25.12` | MIT | https://github.com/evanw/esbuild |
| `@rollup/*` (platform binaries) | `4.69.3` | MIT | https://github.com/rollup/rollup |
| `@types/estree` | `1.0.11` | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `esbuild` | `0.25.12` | MIT | https://github.com/evanw/esbuild |
| `fdir` | `6.5.0` | MIT | https://github.com/thecodrr/fdir |
| `fsevents` | `2.3.3` | MIT | https://github.com/fsevents/fsevents |
| `nanoid` | `3.3.20` | MIT | https://github.com/ai/nanoid |
| `picocolors` | `1.1.1` | ISC | https://github.com/alexeyraspopov/picocolors |
| `picomatch` | `4.0.7` | MIT | https://github.com/micromatch/picomatch |
| `postcss` | `8.5.34` | MIT | https://github.com/postcss/postcss |
| `rollup` | `4.69.3` | MIT | https://github.com/rollup/rollup |
| `source-map-js` | `1.3.0` | BSD-3-Clause | https://github.com/7rulnik/source-map-js |
| `tinyglobby` | `0.2.17` | MIT | https://github.com/SuperchupuDev/tinyglobby |
| `undici-types` | `6.21.0` | MIT | https://github.com/nodejs/undici |
