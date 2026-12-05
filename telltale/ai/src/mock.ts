/** Mock LLM responses for AI_MOCK=1 testing */

import { Fact } from './types.js';

export type MockVariant = 'valid' | 'wrong_number' | 'unknown_fact_id' | 'coordinates';

export function getMockResponse(variant: MockVariant, facts: Fact[]): string {
  const f1 = facts.find(f => f.id === 'F1');
  const f2 = facts.find(f => f.id === 'F2');
  const f3 = facts.find(f => f.id === 'F3');

  const count = f1?.count ?? 504;
  const nights = f1?.nights ?? 7;
  const seqFrom = f1?.seq_from ?? 2624;
  const seqTo = f1?.seq_to ?? 4971;
  const windowEndH = f1?.window_end_h ?? 5;
  const tag = f2?.tag ?? 'unknown-1';
  const trips = f2?.trips ?? 3;
  const days = f2?.days ?? 1;
  const device = f3?.device ?? 'unknown-dongle';
  const uid = f3?.uid ?? 271;
  const requests = f3?.requests ?? 1;
  const status = f3?.status ?? 'blocked';

  switch (variant) {
    case 'valid':
      return `While you slept, the cloud read your car's location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}]).`;
    
    case 'wrong_number':
      return `The cloud read your location 47 times on {F1.nights} nights.`;
    
    case 'unknown_fact_id':
      return `It happened {F9.count} times while you were asleep.`;
    
    case 'coordinates':
      return `Your car was at -33.8688,151.2093 on {F1.nights} nights.`;
    
    default:
      throw new Error(`Unknown mock variant: ${variant}`);
  }
}

export function getAllMockResponses(facts: Fact[]): Record<MockVariant, string> {
  return {
    valid: getMockResponse('valid', facts),
    wrong_number: getMockResponse('wrong_number', facts),
    unknown_fact_id: getMockResponse('unknown_fact_id', facts),
    coordinates: getMockResponse('coordinates', facts),
  };
}