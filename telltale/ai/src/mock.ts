/** Mock LLM responses for AI_MOCK=1 testing */

import { Fact } from './types.js';

export type MockVariant = 'valid' | 'number_word' | 'wrong_slot' | 'coordinates';

export function getMockResponse(variant: MockVariant, facts: Fact[]): string {
  switch (variant) {
    case 'valid':
      // Valid template per G3a: typed placeholders with NO units after them
      return "the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])";
    
    case 'number_word':
      // Number word "one hundred" - referee rejects number words
      return "the cloud received your car's location one hundred times";
    
    case 'wrong_slot':
      // Wrong-slot: {F1.nights} where {F1.count} goes, {F1.count} where {F1.nights} goes
      return "the cloud received your car's location under {F1.nights} on {F1.count} (from receipt [#{F1.seq_from}])";
    
    case 'coordinates':
      // Coordinates - referee rejects coordinate-like numbers
      return 'your car was at -33.8688,151.2093';
    
    default:
      throw new Error(`Unknown mock variant: ${variant}`);
  }
}

export function getAllMockResponses(facts: Fact[]): Record<MockVariant, string> {
  return {
    valid: getMockResponse('valid', facts),
    number_word: getMockResponse('number_word', facts),
    wrong_slot: getMockResponse('wrong_slot', facts),
    coordinates: getMockResponse('coordinates', facts),
  };
}