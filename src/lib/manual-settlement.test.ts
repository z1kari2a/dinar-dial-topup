import { describe, expect, it } from 'vitest';
import { canManuallySettle, manualSettlementSchema } from './manual-settlement';

const now = Date.parse('2026-12-04T15:16:00Z');
const tx = { operation_id: null, status: 'Unknown', local_status: 'unconfirmed', created_at: '2026-12-04T15:14:00Z' };
describe('manual settlement rules', () => {
  it('accepts both success and failure outcomes', () => {
    for (const outcome of ['Completed', 'Failed']) expect(manualSettlementSchema.safeParse({ action: 'manualSettle', id: '3f0d8a3e-6a0b-4d0f-9a55-2f1f7e0c9b11', outcome, note: 'راجعت سجل العملية' }).success).toBe(true);
  });
  it('requires a nonempty administrator note', () => {
    expect(manualSettlementSchema.safeParse({ action: 'manualSettle', id: '3f0d8a3e-6a0b-4d0f-9a55-2f1f7e0c9b11', outcome: 'Failed', note: '   ' }).success).toBe(false);
  });
  it('only permits unresolved orders without a provider id', () => {
    expect(canManuallySettle(tx, now)).toBe(true);
    expect(canManuallySettle({ ...tx, operation_id: 'operation-1' }, now)).toBe(false);
  });
  it('prevents a second settlement of either final outcome', () => {
    for (const status of ['Completed', 'Failed']) expect(canManuallySettle({ ...tx, status }, now)).toBe(false);
    expect(canManuallySettle({ ...tx, local_status: 'manual_settled' }, now)).toBe(false);
  });
  it('prevents settlement while a request is being sent or is less than a minute old', () => {
    expect(canManuallySettle({ ...tx, local_status: 'submitting' }, now)).toBe(false);
    expect(canManuallySettle({ ...tx, created_at: '2026-12-04T15:15:30Z' }, now)).toBe(false);
  });
});