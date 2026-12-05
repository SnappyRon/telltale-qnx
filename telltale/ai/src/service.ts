/** Main AI explainer service */

import { AIConfig, Fact, InsightResponse } from './types.js';
import { buildPrompt, validateTemplate } from './prompt.js';
import { AnthropicClient } from './anthropic.js';
import { QnxApiClient } from './qnx-api.js';
import { getMockResponse, MockVariant, getAllMockResponses } from './mock.js';

export class AiExplainerService {
  private config: AIConfig;
  private qnxClient: QnxApiClient;
  private anthropicClient: AnthropicClient;
  private running: boolean = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private mockVariantIndex: number = 0;
  private mockVariants: MockVariant[] = ['valid', 'wrong_number', 'unknown_fact_id', 'coordinates'];

  constructor(config: AIConfig) {
    this.config = config;
    this.qnxClient = new QnxApiClient(config.factsUrl);
    this.anthropicClient = new AnthropicClient(config);
  }

  async start(): Promise<void> {
    if (this.running) return;

    if (!this.config.mockMode && !this.config.anthropicApiKey) {
      console.log('AI explainer idle (no key)');
      return;
    }

    this.running = true;
    console.log(`AI explainer started (mock=${this.config.mockMode})`);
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
      template = await this.anthropicClient.generateInsight(prompt);
    }

    const validation = validateTemplate(template);
    if (!validation.valid) {
      console.error(`Template validation failed: ${validation.reason}`);
      console.error(`Template: ${template}`);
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

  // For testing: run one cycle with all mock variants
  async runMockTestCycle(): Promise<{ accepted: number; rejected: number; reasons: string[] }> {
    const facts = await this.qnxClient.fetchFacts();
    const responses = getAllMockResponses(facts);
    let accepted = 0;
    let rejected = 0;
    const reasons: string[] = [];

    for (const [variant, template] of Object.entries(responses)) {
      console.log(`\n--- Testing ${variant} ---`);
      console.log(`Template: ${template}`);
      
      const validation = validateTemplate(template);
      if (!validation.valid) {
        console.log(`  Local validation failed: ${validation.reason}`);
        rejected++;
        reasons.push(`${variant}: ${validation.reason}`);
        continue;
      }

      try {
        const response: InsightResponse = await this.qnxClient.postInsight(template);
        if (response.accepted) {
          console.log(`  ACCEPTED: ${response.insight.id}`);
          accepted++;
        } else {
          console.log(`  REJECTED: ${response.reasons.join('; ')}`);
          rejected++;
          reasons.push(`${variant}: ${response.reasons.join('; ')}`);
        }
      } catch (error) {
        console.error(`  ERROR: ${error}`);
        rejected++;
        reasons.push(`${variant}: ${error}`);
      }
    }

    return { accepted, rejected, reasons };
  }
}

export function createConfigFromEnv(): AIConfig {
  return {
    factsUrl: process.env.FACTS_URL || 'http://localhost:9091',
    insightsUrl: process.env.INSIGHTS_URL || 'http://localhost:9091',
    pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '10000', 10),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    mockMode: process.env.AI_MOCK === '1',
  };
}