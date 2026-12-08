import { ExplainerError } from './http.js';
import { ACCEPTED_TEMPLATE, validateTemplate } from './prompt.js';
import { REFEREE_FEEDBACK, type QnxApiClient } from './qnx-api.js';

export const MOCK_TEMPLATES = {
  valid: ACCEPTED_TEMPLATE,
  wrong_number: "Telltale recorded 47 for the cloud on {F1.nights}.",
  unknown_fact: "Telltale recorded {F9.count} for the cloud on {F1.nights}.",
  coordinates: "Telltale recorded -33.8688,151.2093 for the cloud on {F1.nights}.",
} as const;

function writeVerdict(variant: string, accepted: boolean, reasons: string[]) {
  console.log(variant + ': ' + (accepted ? 'accepted' : 'rejected' + (reasons.length ? ' - ' + reasons.join(' ') : '')));
}

export function runOfflineMock(): boolean {
  let accepted = 0;
  let rejected = 0;
  let matches = true;
  for (const [variant, template] of Object.entries(MOCK_TEMPLATES)) {
    const validation = validateTemplate(template);
    writeVerdict(variant, validation.valid, validation.valid ? [] : [validation.reason]);
    matches &&= validation.valid === (variant === 'valid');
    if (validation.valid) accepted++;
    else rejected++;
  }
  console.log('Offline validation: ' + accepted + ' accepted / ' + rejected + ' rejected');
  return matches && accepted === 1 && rejected === 3;
}

// Run separately after the Captain clears the live QNX gate. Fixtures go straight to the
// referee so this records QNX's verdicts, including the deliberately invalid templates.
export async function runRefereeFixtures(client: QnxApiClient): Promise<boolean> {
  const facts = await client.fetchFacts();
  if (!facts.some(fact => fact.id === 'F1' && fact.chain_verified)) {
    throw new ExplainerError('invalid-facts');
  }
  let accepted = 0;
  let rejected = 0;
  let matches = true;
  for (const [variant, template] of Object.entries(MOCK_TEMPLATES)) {
    const verdict = await client.postInsight(template);
    writeVerdict(variant, verdict.accepted,
      verdict.accepted ? [] : verdict.feedback.map(code => REFEREE_FEEDBACK[code]));
    if (verdict.accepted) {
      accepted++;
      matches &&= variant === 'valid';
    } else {
      rejected++;
      matches &&= variant !== 'valid' && verdict.feedback.some(code => code !== 'unclassified');
    }
  }
  console.log('QNX referee: ' + accepted + ' accepted / ' + rejected + ' rejected');
  return matches && accepted === 1 && rejected === 3;
}
