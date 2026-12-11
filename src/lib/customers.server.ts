import type { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Tables } from '@/integrations/supabase/types';
import { customerOrderMessage } from './customer-messages';
import { readRates, type BalanceEntry, type Category, type CategoryKind, type CustomerOrder, type CustomerStats, type RateRule, type Transaction } from './sofizpay';

type DB = typeof supabaseAdmin;
export type Customer = Tables<'customers'>;

/** The customer account behind a signed-in user. An invited email is linked on first visit, once that email is confirmed. */
export async function findCustomer(db: DB, userId: string): Promise<Customer | null> {
  const { data: linked } = await db.from('customers').select('*').eq('user_id', userId).maybeSingle();
  if (linked) return linked;
  const { data } = await db.auth.admin.getUserById(userId);
  const email = data.user?.email?.toLowerCase();
  if (!email || !data.user?.email_confirmed_at) return null;
  const { data: claimed } = await db.from('customers').update({ user_id: userId, updated_at: new Date().toISOString() }).eq('email', email).is('user_id', null).select().maybeSingle();
  return claimed ?? null;
}

/** What a customer may see of an order: never the provider's raw answer, which can mention the wallet. */
export function safeOrder(tx: Transaction): CustomerOrder {
  return { id: tx.id, created_at: tx.created_at, phone: tx.phone, operator: tx.operator, amount: Number(tx.amount), offer: tx.offer, status: tx.status, profit: Number(tx.profit ?? 0), message: customerOrderMessage(tx) };
}

export async function customerView(db: DB, customer: Customer) {
  const [orders, entries, config] = await Promise.all([
    db.from('transactions').select('*').eq('customer_id', customer.id).order('created_at', { ascending: false }).limit(20),
    db.from('balance_entries').select('id,kind,amount,balance_after,note,created_at').eq('customer_id', customer.id).order('created_at', { ascending: false }).limit(20),
    db.from('api_settings').select('min_amount,max_amount').limit(1).maybeSingle(),
  ]);
  const [rules, categories, done] = await Promise.all([
    db.from('commission_rules').select('product,min_amount,max_amount,percentage').eq('customer_id', customer.id).order('product').order('min_amount').limit(200),
    db.from('service_categories').select('*').eq('active', true).order('sort').limit(100),
    db.from('transactions').select('amount,profit,created_at').eq('customer_id', customer.id).eq('status', 'Completed').order('created_at', { ascending: false }).limit(2000),
  ]);
  if (orders.error || entries.error || rules.error || categories.error || done.error) throw new Error('تعذر تحميل حسابك');
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const today = done.data.filter((t) => new Date(t.created_at) >= start);
  const sum = (rows: typeof done.data, key: 'amount' | 'profit') => Math.round(rows.reduce((total, t) => total + Number(t[key] ?? 0), 0) * 100) / 100;
  const stats: CustomerStats = { todaySales: sum(today, 'amount'), todayProfit: sum(today, 'profit'), todayCount: today.length, totalSales: sum(done.data, 'amount'), totalProfit: sum(done.data, 'profit'), totalCount: done.data.length };
  return {
    customer: { name: customer.name, email: customer.email, balance: Number(customer.balance), earnings: Number(customer.earnings), rates: readRates(customer.rates), active: customer.active, debt: Number(customer.debt), phone: customer.phone },
    stats,
    rules: rules.data.map(rule),
    categories: categories.data.map((c): Category => ({ ...c, kind: c.kind as CategoryKind, default_percentage: Number(c.default_percentage) })),
    configured: !!config.data,
    min: config.data?.min_amount ?? null,
    max: config.data?.max_amount ?? null,
    orders: (orders.data ?? []).map(safeOrder),
    entries: (entries.data ?? []).map((e): BalanceEntry => ({ ...e, amount: Number(e.amount), balance_after: Number(e.balance_after) })),
  };
}

export function rule(r: { product: string; min_amount: number; max_amount: number | null; percentage: number }): RateRule {
  return { product: r.product, min_amount: Number(r.min_amount), max_amount: r.max_amount === null ? null : Number(r.max_amount), percentage: Number(r.percentage) };
}
