/** HTTP client for QNX API */

import { Fact, FactsResponse, InsightRequest, InsightResponse } from './types.js';

export class QnxApiClient {
  private baseUrl: string;
  private lastFactsHash: string = '';

  constructor(baseUrl: string = 'http://localhost:9091') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async fetchFacts(): Promise<Fact[]> {
    const response = await fetch(`${this.baseUrl}/api/facts`);
    if (!response.ok) {
      throw new Error(`Failed to fetch facts: ${response.status} ${response.statusText}`);
    }
    const data = await response.json() as FactsResponse;
    return data.facts;
  }

  async postInsight(template: string): Promise<InsightResponse> {
    const request: InsightRequest = { text: template };
    const response = await fetch(`${this.baseUrl}/api/insights`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': this.baseUrl,
        'X-Telltale-Driver': '1',
      },
      body: JSON.stringify(request),
    });

    const data = await response.json() as InsightResponse;
    return data;
  }

  hasFactsChanged(facts: Fact[]): boolean {
    const hash = JSON.stringify(facts.map(f => f.id + ':' + JSON.stringify(f)));
    if (hash !== this.lastFactsHash) {
      this.lastFactsHash = hash;
      return true;
    }
    return false;
  }
}