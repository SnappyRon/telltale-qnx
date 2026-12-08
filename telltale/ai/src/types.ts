export type Fact =
  | { id: 'F1'; count: number; count_live?: number; count_synthetic?: number; nights: number; seq_from: number; seq_to: number; chain_verified: boolean }
  | { id: 'F2'; trips: number; days: number }
  | { id: 'F3'; requests: number };

export type ExplainerProvider = 'gemini' | 'claude';

export interface AIConfig {
  factsUrl: string;
  insightsUrl: string;
  pollIntervalMs: number;
  provider: ExplainerProvider;
  anthropicApiKey?: string;
  geminiApiKey?: string;
  geminiModel?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
