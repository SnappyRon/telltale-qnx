import { ExplainerError } from './http.js';
import { isRecord, type Fact } from './types.js';

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Project the known QNX fields with no coercion. Extra fields never cross this boundary. */
export function parseFacts(body: unknown): Fact[] {
  if (!isRecord(body) || !Array.isArray(body.facts) || body.facts.length > 3) {
    throw new ExplainerError('invalid-facts');
  }

  const facts: Fact[] = [];
  for (const row of body.facts) {
    if (!isRecord(row) || facts.some(fact => fact.id === row.id)) {
      throw new ExplainerError('invalid-facts');
    }

    const { id, kind, source, evidence, count, count_live, count_synthetic, nights, seq_from, seq_to, chain_verified, trips, days, requests } = row;
    if (id === 'F1' && kind === 'overnight_polling' && source === 'ledger' && evidence === 'signed-receipts'
        && isCount(count) && isCount(nights) && isCount(seq_from) && isCount(seq_to) && seq_from <= seq_to
        && typeof chain_verified === 'boolean') {
      facts.push({
        id, count, nights, seq_from, seq_to, chain_verified,
        count_live: isCount(count_live) ? count_live : undefined,
        count_synthetic: isCount(count_synthetic) ? count_synthetic : undefined,
      });
    } else if (id === 'F2' && kind === 'ble_following' && source === 'ble' && evidence === 'simulator-counter'
        && isCount(trips) && isCount(days)) {
      facts.push({ id, trips, days });
    } else if (id === 'F3' && kind === 'obd_location_requests' && source === 'obd' && evidence === 'simulator-counter'
        && isCount(requests)) {
      facts.push({ id, requests });
    } else {
      throw new ExplainerError('invalid-facts');
    }
  }
  // Canonical order and property layout keep equivalent snapshots from being billed again.
  return facts.sort((a, b) => a.id.localeCompare(b.id));
}
