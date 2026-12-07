/** Gemini API client wrapper using built-in fetch */

import { AIConfig } from './types.js';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MAX_TOKENS = 1024;

interface GeminiGenerateContentRequest {
  contents: Array<{
    parts: Array<{ text: string }>;
  }>;
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
  };
  systemInstruction?: {
    parts: Array<{ text: string }>;
  };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content: {
      parts: Array<{ text: string }>;
    };
  }>;
  error?: {
    code: number;
    message: string;
    status: string;
  };
}

export class GeminiClient {
  private config: AIConfig;
  private apiKey: string | null = null;
  private model: string;

  constructor(config: AIConfig) {
    this.config = config;
    this.model = config.geminiModel || DEFAULT_MODEL;
    
    if (config.geminiApiKey && !config.mockMode) {
      this.apiKey = config.geminiApiKey;
    }
  }

  async generateInsight(prompt: string): Promise<string> {
    if (this.config.mockMode) {
      throw new Error('Mock mode should be handled before calling this method');
    }

    if (!this.apiKey) {
      throw new Error('Gemini client not initialized (missing GEMINI_API_KEY)');
    }

    const url = `${API_BASE}/models/${this.model}:generateContent`;
    
    const requestBody: GeminiGenerateContentRequest = {
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: MAX_TOKENS,
        responseMimeType: 'application/json',
      },
      systemInstruction: {
        parts: [{ text: "Today's date is 2026-12-05." }],
      },
    };

    let response: Response;
    
    // First attempt
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify(requestBody),
    });
    
    const responseBody = await response.json() as GeminiGenerateContentResponse;

    // Handle 429 (rate limit) or network errors -> idle
    if (response.status === 429 || !response.ok) {
      const errorMsg = responseBody.error?.message || `HTTP ${response.status}`;
      throw new Error(`Gemini API error: ${errorMsg}`);
    }

    // Check for valid response
    if (!responseBody.candidates || responseBody.candidates.length === 0) {
      throw new Error('Empty or unexpected response from Gemini');
    }

    const text = responseBody.candidates[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      throw new Error('Empty or unexpected response from Gemini');
    }

    return text;
  }

  static isAvailable(config: AIConfig): boolean {
    return config.mockMode || !!config.geminiApiKey;
  }
}