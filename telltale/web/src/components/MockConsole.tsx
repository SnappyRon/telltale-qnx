// MOCK ONLY (CONFIRM-WORKFLOW §3): a console-styled stand-in for the in-car control, so a judge
// without QNX can see request -> confirm -> switch. Rendered only when /api/state says source "mock",
// outside the Screen's own controls, and it posts to the mock-only route /mock/in-car-confirm (never
// /api/*). On real QNX the in-car control is `ttctl confirm` on the QNX console (kernel uid 205).
import { lockAttrs } from '../format';
import { ConsoleIcon } from './Icons';

export interface MockConsoleResult {
  text: string;
  refused: boolean;
}

export function MockConsoleStrip({
  heldLabel,
  result,
  busy,
  linkLost,
  onConfirm,
}: {
  heldLabel: string;
  result: MockConsoleResult | null;
  busy: boolean;
  linkLost: boolean;
  onConfirm: (uid: 205 | 200) => void;
}) {
  return (
    <aside class="ll-mock-console" role="region" aria-label="Mock car console (not QNX)" data-testid="mock-console-strip">
      <div class="ll-mock-console-head">
        <span class="ll-mock-badge">MOCK</span>
        <span class="ll-mock-title">
          <ConsoleIcon size={15} /> In-car control (mock car console)
        </span>
      </div>
      <p class="ll-mock-note">
        Not QNX. Mock data: no QNX console is connected. On real QNX this is <code>ttctl confirm</code>{' '}
        on the QNX console. Waiting: {heldLabel}.
      </p>
      <div class="ll-mock-actions">
        <button
          type="button"
          class="ll-mock-btn"
          data-testid="mock-confirm-btn"
          disabled={busy}
          {...lockAttrs(linkLost)}
          onClick={() => onConfirm(205)}
        >
          Confirm on the in-car control (uid 205)
        </button>
        <button
          type="button"
          class="ll-mock-btn is-muted"
          data-testid="mock-wrong-confirm-btn"
          disabled={busy}
          {...lockAttrs(linkLost)}
          onClick={() => onConfirm(200)}
        >
          Confirm as uid 200 (screen service)
        </button>
      </div>
      {result && (
        <p class={`ll-mock-result ${result.refused ? 'is-red' : 'is-green'}`} role="status" data-testid="mock-console-result">
          {result.text}
        </p>
      )}
    </aside>
  );
}
