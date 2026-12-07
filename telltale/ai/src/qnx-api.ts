import { parseFacts } from './facts.js';
import { ExplainerError, requestJson } from './http.js';
import { isRecord, type Fact } from './types.js';

export type Verdict = { accepted: true } | { accepted: false; feedback: string[] };

function parseOrigin(value: string): string {
  let url: URL;
  try {
    // Reject paths before URL normalization can collapse a disguised path back to root.
    if (!/^https?:\/\/[^/?#\\\s]+\/?$/i.test(value) || value.includes('@')) throw new Error();
    url = new URL(value);
  } catch {
    throw new ExplainerError('invalid-config');
  }
  return url.origin;
}

// QNX reasons may contain submitted text. Classify known reasons into local instructions
// and discard the interpolated material before logging or giving feedback to the provider.
export function refereeFeedback(reasons: unknown): string[] {
  if (!Array.isArray(reasons) || reasons.length < 1 || reasons.length > 6 ||
      reasons.some(reason => typeof reason !== 'string' || !/^[\x20-\x7e]{1,95}$/.test(reason))) {
    throw new ExplainerError('invalid-response');
  }
  const feedback = new Set<string>();
  for (const reason of reasons) {
    if (/^number(?: word)? '[^']{1,28}' is not from a fact \(use a placeholder\)$/.test(reason)) {
      feedback.add('Use typed placeholders for numbers.');
    } else if (/^unknown fact id [A-Za-z0-9_.]{1,31}$/.test(reason) || reason === 'insight cites no fact') {
      feedback.add('Cite only the listed fact fields and include a fact reference.');
    } else if (reason === 'malformed receipt citation' || /^[A-Za-z0-9_.]{1,31} is not a receipt field$/.test(reason) ||
               /^receipt #\d{1,20} is not in a fact's range of the verified chain$/.test(reason)) {
      feedback.add('Use a listed receipt placeholder inside a citation.');
    } else if (/^unit '[a-z]{1,30}' after a rendered value \(placeholders include their unit\)$/.test(reason)) {
      feedback.add('Leave off units after rendered values.');
    } else if (/^word '[a-z']{1,30}' is not in the allowed vocabulary$/.test(reason) ||
               /^(?:single letter|uppercase token|capitalised word|mixed-case token) '[A-Za-z']{1,30}' is not allowed(?: here| \(e\.g\. Roman numerals\))?$/.test(reason)) {
      feedback.add('Use simple words from the example and permitted casing.');
    } else if (reason === 'malformed placeholder' || reason === 'insight too long') {
      feedback.add('Use the exact placeholder syntax and keep the template short.');
    } else if (/^symbol '[^']{1,30}' is not allowed \(punctuation allow-list\)$/.test(reason)) {
      feedback.add('Use only the punctuation shown in the accepted example.');
    }
  }
  return [...feedback];
}

export class QnxApiClient {
  private readonly factsOrigin: string;
  private readonly insightsOrigin: string;

  constructor(
    factsUrl: string,
    insightsUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
    credential?: string,
  ) {
    if (credential && (factsUrl.includes(credential) || insightsUrl.includes(credential))) {
      throw new ExplainerError('invalid-config');
    }
    this.factsOrigin = parseOrigin(factsUrl);
    this.insightsOrigin = parseOrigin(insightsUrl);
  }

  async fetchFacts(): Promise<Fact[]> {
    const response = await requestJson(this.fetchImpl, this.factsOrigin + '/api/facts', { method: 'GET' });
    return parseFacts(response.body);
  }

  async postInsight(text: string): Promise<Verdict> {
    const { status, body } = await requestJson(this.fetchImpl, this.insightsOrigin + '/api/insights', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': this.insightsOrigin,
        'X-Telltale-Driver': '1',
      },
      body: JSON.stringify({ text }),
    }, [200, 422]);
    if (isRecord(body)) {
      if (status === 200 && body.accepted === true) return { accepted: true };
      if (status === 422 && body.accepted === false) {
        return { accepted: false, feedback: refereeFeedback(body.reasons) };
      }
    }
    throw new ExplainerError('invalid-response');
  }
}
