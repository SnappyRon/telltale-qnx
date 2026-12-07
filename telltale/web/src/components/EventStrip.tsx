// DQ-2 SHOULD 1: the 60 s event strip (Screen, 1920 only). Built only from real SSE events received
// from QNX: one mark per event, no synthetic filler. Motion rule (spec §2b): nothing moves between
// events. Marks are right-aligned per row (newest at the right): a new event appends one mark (an
// event-caused change), and an event older than 60 s just disappears at the left edge, so the other
// marks keep their place. No transitions or animations.

export type StripRow = 'cloud' | 'insurer' | 'sos' | 'car';

export interface StripEvent {
  /** SSE event id (Last-Event-ID), so every mark maps to exactly one event */
  id: string;
  /** browser receive time (the strip's 60 s window is the browser's own clock) */
  t: number;
  row: StripRow;
  kind: 'sent' | 'refused' | 'mode' | 'restart' | 'crash' | 'request';
  label: string;
}

export const STRIP_WINDOW_MS = 60_000;
const MAX_MARKS = 28;

const ROWS: ReadonlyArray<{ id: StripRow; title: string }> = [
  { id: 'cloud', title: 'Carmaker app' },
  { id: 'insurer', title: 'Insurer' },
  { id: 'sos', title: 'Emergency SOS' },
  { id: 'car', title: 'Your car' },
];

function hms(t: number): string {
  const d = new Date(t);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

function rowSummary(events: ReadonlyArray<StripEvent>): string {
  const sent = events.filter((e) => e.kind === 'sent').length;
  const refused = events.filter((e) => e.kind === 'refused').length;
  const other = events.length - sent - refused;
  const parts: string[] = [];
  if (sent) parts.push(`${sent} sent`);
  if (refused) parts.push(`${refused} refused`);
  if (other) parts.push(`${other} ${other === 1 ? 'change' : 'changes'}`);
  return parts.join(' · ') || 'none';
}

export function EventStrip({ events, nowMs }: { events: ReadonlyArray<StripEvent>; nowMs: number }) {
  const live = events.filter((e) => nowMs - e.t <= STRIP_WINDOW_MS);
  return (
    <section class="ll-event-strip" aria-label="Events from QNX in the last 60 seconds" data-testid="event-strip">
      <div class="ll-event-strip-head">
        <span class="ll-eyebrow">LAST 60 S · EVENTS FROM QNX</span>
        <span class="ll-event-strip-note">one mark per event · newest on the right</span>
      </div>
      {live.length === 0 ? (
        <p class="ll-event-empty" data-testid="event-strip-empty">
          No events in the last 60 s
        </p>
      ) : (
        <ul class="ll-event-rows">
          {ROWS.map((row) => {
            const rowEvents = live.filter((e) => e.row === row.id);
            const shown = rowEvents.slice(-MAX_MARKS);
            const hidden = rowEvents.length - shown.length;
            return (
              <li key={row.id} class="ll-event-row" data-testid={`event-row-${row.id}`}>
                <span class="ll-event-row-title">{row.title}</span>
                <span class="ll-event-row-count">{rowSummary(rowEvents)}</span>
                <span class="ll-event-marks" aria-hidden="true">
                  {hidden > 0 && <span class="ll-event-more">+{hidden}</span>}
                  {shown.map((e) => (
                    <span
                      key={e.id}
                      class={`ll-event-mark is-${e.kind} is-${e.row}`}
                      data-testid="event-mark"
                      data-event-id={e.id}
                      title={`${hms(e.t)} · ${e.label}`}
                    />
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
