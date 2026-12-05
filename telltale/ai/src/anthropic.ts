/** Anthropic API client wrapper */

import { Anthropic } from '@anthropic-ai/sdk';
import { AIConfig } from './types.js';

const MODEL_ID = 'claude-opus-5-5';
const API_VERSION = '2026-10-21';
const MAX_TOKENS = 1024;

export class AnthropicClient {
  private client: Anthropic | null = null;
  private config: AIConfig;

  constructor(config: AIConfig) {
    this.config = config;
    if (config.anthropicApiKey && !config.mockMode) {
      this.client = new Anthropic({
        apiKey: config.anthropicApiKey,
        defaultHeaders: {
          'anthropic-version': API_VERSION,
        },
      });
    }
  }

  async generateInsight(prompt: string): Promise<string> {
    if (this.config.mockMode) {
      throw new Error('Mock mode should be handled before calling this method');
    }

    if (!this.client) {
      throw new Error('Anthropic client not initialized (missing ANTHROPIC_API_KEY)');
    }

    const response = await this.client.messages.create({
      model: MODEL_ID,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: 'user', content: prompt },
      ],
      system: [
        { type: 'text', text: 'Today\'s date is 2026-12-05.' },
      ],
    });

    if (response.content.length === 0 || response.content[0].type !== 'text') {
      throw new Error('Empty or unexpected response from Claude');
    }

    return response.content[0].text.trim();
  }

  static isAvailable(config: AIConfig): boolean {
    return config.mockMode || !!config.anthropicApiKey;
  }
}