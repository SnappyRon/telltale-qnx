const messages = {
  'missing-key': 'no key',
  'invalid-config': 'invalid explainer configuration',
  'invalid-facts': 'invalid QNX facts',
  'network': 'no network',
  'rate-limit': 'rate limited',
  'redirect': 'redirect refused',
  'http': 'unexpected HTTP status',
  'invalid-response': 'invalid response',
  'invalid-template': 'invalid insight template',
} as const;

type ErrorCode = keyof typeof messages;

export class ExplainerError extends Error {
  constructor(readonly code: ErrorCode) {
    super(messages[code]);
    this.name = 'ExplainerError';
  }
}

// Never propagate the native exception, message, URL, body, headers or cause.
export async function requestJson(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  acceptedStatuses: readonly number[] = [200],
): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetchImpl(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ExplainerError('network');
  }
  const status = response.status;
  if (!acceptedStatuses.includes(status)) {
    // Discard redirect/error bodies unread. A provider can echo arbitrary text in them.
    await response.body?.cancel().catch(() => {});
    if (status === 429) throw new ExplainerError('rate-limit');
    if (status >= 300 && status < 400) throw new ExplainerError('redirect');
    throw new ExplainerError('http');
  }
  try {
    return { status, body: await response.json() };
  } catch (error) {
    throw new ExplainerError(error instanceof SyntaxError ? 'invalid-response' : 'network');
  }
}
