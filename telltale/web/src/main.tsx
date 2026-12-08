import { render } from 'preact';
import { App } from './App';
import './lampline.css';
import './narrow.css';

const root = document.getElementById('app');
if (root) {
  render(<App />, root);
}

// DQ F2: over QEMU user-mode networking the self-hosted font requests race the API bootstrap and are
// sometimes reset (net::ERR_CONNECTION_RESET), leaving a face in the fallback font, or a screenshot
// caught mid-swap. Re-request each face that failed (bounded: 4 tries, backing off). A FontFace added
// with the same family and weight replaces the fallback once it loads.
const FACES: ReadonlyArray<{ family: string; weight: string; file: string }> = [
  { family: 'Barlow', weight: '400', file: 'barlow-400' },
  { family: 'Barlow', weight: '600', file: 'barlow-600' },
  { family: 'Barlow', weight: '700', file: 'barlow-700' },
  { family: 'Barlow Condensed', weight: '600', file: 'barlow-condensed-600' },
  { family: 'JetBrains Mono', weight: '400 700', file: 'jetbrains-mono-400' },
];

function faceState(family: string, weight: string): 'loaded' | 'error' | 'other' {
  let state: 'loaded' | 'error' | 'other' = 'other';
  document.fonts.forEach((f) => {
    if (f.family.replace(/["']/g, '') !== family || f.weight !== weight) return;
    if (f.status === 'loaded') state = 'loaded';
    else if (f.status === 'error' && state !== 'loaded') state = 'error';
  });
  return state;
}

function retryFailedFonts(attempt: number): void {
  if (attempt > 4 || typeof FontFace === 'undefined') return;
  const failed = FACES.filter((f) => faceState(f.family, f.weight) === 'error');
  if (failed.length === 0) return;
  void Promise.allSettled(
    failed.map((f) =>
      new FontFace(f.family, `url(./fonts/${f.file}.woff2?retry=${attempt})`, {
        weight: f.weight,
        style: 'normal',
        display: 'swap',
      })
        .load()
        .then((ff) => {
          document.fonts.add(ff);
        }),
    ),
  ).then((results) => {
    if (results.some((r) => r.status === 'rejected')) {
      window.setTimeout(() => retryFailedFonts(attempt + 1), 1_500 * attempt);
    }
  });
}

if (typeof document !== 'undefined' && document.fonts) {
  void document.fonts.ready.then(() => window.setTimeout(() => retryFailedFonts(1), 500));
}
