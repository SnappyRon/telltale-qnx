import { ExplainerError, requestJson } from './http.js';
import { isRecord } from './types.js';

export interface Provider {
  generateInsight(prompt: string): Promise<string>;
}

export function firstText(parts: unknown, type?: 'text'): string {
  if (!Array.isArray(parts)) throw new ExplainerError('invalid-response');
  const part = parts.find(item => isRecord(item) && (type === undefined || item.type === type)
    && typeof item.text === 'string');
  if (!isRecord(part) || typeof part.text !== 'string') throw new ExplainerError('invalid-response');
  return part.text;
}

export function decodeTemplate(text: string): string {
  if (text.length > 4_096) throw new ExplainerError('invalid-response');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ExplainerError('invalid-response');
  }
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.text !== 'string') {
    throw new ExplainerError('invalid-response');
  }
  return value.text;
}

export async function requestProvider(
  fetchImpl: typeof fetch,
  url: string,
  key: string | undefined,
  keyHeader: string,
  body: object,
  headers: Record<string, string> = {},
): Promise<unknown> {
  if (!key) throw new ExplainerError('missing-key');
  const json = JSON.stringify(body);
  if (url.includes(key) || json.includes(key)) throw new ExplainerError('invalid-config');
  const response = await requestJson(fetchImpl, url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers, [keyHeader]: key },
    body: json,
  });
  return response.body;
}
