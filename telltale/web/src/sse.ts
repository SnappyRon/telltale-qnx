import type { SSEEventMap, SSEEventType } from './types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

const ALL_EVENT_TYPES: ReadonlyArray<SSEEventType> = [
  'disclosure',
  'refusal',
  'mode',
  'mode_request',
  'crash',
  'guardian_restart',
  'obd',
  'ble',
  'ledger_verify',
];

const LAST_ID_STORAGE_KEY = 'telltale_last_sse_id';

export interface SSEHandlers {
  onEvent: <K extends SSEEventType>(type: K, data: SSEEventMap[K], eventId: string) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onReconnectSync: () => void;
}

/**
 * Resilient EventSource wrapper with Last-Event-ID cursor tracking, duplicate filtering
 * across reconnects, watchdog liveness recovery, and automatic state resync on re-open.
 */
export class TelltaleSSEClient {
  private es: EventSource | null = null;
  private status: ConnectionStatus = 'connecting';
  private closedExplicitly = false;
  private hasConnectedOnce = false;
  private lastActivityMs = Date.now();
  private watchdogTimer: number | null = null;
  private manualRetryTimer: number | null = null;
  private retryAttempt = 0;
  private seenIds = new Set<string>();
  private readonly url: string;
  private readonly handlers: SSEHandlers;

  constructor(handlers: SSEHandlers, url = './api/events') {
    this.url = url;
    this.handlers = handlers;
  }

  public connect(): void {
    this.closedExplicitly = false;
    this.openStream();
    this.startWatchdog();
  }

  public close(): void {
    this.closedExplicitly = true;
    this.stopWatchdog();
    if (this.manualRetryTimer !== null) {
      window.clearTimeout(this.manualRetryTimer);
      this.manualRetryTimer = null;
    }
    if (this.es) {
      this.es.close();
      this.es = null;
    }
    this.updateStatus('closed');
  }

  private openStream(): void {
    if (this.es) {
      this.es.close();
      this.es = null;
    }

    this.updateStatus(this.hasConnectedOnce ? 'reconnecting' : 'connecting');
    const source = new EventSource(this.url);
    this.es = source;

    source.onopen = () => {
      this.lastActivityMs = Date.now();
      const wasReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.retryAttempt = 0;
      this.updateStatus('connected');
      if (wasReconnect) {
        // Resync /api/state after any temporary drop so UI never drifts from QNX state.
        this.handlers.onReconnectSync();
      }
    };

    source.onerror = () => {
      if (this.closedExplicitly) return;
      this.updateStatus('reconnecting');
      // Native EventSource automatically reconnects when readyState === CONNECTING (0).
      // If browser transitions to CLOSED (2) on fatal transport failure, schedule backoff reopen.
      if (source.readyState === EventSource.CLOSED) {
        source.close();
        this.es = null;
        this.scheduleManualReconnect();
      }
    };

    for (const eventType of ALL_EVENT_TYPES) {
      source.addEventListener(eventType, (ev: MessageEvent<string>) => {
        this.lastActivityMs = Date.now();
        const eventId = ev.lastEventId || '';
        if (eventId) {
          try {
            sessionStorage.setItem(LAST_ID_STORAGE_KEY, eventId);
          } catch {
            // Ignore storage quota errors in restricted webviews.
          }
          if (this.seenIds.has(eventId)) {
            return; // Idempotent guard against replayed frame on boundary reconnect
          }
          this.seenIds.add(eventId);
          if (this.seenIds.size > 400) {
            const oldest = this.seenIds.values().next().value;
            if (oldest !== undefined) {
              this.seenIds.delete(oldest);
            }
          }
        }

        try {
          const parsed = JSON.parse(ev.data) as SSEEventMap[typeof eventType];
          this.handlers.onEvent(eventType, parsed, eventId);
        } catch {
          // Ignore malformed frame rather than crashing UI loop.
        }
      });
    }
  }

  private scheduleManualReconnect(): void {
    if (this.closedExplicitly || this.manualRetryTimer !== null) return;
    const delayMs = Math.min(1000 * Math.pow(1.6, this.retryAttempt++), 8000);
    this.manualRetryTimer = window.setTimeout(() => {
      this.manualRetryTimer = null;
      if (!this.closedExplicitly) {
        this.openStream();
      }
    }, delayMs);
  }

  private startWatchdog(): void {
    this.stopWatchdog();
    // Server sends heartbeat comments every 15s and 1Hz telemetry; if completely silent > 40s, cycle connection.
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
