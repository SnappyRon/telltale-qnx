import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { parseEnv } from 'node:util';
import { ExplainerError } from './http.js';
import type { AIConfig } from './types.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function resolveGeminiKey(
  env: NodeJS.ProcessEnv,
  readFile: (file: string, encoding: 'utf8') => string = readFileSync,
  home = homedir,
): string | undefined {
  if (env.GEMINI_API_KEY?.trim()) return env.GEMINI_API_KEY.trim();
  try {
    let file = env.GEMINI_ENV_FILE;
    if (!file) {
      const directory = home();
      if (!isAbsolute(directory)) return;
      file = join(directory, '.config', 'telltale', 'gemini.env');
    }
    // Parse dotenv data without executing it or importing other settings into the environment.
    return parseEnv(readFile(file, 'utf8')).GEMINI_API_KEY?.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function createConfigFromEnv(env: NodeJS.ProcessEnv): AIConfig {
  const provider = env.EXPLAINER_PROVIDER || 'gemini';
  const pollIntervalMs = Number(env.POLL_INTERVAL_MS || '10000');
  if ((provider !== 'gemini' && provider !== 'claude') ||
      !Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1 || pollIntervalMs > 2_147_483_647) {
    throw new ExplainerError('invalid-config');
  }
  const factsUrl = env.FACTS_URL || 'http://localhost:9091';
  return {
    factsUrl,
    insightsUrl: env.INSIGHTS_URL || factsUrl,
    pollIntervalMs,
    provider,
    geminiModel: env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL,
  };
}
