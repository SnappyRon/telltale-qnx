import type {
  ControlAction,
  ControlResponse,
  FactsResponse,
  HistoryResponse,
  InsightPostResponse,
  InsightsResponse,
  LedgerResponse,
  LedgerVerifyResult,
  TelltaleState,
} from './types';

// Strictly relative URLs ('./api/...') so the static dist/ bundle works at root or subpath
// on tt_httpd (:9090/:9091) or any same-origin static server without hardcoded origins.
const API_BASE = './api';
const MAX_FETCH_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = [200, 500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * W22 bounded fetch retry with backoff (max 3 attempts).
 * GET requests retry on network/connection errors or 5xx responses.
 * POST requests retry ONLY on a connection error thrown before any HTTP response is received.
 */
async function fetchWithRetry(url: string, init: RequestInit, onRetry?: () => void): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const isGet = method === 'GET' || method === 'HEAD';
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_FETCH_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, init);
      if (isGet && res.status >= 500 && attempt + 1 < MAX_FETCH_ATTEMPTS) {
        await sleep(RETRY_BACKOFF_MS[attempt] ?? 500);
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      // DQ X2: tell the caller at once (it shows "no response, retrying") instead of after the backoff.
      if (attempt === 0) onRetry?.();
      if (attempt + 1 < MAX_FETCH_ATTEMPTS) {
        await sleep(RETRY_BACKOFF_MS[attempt] ?? 500);
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Network error fetching ${url}`);
}

async function requestJson<T>(path: string, init?: RequestInit, onRetry?: () => void): Promise<T> {
  const res = await fetchWithRetry(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  }, onRetry);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${path}`);
  }
  return (await res.json()) as T;
}

export function fetchState(): Promise<TelltaleState> {
  return requestJson<TelltaleState>('/state');
}

export function fetchLedger(): Promise<LedgerResponse> {
  return requestJson<LedgerResponse>('/ledger');
}

export function verifyLedger(): Promise<LedgerVerifyResult> {
  return requestJson<LedgerVerifyResult>('/ledger/verify');
}

export function fetchHistory(hours = 168): Promise<HistoryResponse> {
  return requestJson<HistoryResponse>(`/history?hours=${encodeURIComponent(String(hours))}`);
}

// D7: facts (counts only) and the insights the QNX referee accepted. Text and every count on screen
// come from these GETs; SSE fact/insight events only trigger a refetch (G3a-10).
export function fetchFacts(): Promise<FactsResponse> {
  return requestJson<FactsResponse>('/facts');
}

export function fetchInsights(): Promise<InsightsResponse> {
  return requestJson<InsightsResponse>('/insights');
}

/**
 * POST /api/insights: an AI wording template goes to the QNX referee. 200 = accepted, 422 = rejected
 * with reasons. Same G0-04 headers as /api/control. Never retried after a response (it is a write).
 */
export async function postInsight(text: string, onRetry?: () => void): Promise<InsightPostResponse> {
  const res = await fetchWithRetry(`${API_BASE}/insights`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Telltale-Driver': '1',
    },
    body: JSON.stringify({ text }),
  }, onRetry);
  if (res.status !== 200 && res.status !== 422) {
    throw new Error(`HTTP ${res.status} for /insights`);
  }
  return (await res.json()) as InsightPostResponse;
}

export function isLedgerVerifyPayload(
  payload: ControlResponse | LedgerVerifyResult,
): payload is LedgerVerifyResult {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    typeof (payload as LedgerVerifyResult).entries === 'number' &&
    'bad_entry' in payload
  );
}

export async function sendControl(action: ControlAction, onRetry?: () => void): Promise<{
  ok: boolean;
  pending?: boolean;
  verifyResult?: LedgerVerifyResult;
  error?: string;
}> {
  const raw = await requestJson<ControlResponse | LedgerVerifyResult>('/control', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telltale-Driver': '1',
    },
    body: JSON.stringify({ action }),
  }, onRetry);

  // Handle all §4 tamper_demo response shapes cleanly (direct ledger_verify object, nested verify, or {ok:true}).
  if (isLedgerVerifyPayload(raw)) {
    return { ok: true, verifyResult: raw };
  }
  if (raw.verify && isLedgerVerifyPayload(raw.verify)) {
    return { ok: raw.ok, pending: raw.pending, verifyResult: raw.verify, error: raw.error };
  }
  return { ok: raw.ok, pending: raw.pending, error: raw.error };
}
