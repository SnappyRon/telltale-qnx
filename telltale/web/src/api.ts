import type {
  ControlAction,
  ControlResponse,
  HistoryResponse,
  LedgerResponse,
  LedgerVerifyResult,
  TelltaleState,
} from './types';

// Strictly relative URLs ('./api/...') so the static dist/ bundle works at root or subpath
// on tt_httpd (:9090) or any same-origin static server without hardcoded origins.
const API_BASE = './api';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });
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

export async function sendControl(action: ControlAction): Promise<{
  ok: boolean;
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
  });

  // Handle all §4 tamper_demo response shapes cleanly (direct ledger_verify object, nested verify, or {ok:true}).
  if (isLedgerVerifyPayload(raw)) {
    return { ok: true, verifyResult: raw };
  }
  if (raw.verify && isLedgerVerifyPayload(raw.verify)) {
    return { ok: raw.ok, verifyResult: raw.verify, error: raw.error };
  }
  return { ok: raw.ok, error: raw.error };
}
