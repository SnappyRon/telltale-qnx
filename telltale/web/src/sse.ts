import type { SSEEventMap, SSEEventType } from './types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

const ALL_EVENT_TYPES: ReadonlySet<string> = new Set<SSEEventType>([
  'disclosure',
  'refusal',
  'mode',
  'mode_request',
  'crash',
  'guardian_restart',
  'obd',
  'ble',
  'ledger_verify',
  'fact',
  'insight',
  'obd_request',
]);

const LAST_ID_STORAGE_KEY = 'telltale_last_sse_id';

export interface SSEHandlers {
  onEvent: <K extends SSEEventType>(type: K, data: SSEEventMap[K], eventId: string) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onReconnectSync: () => void;
}

/**
 * W22 resilient SSE client using fetch streaming so every reconnect (including after QEMU
 * user-mode TCP resets) explicitly sends the `Last-Event-ID` header, deduplicates replayed IDs,
 * uses bounded backoff, and triggers `/api/state` resync on reconnection.
 */
export class TelltaleSSEClient {
  private abortCtrl: AbortController | null = null;
  private status: ConnectionStatus = 'connecting';
  private closedExplicitly = false;
  private hasConnectedOnce = false;
  private lastActivityMs = Date.now();
  private lastEventId = '';
  private watchdogTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private retryAttempt = 0;
  private seenIds = new Set<string>();
  private readonly url: string;
  private readonly handlers: SSEHandlers;

  constructor(handlers: SSEHandlers, url = './api/events') {
    this.url = url;
    this.handlers = handlers;
    try {
      const saved = sessionStorage.getItem(LAST_ID_STORAGE_KEY);
      if (saved) this.lastEventId = saved;
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }

  public connect(): void {
    this.closedExplicitly = false;
    this.openStream();
    this.startWatchdog();
  }

  public close(): void {
    this.closedExplicitly = true;
    this.stopWatchdog();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    this.updateStatus('closed');
  }

  /**
   * DQ W1: the 1.5 s state poll got a 200 while the stream is waiting out its backoff (up to 6 s).
   * Retry now so the link-lost banner clears within one poll of the hub coming back.
   */
  public reconnectNow(): void {
    if (this.closedExplicitly || this.status !== 'reconnecting' || this.reconnectTimer === null) return;
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.retryAttempt = 0;
    this.openStream();
  }

  private openStream(): void {
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    if (this.closedExplicitly) return;

    this.updateStatus(this.hasConnectedOnce ? 'reconnecting' : 'connecting');
    const ctrl = new AbortController();
    this.abortCtrl = ctrl;

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'Cache-Control': 'no-cache',
    };
    if (this.lastEventId) {
      headers['Last-Event-ID'] = this.lastEventId;
    }

    fetch(this.url, {
      method: 'GET',
      headers,
      signal: ctrl.signal,
    })
      .then(async (res) => {
        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }
        this.lastActivityMs = Date.now();
        const wasReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        this.retryAttempt = 0;
        this.updateStatus('connected');
        if (wasReconnect) {
          this.handlers.onReconnectSync();
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let curType = '';
        let curData: string[] = [];
        let curId = '';

        const flushFrame = () => {
          if (curType && curData.length > 0 && ALL_EVENT_TYPES.has(curType)) {
            const eventId = curId;
            if (eventId) {
              this.lastEventId = eventId;
              try {
                sessionStorage.setItem(LAST_ID_STORAGE_KEY, eventId);
              } catch {
                // Ignore storage quota errors.
              }
              if (this.seenIds.has(eventId)) {
                curType = '';
                curData = [];
                curId = '';
                return;
              }
              this.seenIds.add(eventId);
              if (this.seenIds.size > 400) {
                const oldest = this.seenIds.values().next().value;
                if (oldest !== undefined) this.seenIds.delete(oldest);
              }
            }
            try {
              const parsed = JSON.parse(curData.join('\n')) as SSEEventMap[SSEEventType];
              this.handlers.onEvent(curType as SSEEventType, parsed as never, eventId);
            } catch {
              // Ignore malformed frame.
            }
          }
          curType = '';
          curData = [];
          curId = '';
        };

        while (!this.closedExplicitly) {
          const { done, value } = await reader.read();
          if (done) {
            if (buffer.trim()) {
              // Process any trailing buffered frame before stream close (e.g. mocked single-shot SSE).
              for (const line of buffer.split(/\r?\n/)) {
                if (line.startsWith('id:')) curId = line.slice(3).trim();
                else if (line.startsWith('event:')) curType = line.slice(6).trim();
                else if (line.startsWith('data:')) curData.push(line.slice(5).trimStart());
              }
              flushFrame();
            }
            break;
          }
          this.lastActivityMs = Date.now();
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line === '') {
              flushFrame();
            } else if (line.startsWith(':')) {
              // Heartbeat comment.
            } else if (line.startsWith('id:')) {
              curId = line.slice(3).trim();
            } else if (line.startsWith('event:')) {
              curType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              curData.push(line.slice(5).trimStart());
            }
          }
        }

        if (!this.closedExplicitly && this.abortCtrl === ctrl) {
          this.updateStatus('reconnecting');
          this.scheduleReconnect();
        }
      })
      .catch(() => {
        if (this.closedExplicitly || this.abortCtrl !== ctrl) return;
        this.updateStatus('reconnecting');
        this.scheduleReconnect();
      });
  }

  private scheduleReconnect(): void {
    if (this.closedExplicitly || this.reconnectTimer !== null) return;
    const delayMs = Math.min(800 * Math.pow(1.6, this.retryAttempt++), 6000);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedExplicitly) {
        this.openStream();
      }
    }, delayMs);
  }

  private startWatchdog(): void {
    this.stopWatchdog();
    this.watchdogTimer = window.setInterval(() => {
      if (this.closedExplicitly) return;
      if (Date.now() - this.lastActivityMs > 40_000) {
        this.lastActivityMs = Date.now();
        this.openStream();
      }
    }, 10_000);
  }

  private stopWatchdog(): void {
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private updateStatus(next: ConnectionStatus): void {
    if (this.status !== next) {
      this.status = next;
      this.handlers.onStatusChange(next);
    }
  }
}
