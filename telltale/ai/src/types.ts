/** Telltale AI explainer types - matches QNX contract schemas */

export interface Fact {
  id: string;
  kind: 'overnight_polling' | 'ble_following' | 'obd_location_requests';
  source: 'ledger' | 'ble' | 'obd';
  evidence: 'signed-receipts' | 'simulator-counter';
  count?: number;
  nights?: number;
  seq_from?: number;
  seq_to?: number;
  window_start_h?: number;
  window_end_h?: number;
  synthetic?: boolean;
  chain_verified?: boolean;
  trips?: number;
  days?: number;
  requests?: number;
  uid?: number;
  tag?: string;
  device?: string;
  status?: string;
  first_ts_ms?: number;
  last_ts_ms?: number;
}

export interface FactsResponse {
  facts: Fact[];
}

export interface InsightRequest {
  text: string;
}

export interface InsightAccepted {
  accepted: true;
  insight: {
    id: string;
    source: 'ai' | 'rules';
    facts: string;
    text: string;
    ts_ms: number;
  };
}

export interface InsightRejected {
  accepted: false;
  reasons: string[];
}

export type InsightResponse = InsightAccepted | InsightRejected;

export type ExplainerProvider = 'gemini' | 'claude';

export interface AIConfig {
  factsUrl: string;
  insightsUrl: string;
  pollIntervalMs: number;
  provider: ExplainerProvider;
  anthropicApiKey?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  mockMode: boolean;
}