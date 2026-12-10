import { describe, expect, it, beforeEach } from 'vitest';
import { DEMO_LEADS } from '../../data/demoData';
import { convertLeadToClient } from './leadsService';

describe('convertLeadToClient (demo)', () => {
  beforeEach(() => {
    for (const lead of DEMO_LEADS) {
      delete (lead as { converted_client_id?: string }).converted_client_id;
      if (lead.status === 'won') lead.status = 'new';
    }
  });

  it('creates client and links lead without duplicate on second call', async () => {
    const lead = DEMO_LEADS[0];
    const brokerId = lead.broker_id ?? 'demo-broker';
    const first = await convertLeadToClient(brokerId, lead.id, { mode: 'new' });
    expect(first.created).toBe(true);
    expect(first.clientId).toBeTruthy();

    const second = await convertLeadToClient(brokerId, lead.id, { mode: 'new' });
    expect(second.created).toBe(false);
    expect(second.clientId).toBe(first.clientId);
  });
});