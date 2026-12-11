import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export type Transaction = Tables<'transactions'>;
export type ApiLog = Tables<'api_logs'>;
export const operators = { mobilis: 'موبيليس', djezzy: 'جيزي', ooredoo: 'أوريدو' };
export const offers = { prepaid: 'دفع مسبق (prepaid)', postpaid: 'دفع لاحق (postpaid)' };
export const rechargeSchema = z.object({
  internalId: z.uuid(),
  phone: z.string().regex(/^0[567]\d{8}$/, 'أدخل رقم هاتف جزائري من 10 أرقام يبدأ بـ 05 أو 06 أو 07'),
  operator: z.enum(['mobilis', 'djezzy', 'ooredoo']),
  amount: z.number().positive('أدخل مبلغاً أكبر من صفر').finite(),
  offer: z.string().trim().min(1, 'اختر العرض').max(120),
  confirmed: z.literal(true),
});
export const MIN_PASSWORD = 8;
export const POLL_INTERVAL = 7000;
export const MAX_CHECKS = 20;
export function actualStatus(value: unknown): string {
  if (typeof value !== 'string') return 'Unknown';
  return ['Pending', 'Processing', 'Completed', 'Failed'].find(s => s.toLowerCase() === value.toLowerCase()) ?? 'Unknown';
}
/** Reads the answer to the recharge POST: only an explicit JSON refusal (4xx + error status, no operation id) means nothing was charged. */
export function postOutcome(httpStatus: number | null, body: Record<string, unknown>): 'accepted' | 'rejected' | 'uncertain' {
  if (typeof body['operation_id'] === 'string' && body['operation_id']) return 'accepted';
  const refused = typeof body['status'] === 'string' && ['error', 'failed'].includes(body['status'].toLowerCase());
  return httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && refused ? 'rejected' : 'uncertain';
}
export function isFinal(status: string) { return status === 'Completed' || status === 'Failed'; }
export function redact(value: unknown, secret = ''): import('@/integrations/supabase/types').Json {
  if (typeof value === 'string') return secret ? value.split(secret).join('[REDACTED]') : value;
  if (Array.isArray(value)) return value.map(v => redact(v, secret));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, /secret|encrypted_sk|token|authorization|password|api.?key/i.test(k) ? '[REDACTED]' : redact(v, secret)]));
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  return null;
}
export function statusLabel(s: string) {
  return ({ Completed:'ناجحة', Failed:'فاشلة', Pending:'قيد الانتظار', Processing:'قيد المعالجة', Unknown:'غير مؤكدة', Created:'لم تُرسل' } as Record<string,string>)[s] ?? 'غير مؤكدة';
}
export function dateText(d: string | null | undefined) { return d ? new Date(d).toLocaleString('ar-DZ', {dateStyle:'medium',timeStyle:'short'}) : '—'; }
/** Only these two provider states are still moving; anything else stops automatic re-checks. */
export function needsPolling(status: string) { return status === 'Pending' || status === 'Processing'; }
export function toCsv(rows: Transaction[]) {
  const cell = (v: unknown) => {
    let text = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const head = ['created_at','internal_id','operation_id','transaction_id','phone','operator','amount','offer','sofizpay_status','local_status','status_message','verification_count','last_verified_at'];
  const lines = rows.map(r => [r.created_at,r.id,r.operation_id,r.transaction_id,r.phone,r.operator,r.amount,r.offer,r.status,r.local_status,r.status_message,r.verification_count,r.last_verified_at].map(cell).join(','));
  return [head.join(','), ...lines].join('\r\n');
}

/** Usual operator for a number's prefix; numbers can be ported, so this is only the starting choice. */
export function operatorForPhone(phone: string): keyof typeof operators | null {
  if (phone.startsWith('05')) return 'ooredoo';
  if (phone.startsWith('06')) return 'mobilis';
  if (phone.startsWith('07')) return 'djezzy';
  return null;
}
export const QUICK_AMOUNTS = [50, 100, 200, 500, 1000, 1300, 1500, 2000];
/** Shortcut amounts that fit the limits saved in settings. */
export function quickAmounts(min: number | null, max: number | null) {
  return QUICK_AMOUNTS.filter(a => (min === null || a >= min) && (max === null || a <= max));
}
export type Product = { name: string; price: string; operator?: string; offer?: string };
/** The no-search endpoint returns family names only, without package prices or purchase codes. */
export function parseProductFamilies(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap(item => {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return typeof row['name'] === 'string' && row['name'].trim() ? [row['name'].trim()] : [];
  }))];
}
/** Reads a searched SofizPay catalogue answer, dropping anything that is not a name with a price. */
export function parseProducts(value: unknown): Product[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const name = row['name']; const price = row['price'];
    return typeof name === 'string' && name.trim() && (typeof price === 'string' || typeof price === 'number') && Number.isFinite(Number(price)) ? [{ name: name.trim(), price: String(price), ...(typeof row['operator'] === 'string' ? { operator: row['operator'] } : {}), ...(typeof row['offer'] === 'string' ? { offer: row['offer'] } : {}) }] : [];
  });
}
/** Groups catalogue lines by product family: the words before the first number, folded into the shortest family that starts them. */
export function groupProducts(products: Product[]) {
  const stem = (name: string) => (name.match(/^(.*?)(?=\s+\d)/)?.[1] ?? name).replace(/[\s-]+$/, '').trim() || name;
  const stems = [...new Set(products.map(p => stem(p.name)))].sort((a, b) => a.length - b.length);
  const family = (name: string) => { const own = stem(name); return stems.find(s => own === s || own.startsWith(`${s} `)) ?? own; };
  const groups = new Map<string, Product[]>();
  for (const product of products) { const key = family(product.name); groups.set(key, [...(groups.get(key) ?? []), product]); }
  return [...groups].map(([name, items]) => ({ name, items: [...items].sort((a, b) => Number(a.price) - Number(b.price)) })).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
}

/** Display names for every operator code a transaction can carry. */
export const operatorNames: Record<string, string> = { ...operators, idoom: 'Idoom', games: 'الألعاب والتطبيقات', bills: 'الفواتير', sonelgaz: 'سونلغاز', AT: 'اتصالات الجزائر', ade: 'الجزائرية للمياه', seaal: 'سيال', pubg: 'PUBG', freefire: 'Free Fire', playstation: 'PlayStation', xbox: 'Xbox' };
export function operatorName(code: string) { return operatorNames[code] ?? code; }
export const idoomServices = {
  '4g': { label: 'Idoom 4G', code: '4G', digits: 10 },
  adsl: { label: 'Idoom ADSL', code: 'ADSL', digits: 9 },
} as const;
export type IdoomService = keyof typeof idoomServices;
/** The only amounts SofizPay documents for Idoom. */
export const IDOOM_AMOUNTS = [500, 1000, 2000, 3000, 5000, 10000];
/** Offer text SofizPay expects, e.g. "IDOOM 4G 1000". */
export function idoomOffer(service: IdoomService, amount: number) { return `IDOOM ${idoomServices[service].code} ${amount}`; }
export function offerName(offer: string) { return (offers as Record<string, string>)[offer] ?? offer; }
export const internetSchema = z.object({
  internalId: z.uuid(),
  service: z.enum(['4g', 'adsl']),
  phone: z.string(),
  amount: z.number().refine(a => IDOOM_AMOUNTS.includes(a), 'اختر أحد مبالغ Idoom المتاحة'),
  confirmed: z.literal(true),
}).superRefine((value, ctx) => {
  const digits = idoomServices[value.service].digits;
  if (!new RegExp(`^0\\d{${digits - 1}}$`).test(value.phone)) ctx.addIssue({ code: 'custom', path: ['phone'], message: `أدخل رقم ${idoomServices[value.service].label} من ${digits} أرقام يبدأ بـ 0` });
});

/** Everything a customer can be given a profit rate on. */
export const PRODUCTS = ['mobilis', 'djezzy', 'ooredoo', 'idoom', 'games', 'bills'] as const;
export type ProductCode = (typeof PRODUCTS)[number];
const percent = z.number().min(0, 'النسبة لا تقل عن 0').max(100, 'النسبة لا تزيد عن 100');
export const ratesSchema = z.object({ mobilis: percent, djezzy: percent, ooredoo: percent, idoom: percent, games: percent.default(0), bills: percent.default(0) });
export type Rates = z.infer<typeof ratesSchema>;
/** Reads stored rates; a missing or broken product counts as 0%. */
export function readRates(value: unknown): Rates {
  const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const one = (code: ProductCode) => { const n = Number(row[code]); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 0; };
  return { mobilis: one('mobilis'), djezzy: one('djezzy'), ooredoo: one('ooredoo'), idoom: one('idoom'), games: one('games'), bills: one('bills') };
}
/** The customer's profit on one recharge: the full amount is charged and this share is owed back to him. */
export function profitFor(amount: number, ratePercent: number) { return Math.round(amount * ratePercent) / 100; }
export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('أدخل بريداً إلكترونياً صحيحاً')),
  name: z.string().trim().max(80),
  phone: z.string().trim().max(20).regex(/^[0-9+ ]*$/, 'رقم الهاتف أرقام فقط').default(''),
  rates: ratesSchema,
  balance: z.number().min(0).max(10_000_000),
});
export type CustomerOrder = { id: string; created_at: string; phone: string; operator: string; amount: number; offer: string; status: string; profit: number; message: string };
export type BalanceEntry = { id: string; kind: string; amount: number; balance_after: number; note: string | null; created_at: string };
export const entryKinds: Record<string, string> = { topup: 'إضافة رصيد', charge: 'شحن', refund: 'استرجاع', profit: 'ربح', payout: 'دفع أرباح', payment: 'دفعة CIB/الذهبية' };

/** A customer's rate for one product inside an amount range; max is exclusive, null means no upper limit. */
export type RateRule = { product: string; min_amount: number; max_amount: number | null; percentage: number };
/** The rate a customer earns on this amount: the range rule that contains it, otherwise his flat rate for the product. */
export function rateFor(amount: number, product: string, rules: RateRule[], flat: number) {
  const rule = rules.find(r => r.product === product && amount >= r.min_amount && (r.max_amount === null || amount < r.max_amount));
  return rule ? rule.percentage : flat;
}
/** Two ranges of the same product may not share an amount, or the rate would be ambiguous. */
export function rangesOverlap(a: Pick<RateRule, 'min_amount' | 'max_amount'>, b: Pick<RateRule, 'min_amount' | 'max_amount'>) {
  return a.min_amount < (b.max_amount ?? Infinity) && b.min_amount < (a.max_amount ?? Infinity);
}
const slug = z.string().regex(/^[a-z0-9-]{2,30}$/, 'المعرّف: حروف إنجليزية صغيرة وأرقام و- فقط');
export const ruleSchema = z.object({
  customerId: z.uuid(), product: slug,
  min: z.number().min(0).finite(), max: z.number().positive().finite().nullable(), percentage: percent,
}).refine(r => r.max === null || r.max > r.min, 'الحد الأعلى يجب أن يكون أكبر من الأدنى');
export const categoryKinds = { flexy: 'فليكسي', card: 'بطاقات', internet: 'إنترنت', bill: 'فواتير', other: 'أخرى' } as const;
export type CategoryKind = keyof typeof categoryKinds;
export const categorySchema = z.object({
  slug, name: z.string().trim().min(2, 'أدخل اسم الفئة').max(40),
  kind: z.enum(['flexy', 'card', 'internet', 'bill', 'other']),
  sort: z.number().int().min(0).max(999), active: z.boolean(), default_percentage: percent,
});
export type Category = z.infer<typeof categorySchema>;
/** Categories the site can really sell today; any other category is shown to customers as coming soon. */
export function isSellable(slug: string): slug is ProductCode { return (PRODUCTS as readonly string[]).includes(slug); }
/** URL-safe slug for a digital product or game family name. */
export function productSlug(name: string) {
  const clean = name.trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || encodeURIComponent(name.trim());
}
export function findProductGroup(products: Product[], slug: string) {
  return groupProducts(products).find((g) => productSlug(g.name) === slug) ?? null;
}
export const brandSchema = z.object({ name: z.string().trim().min(2, 'أدخل اسم العلامة').max(60), tagline: z.string().trim().max(100) });
export const DEFAULT_BRAND = { name: 'SofizPay Flexy', tagline: 'شحن الهاتف والإنترنت' };
export const reportSchema = z.object({ email: z.string().trim().max(120), message: z.string().trim().min(5, 'اكتب رسالة الخطأ').max(600) });
export const phoneText = z.string().trim().max(20).regex(/^[0-9+ ]*$/, 'رقم الهاتف أرقام فقط');
export type CustomerStats = { todaySales: number; todayProfit: number; todayCount: number; totalSales: number; totalProfit: number; totalCount: number };

export type PhoneOffer = { name: string; amount: number };
/** Reads the get-phone-offers event stream: the final event's data, or the error event, or a plain JSON body (sent for a missing phone). */
export function streamResult(text: string): unknown {
  let last: unknown = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    try {
      const event = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      if (event['type'] === 'final') last = event['data'] ?? event;
      else if (event['type'] === 'error') last = { status: 'error', message: event['message'] };
    } catch { /* skip a broken event */ }
  }
  if (last !== null) return last;
  try { return JSON.parse(text); } catch { return { status: 'error', message: 'لم تصل نتيجة نهائية للعروض' }; }
}
/** The purchasable offers with a valid price; section titles and unpriced entries are dropped. */
export function phoneOffersFrom(data: unknown): PhoneOffer[] {
  const list = data && typeof data === 'object' ? (data as Record<string, unknown>)['offers_prices'] : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const o = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const name = typeof o['name'] === 'string' ? o['name'].trim() : '';
    const amount = Number(o['amount']);
    return name && Number.isFinite(amount) && amount > 0 ? [{ name, amount }] : [];
  });
}
/** Everything the operator listed that SofizPay does not sell (no price): shown for manual activation only, never sent to the provider. */
export function lineOnlyOffers(data: unknown, sold: PhoneOffer[]): string[] {
  const list = data && typeof data === 'object' ? (data as Record<string, unknown>)['offers_unstructured'] : null;
  if (!Array.isArray(list)) return [];
  const taken = new Set(sold.map((o) => o.name.toLowerCase()));
  const seen = new Set<string>();
  return list.flatMap((item) => {
    const name = typeof item === 'string' ? item.trim() : '';
    const key = name.toLowerCase();
    if (!name || taken.has(key) || seen.has(key)) return [];
    seen.add(key);
    return [name];
  });
}
export const phoneOffersSchema = z.object({ phone: z.string().regex(/^0[567]\d{8}$/, 'أدخل رقم هاتف جزائري من 10 أرقام') });
