import { AnthropicClient } from './anthropic.js';
import { GeminiClient } from './gemini.js';
import { ExplainerError } from './http.js';
import { buildPrompt, normalizeTemplate, validateTemplate } from './prompt.js';
import type { Provider } from './provider.js';
import { QnxApiClient, REFEREE_FEEDBACK, repairGuidance } from './qnx-api.js';
import type { AIConfig } from './types.js';

const MAX_SNAPSHOTS = 256;

export class AiExplainerService {
  private readonly qnxClient: QnxApiClient;
  private readonly provider: Provider;
  private readonly credential: string | undefined;
  private readonly snapshots = new Set<string>();
  private running = false;
  private polling = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly config: AIConfig, fetchImpl: typeof fetch = fetch) {
    this.credential = config.provider === 'gemini' ? config.geminiApiKey : config.anthropicApiKey;
    this.qnxClient = new QnxApiClient(config.factsUrl, config.insightsUrl, fetchImpl, this.credential);
    this.provider = config.provider === 'gemini'
      ? new GeminiClient(this.credential, config.geminiModel, fetchImpl)
      : new AnthropicClient(this.credential, fetchImpl);
  }

  async start(once = false): Promise<void> {
    if (this.running) return;
    if (!this.credential) {
      console.log('AI explainer idle (no key)');
      return;
    }
    this.running = true;
    await this.pollOnce(!once);
    if (once) this.stop();
    else this.schedulePoll();
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private schedulePoll(): void {
    if (!this.running) return;
    this.timer = setTimeout(async () => {
      await this.pollOnce();
      this.schedulePoll();
    }, this.config.pollIntervalMs);
  }

  async pollOnce(allowRetry = true): Promise<void> {
    if (!this.running || this.polling) return;
    this.polling = true;
    try {
      const facts = await this.qnxClient.fetchFacts();
      if (!this.running || facts.length === 0 || facts.some(fact => fact.id === 'F1' && !fact.chain_verified)) return;

      const snapshot = JSON.stringify(facts);
      if (this.snapshots.delete(snapshot)) {
        this.snapshots.add(snapshot);
        return;
      }
      // Record the attempt before contacting the provider, including snapshots that end idle.
      this.snapshots.add(snapshot);
      if (this.snapshots.size > MAX_SNAPSHOTS) {
        const oldest = this.snapshots.values().next();
        if (!oldest.done) this.snapshots.delete(oldest.value);
      }

      const prompt = buildPrompt(facts);
      const verdict = await this.submit(prompt);
      if (allowRetry && verdict?.accepted === false && this.running) {
        const guidance = repairGuidance(verdict.feedback);
        if (guidance.length) {
          await this.submit(prompt + '\n\nQNX referee feedback. Revise the template once using these instructions:\n' +
            guidance.join('\n'));
        }
      }
    } catch (error) {
      if (error instanceof ExplainerError && (error.code === 'network' || error.code === 'rate-limit')) {
        console.log('AI explainer idle (' + error.message + ')');
      } else {
        console.error(error instanceof ExplainerError
          ? 'AI explainer skipped snapshot (' + error.message + ')'
          : 'AI explainer skipped snapshot (unexpected failure)');
      }
    } finally {
      this.polling = false;
    }
  }

  private async submit(prompt: string) {
    const template = normalizeTemplate(await this.provider.generateInsight(prompt));
    if (!this.running) return;
    if ((this.credential && template.includes(this.credential)) || !validateTemplate(template).valid) {
      throw new ExplainerError('invalid-template');
    }

    const verdict = await this.qnxClient.postInsight(template);
    if (verdict.accepted) {
      console.log('Insight accepted by QNX');
    } else {
      console.log('Insight rejected by QNX: ' + verdict.feedback.map(code => REFEREE_FEEDBACK[code]).join(' '));
    }
    return verdict;
  }
}
