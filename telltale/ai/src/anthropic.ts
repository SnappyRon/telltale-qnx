import { ExplainerError } from './http.js';
import { decodeTemplate, firstText, requestProvider, type Provider } from './provider.js';
import { isRecord } from './types.js';

export class AnthropicClient implements Provider {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generateInsight(prompt: string): Promise<string> {
    // Use the same fetch boundary as Gemini. The SDK retries and can log raw requests in debug mode.
    const body = await requestProvider(this.fetchImpl, 'https://api.anthropic.com/v1/messages', this.apiKey, 'x-api-key', {
      model: 'claude-opus-5-5',
      max_tokens: 1024,
      temperature: 0.1,
      messages: [{ role: 'user', content: prompt }],
    }, { 'anthropic-version': '2023-06-01' });
    if (!isRecord(body)) throw new ExplainerError('invalid-response');
    const template = decodeTemplate(firstText(body.content, 'text'));
    if (this.apiKey && template.includes(this.apiKey)) throw new ExplainerError('invalid-response');
    return template;
  }
}
