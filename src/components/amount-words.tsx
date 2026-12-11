import { amountInDarja } from '@/lib/money-words';

export function AmountWords({ amount }: { amount: string | number | null }) {
  const words = amountInDarja(amount);
  if (!words) return null;
  return <p role="status" aria-label="المبلغ بالدارجة" className="mt-2 break-words text-sm font-semibold text-primary">{words}</p>;
}