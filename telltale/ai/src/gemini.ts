import { DEFAULT_GEMINI_MODEL } from './config.js';
import { ExplainerError } from './http.js';
import { decodeTemplate, firstText, requestProvider, type Provider } from './provider.js';
import { isRecord } from './types.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

export class GeminiClient implements Provider {
  private readonly url: string;

  constructor(
    private readonly apiKey: string | undefined,
    model = DEFAULT_GEMINI_MODEL,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!/^gemini-[a-z0-9][a-z0-9.-]*$/.test(model) || model.length > 80) {
      throw new ExplainerError('invalid-config');
    }
    this.url = API_BASE + model + ':generateContent';
  }

  async generateInsight(prompt: string): Promise<string> {
    const body = await requestProvider(this.fetchImpl, this.url, this.apiKey, 'x-goog-api-key', {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: { text: { type: 'STRING' } },
          required: ['text'],
        },
      },
    });
    const candidate = isRecord(body) && Array.isArray(body.candidates) ? body.candidates[0] : undefined;
    if (!isRecord(candidate) || !isRecord(candidate.content)) throw new ExplainerError('invalid-response');
    const template = decodeTemplate(firstText(candidate.content.parts));
    if (this.apiKey && template.includes(this.apiKey)) throw new ExplainerError('invalid-response');
    return template;
  }
}
