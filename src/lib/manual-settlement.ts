import { z } from 'zod';

export const manualSettlementSchema = z.object({
  action: z.literal('manualSettle'),
  id: z.uuid(),
  outcome: z.enum(['Completed', 'Failed']),
  note: z.string().trim().min(1, 'اكتب ملاحظة توضح سبب التسوية').max(2000),
});

/** Only unresolved orders without an operation id can be closed manually. */
export function canManuallySettle(tx: { operation_id: string | null; status: string; local_status: string; created_at: string }, now = Date.now()) {
  return !tx.operation_id && ['Unknown', 'Pending', 'Processing'].includes(tx.status)
    && !['submitting', 'manual_settled'].includes(tx.local_status)
    && Date.parse(tx.created_at) <= now - 60_000;
}