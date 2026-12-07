/** Main AI explainer service */

import { AIConfig, ExplainerProvider, Fact, InsightResponse } from './types.js';
import { buildPrompt, validateTemplate } from './prompt.js';
import { AnthropicClient } from './anthropic.js';
import { GeminiClient } from './gemini.js';
import { QnxApiClient } from './qnx-api.js';
import { getMockResponse, MockVariant, getAllMockResponses } from './mock.js';

export class AiExplainerService {
  private config: AIConfig;
  private qnxClient: QnxApiClient;
  private anthropicClient: AnthropicClient;
  private geminiClient: GeminiClient;
  private running: boolean = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private mockVariantIndex: number = 0;
  private mockVariants: MockVariant[] = ['valid', 'number_word', 'wrong_slot', 'coordinates'];
  private lastFactsSnapshot: string = '';

  constructor(config: AIConfig) {
    this.config = config;
    this.qnxClient = new QnxApiClient(config.factsUrl);
    this.anthropicClient = new AnthropicClient(config);
    this.geminiClient = new GeminiClient(config);
  }

  async start(): Promise<void> {
    if (this.running) return;

    const hasKey = this.config.provider === 'gemini' 
      ? this.config.geminiApiKey 
      : this.config.anthropicApiKey;

    if (!this.config.mockMode && !hasKey) {
      console.log('AI explainer idle (no key)');
      return;
    }

    this.running = true;
    console.log(`AI explainer started (mock=${this.config.mockMode}, provider=${this.config.provider})`);
    await this.pollOnce();
    this.schedulePoll();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    console.log('AI explainer stopped');
  }

  private schedulePoll(): void {
    if (!this.running) return;
    this.pollTimer = setTimeout(() => {
      this.pollOnce().catch(err => console.error('Poll error:', err)).finally(() => this.schedulePoll());
    }, this.config.pollIntervalMs);
  }

  private async pollOnce(): Promise<void> {
    try {
      const facts = await this.qnxClient.fetchFacts();
      
      if (!this.qnxClient.hasFactsChanged(facts)) {
        return; // No new facts
      }

      console.log(`New facts detected: ${facts.map(f => f.id).join(', ')}`);
      await this.processFacts(facts);
    } catch (error) {
      if (error instanceof TypeError && error.message.includes('fetch')) {
        console.log('AI explainer idle (no network)');
      } else {
        console.error('Failed to fetch facts:', error);
      }
    }
  }

  private async processFacts(facts: Fact[]): Promise<void> {
    const prompt = buildPrompt(facts);
    let template: string;

    if (this.config.mockMode) {
      const variant = this.mockVariants[this.mockVariantIndex % this.mockVariants.length];
      this.mockVariantIndex++;
      template = getMockResponse(variant, facts);
      console.log(`Mock mode: using ${variant} template`);
    } else {
      template = await this.callProviderWithRetry(prompt);
    }

    const validation = validateTemplate(template);
    if (!validation.valid) {
      console.error(`Template validation failed: ${validation.reason}`);
      console.error(`Template: ${template}`);
      return;
    }

    // In mock mode, don't POST to live target (Captain HOLD)
    if (this.config.mockMode) {
      console.log(`[MOCK] Would POST: ${template}`);
      return;
    }

    try {
      const response: InsightResponse = await this.qnxClient.postInsight(template);
      
      if (response.accepted) {
        console.log(`Insight accepted: ${response.insight.id} (facts: ${response.insight.facts})`);
        console.log(`  Text: ${response.insight.text}`);
      } else {
        console.log(`Insight rejected: ${response.reasons.join('; ')}`);
      }
    } catch (error) {
      console.error('Failed to post insight:', error);
    }
  }

  private async callProviderWithRetry(prompt: string): Promise<string> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (this.config.provider === 'gemini') {
          return await this.geminiClient.generateInsight(prompt);
        } else {
          return await this.anthropicClient.generateInsight(prompt);
        }
      } catch (error) {
        lastError = error as Error;
        
        // On 429 or network error, go idle (don't retry)
        if (error instanceof Error && (
          error.message.includes('429') || 
          error.message.includes('network') ||
          error.message.includes('fetch')
        )) {
          console.log(`AI explainer idle (${error.message})`);
          throw error; // Don't retry
        }
        
        // If rejected by referee, retry once with referee reasons
        if (attempt === 0 && error instanceof Error && error.message.includes('rejected')) {
          // Add referee reasons to prompt for retry
          const retryPrompt = `${prompt}\n\nPrevious attempt was rejected by QNX referee. Reasons: ${error.message}. Please fix and try again.`;
          try {
            if (this.config.provider === 'gemini') {
              return await this.geminiClient.generateInsight(retryPrompt);
            } else {
              return await this.anthropicClient.generateInsight(retryPrompt);
            }
          } catch (retryError) {
            lastError = retryError as Error;
          }
        }
      }
    }
    
    throw lastError;
  }

  // For testing: run one cycle with all mock variants (LOCAL ONLY - no network)
  async runMockTestCycle(): Promise<{ accepted: number; rejected: number; reasons: string[] }> {
    const facts = await this.qnxClient.fetchFacts();
    const responses = getAllMockResponses(facts);
    let accepted = 0;
    let rejected = 0;
    const reasons: string[] = [];

    for (const [variant, template] of Object.entries(responses)) {
      console.log(`\n--- Testing ${variant} ---`);
      console.log(`Template: ${template}`);
      
      // Local validation only (no live POST per Captain HOLD)
      const validation = validateTemplate(template);
      if (validation.valid) {
        console.log(`  LOCAL VALIDATION: PASS (would be accepted by QNX referee)`);
        accepted++;
      } else {
        console.log(`  LOCAL VALIDATION: FAIL - ${validation.reason}`);
        rejected++;
        reasons.push(`${variant}: ${validation.reason}`);
      }
    }

    return { accepted, rejected, reasons };
  }
}

export function createConfigFromEnv(): AIConfig {
  const provider = (process.env.EXPLAINER_PROVIDER as 'gemini' | 'claude') || 'gemini';
  
  return {
    factsUrl: process.env.FACTS_URL || 'http://localhost:9091',
    insightsUrl: process.env.INSIGHTS_URL || 'http://localhost:9091',
    pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '10000', 10),
    provider,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    geminiApiKey: process.env.GEMINI_API_KEY,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    mockMode: process.env.AI_MOCK === '1',
  };
}