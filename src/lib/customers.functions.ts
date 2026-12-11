import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { digitalOrderSchema } from './integration';
import { customerMessage, customerOrderMessage, customerRejection } from './customer-messages';
import { brandSchema, categorySchema, idoomOffer, internetSchema, inviteSchema, isFinal, phoneText, PRODUCTS, rangesOverlap, rateFor, ratesSchema, readRates, rechargeSchema, reportSchema, ruleSchema } from './sofizpay';

/** The signed-in customer's own account, or null when the admin has not added this email. */
export const customerData = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  setResponseHeader('Cache-Control', 'no-store');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { findCustomer, customerView } = await import('./customers.server');
  const customer = await findCustomer(db, context.userId);
  return customer ? await customerView(db, customer) : null;
});

export const customerCatalog = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  setResponseHeader('Cache-Control', 'no-store');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { findCustomer } = await import('./customers.server');
  const { serviceEnabled, settings } = await import('./sofizpay.server');
  const { digitalCatalog } = await import('./integration.server');
  const customer = await findCustomer(db, context.userId);
  if (!customer || !customer.active) return { enabled: false, products: [], message: 'حسابك غير مفعّل لهذه الخدمة' };
  const config = await settings(db);
  if (!config || !serviceEnabled(config, 'games')) return { enabled: false, products: [], message: 'خدمة الألعاب والتطبيقات غير مفعّلة حالياً' };
  const { data: category } = await db.from('service_categories').select('active').eq('slug', 'games').maybeSingle();
  if (category && !category.active) return { enabled: false, products: [], message: 'خدمة الألعاب والتطبيقات موقوفة حالياً' };
  const { data: allowed, error: limitError } = await db.rpc('consume_api_limit', { _user_id: context.userId, _limit: config.requests_per_minute });
  if (limitError || !allowed) return { enabled: true, products: [], message: 'طلبات كثيرة؛ انتظر دقيقة ثم حدّث الكتالوج' };
  const result = await digitalCatalog(db);
  return { enabled: true, products: result.products, message: result.message ? customerMessage(result.message) : null };
});

export const customerOrder = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.discriminatedUnion('action', [
    z.object({ action: z.literal('recharge'), input: rechargeSchema }),
    z.object({ action: z.literal('internet'), input: internetSchema }),
    z.object({ action: z.literal('game'), input: digitalOrderSchema }),
    z.object({ action: z.literal('refresh'), id: z.uuid() }),
  ]).parse(input))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { findCustomer, safeOrder, rule } = await import('./customers.server');
    const { settings, submitOrder, verify } = await import('./sofizpay.server');
    const customer = await findCustomer(db, context.userId);
    if (!customer) throw new Error('حسابك غير مفعّل بعد');
    const config = await settings(db);
    const { data: allowed, error: limitError } = await db.rpc('consume_api_limit', { _user_id: context.userId, _limit: config?.requests_per_minute ?? 30 });
    if (limitError || !allowed) return { ok: false, message: 'طلبات كثيرة؛ انتظر دقيقة ثم حاول مجدداً' };

    if (data.action === 'refresh') {
      const { data: tx } = await db.from('transactions').select('*').eq('id', data.id).eq('customer_id', customer.id).maybeSingle();
      if (!tx) throw new Error('الطلب غير موجود');
      const fresh = isFinal(tx.status) || !tx.operation_id ? tx : await verify(db, tx);
      return { ok: fresh.status !== 'Failed', message: customerOrderMessage(fresh), order: safeOrder(fresh) };
    }

    if (!customer.active) return { ok: false, message: 'حسابك موقوف؛ تواصل مع المدير' };
    const rates = readRates(customer.rates);
    const product = data.action === 'internet' ? 'idoom' as const : data.action === 'game' ? 'games' as const : data.input.operator;
    const [rules, category] = await Promise.all([
      db.from('commission_rules').select('product,min_amount,max_amount,percentage').eq('customer_id', customer.id).eq('product', product),
      db.from('service_categories').select('active').eq('slug', product).maybeSingle(),
    ]);
    if (rules.error || category.error) return { ok: false, message: 'تعذر قراءة نسبك؛ لم يُرسل الطلب' };
    if (category.data && !category.data.active) return { ok: false, message: 'هذه الخدمة موقوفة حالياً' };
    const rate = rateFor(data.input.amount, product, rules.data.map(rule), rates[product]);
    if (data.action === 'game') {
      const { purchaseDigital } = await import('./integration.server');
      const result = await purchaseDigital(db, data.input, { id: customer.id, rate });
      if (!result.ok) return { ok: false, message: customerRejection(result.message) };
      return { ok: result.transaction.status !== 'Failed', message: customerOrderMessage(result.transaction), order: safeOrder(result.transaction) };
    }
    const order = data.action === 'internet'
      ? { internalId: data.input.internalId, phone: data.input.phone, operator: 'idoom', amount: data.input.amount, offer: idoomOffer(data.input.service, data.input.amount), rate }
      : { internalId: data.input.internalId, phone: data.input.phone, operator: data.input.operator as string, amount: data.input.amount, offer: data.input.offer as string, rate };
    const result = await submitOrder(db, order, { id: customer.id, rate: order.rate });
    if (!result.ok) {
      return { ok: false, message: customerRejection(result.message) };
    }
    return { ok: result.transaction.status !== 'Failed', message: customerOrderMessage(result.transaction), order: safeOrder(result.transaction) };
  });

/** Admin-only: add customers by email, set their rates, and move their balance or pay out earnings. */
export const manageCustomers = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.discriminatedUnion('action', [
    z.object({ action: z.literal('invite'), input: inviteSchema }),
    z.object({ action: z.literal('update'), id: z.uuid(), name: z.string().trim().max(80), phone: phoneText, rates: ratesSchema, active: z.boolean() }),
    z.object({ action: z.literal('rate'), id: z.uuid(), product: z.enum(PRODUCTS), percentage: z.number().min(0).max(100) }),
    z.object({ action: z.literal('debt'), id: z.uuid(), amount: z.number().min(-100_000_000).max(100_000_000).refine((n) => n !== 0, 'أدخل مبلغاً'), note: z.string().trim().max(200) }),
    z.object({ action: z.literal('rule'), rule: ruleSchema }),
    z.object({ action: z.literal('deleteRule'), id: z.uuid() }),
    z.object({ action: z.literal('category'), category: categorySchema }),
    z.object({ action: z.literal('brand'), brand: brandSchema }),
    z.object({ action: z.literal('topup'), id: z.uuid(), amount: z.number().min(-10_000_000).max(10_000_000).refine((n) => n !== 0, 'أدخل مبلغاً'), note: z.string().trim().max(200) }),
    z.object({ action: z.literal('payout'), id: z.uuid(), amount: z.number().positive().max(10_000_000), note: z.string().trim().max(200) }),
  ]).parse(input))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const { data: isAdmin, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (roleError || !isAdmin) throw new Error('هذا الحساب غير مخول بالإدارة');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { move } = await import('./sofizpay.server');

    if (data.action === 'update') {
      const { error } = await db.from('customers').update({ name: data.name, phone: data.phone, rates: data.rates, active: data.active, updated_at: new Date().toISOString() }).eq('id', data.id);
      if (error) throw new Error('تعذر حفظ بيانات العميل');
      return { ok: true, message: 'حُفظت بيانات العميل' };
    }
    if (data.action === 'rate') {
      const { data: row } = await db.from('customers').select('rates').eq('id', data.id).maybeSingle();
      if (!row) return { ok: false, message: 'العميل غير موجود' };
      const { error } = await db.from('customers').update({ rates: { ...readRates(row.rates), [data.product]: data.percentage }, updated_at: new Date().toISOString() }).eq('id', data.id);
      return error ? { ok: false, message: 'تعذر حفظ النسبة' } : { ok: true, message: 'حُفظت النسبة' };
    }
    if (data.action === 'debt') {
      const { data: left, error } = await db.rpc('move_customer_debt', { _customer: data.id, _amount: data.amount, _note: data.note });
      if (error || typeof left !== 'number') return { ok: false, message: 'لم يتغير الدين: التسديد أكبر من الدين المسجَّل' };
      if (data.amount < 0) return { ok: true, message: `سُدّد جزء من الدين؛ الدين الآن ${left} دج` };
      // A debt is credit given to the customer: it is added to the spendable balance and stays recorded until repaid.
      const balance = await move(db, 'balance', data.id, data.amount, 'topup', null, `دين${data.note ? ` · ${data.note}` : ''}`);
      if (balance === null) {
        await db.rpc('move_customer_debt', { _customer: data.id, _amount: -data.amount, _note: 'إلغاء: تعذرت إضافة الرصيد' });
        return { ok: false, message: 'تعذرت إضافة الدين إلى الرصيد' };
      }
      return { ok: true, message: `أُضيف ${data.amount} دج للرصيد (${balance} دج) والدين الآن ${left} دج` };
    }
    if (data.action === 'rule') {
      const r = data.rule;
      const next = { min_amount: r.min, max_amount: r.max };
      const { data: existing, error: readError } = await db.from('commission_rules').select('min_amount,max_amount').eq('customer_id', r.customerId).eq('product', r.product);
      if (readError) return { ok: false, message: 'تعذر حفظ النسبة' };
      if (existing.some((e) => rangesOverlap(next, { min_amount: Number(e.min_amount), max_amount: e.max_amount === null ? null : Number(e.max_amount) }))) return { ok: false, message: 'مجال المبلغ يتداخل مع نسبة أخرى لنفس المنتج' };
      const { error } = await db.from('commission_rules').insert({ customer_id: r.customerId, product: r.product, ...next, percentage: r.percentage });
      return error ? { ok: false, message: 'تعذر حفظ النسبة' } : { ok: true, message: 'أُضيفت النسبة' };
    }
    if (data.action === 'deleteRule') {
      const { error } = await db.from('commission_rules').delete().eq('id', data.id);
      return error ? { ok: false, message: 'تعذر حذف النسبة' } : { ok: true, message: 'حُذفت النسبة' };
    }
    if (data.action === 'category') {
      const { error } = await db.from('service_categories').upsert(data.category);
      return error ? { ok: false, message: 'تعذر حفظ الفئة' } : { ok: true, message: 'حُفظت الفئة' };
    }
    if (data.action === 'brand') {
      const { error } = await db.from('brand_settings').upsert({ id: true, ...data.brand, updated_at: new Date().toISOString() });
      return error ? { ok: false, message: 'تعذر حفظ العلامة' } : { ok: true, message: 'حُفظت علامتك' };
    }
    if (data.action === 'topup') {
      const left = await move(db, 'balance', data.id, data.amount, 'topup', null, data.note || null);
      return left === null ? { ok: false, message: 'لم يتغير الرصيد: لا يمكن أن ينزل تحت الصفر' } : { ok: true, message: `الرصيد الآن ${left} دج` };
    }
    if (data.action === 'payout') {
      const left = await move(db, 'earnings', data.id, -data.amount, 'payout', null, data.note || null);
      return left === null ? { ok: false, message: 'المبلغ أكبر من أرباحه المستحقة' } : { ok: true, message: `الأرباح المتبقية ${left} دج` };
    }

    const { email, name, phone, rates, balance } = data.input;
    const { data: created, error } = await db.from('customers').insert({ email, name, phone, rates }).select().single();
    if (error || !created) return { ok: false, message: error?.code === '23505' ? 'هذا البريد مضاف من قبل' : 'تعذر إضافة العميل' };
    if (balance > 0) await move(db, 'balance', created.id, balance, 'topup', null, 'رصيد أولي');
    const request = getRequest();
    const origin = request.headers.get('origin') ?? new URL(request.url).origin;
    const invite = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/reset-password` });
    if (invite.data.user) {
      await db.from('customers').update({ user_id: invite.data.user.id, invited_at: new Date().toISOString() }).eq('id', created.id);
      return { ok: true, message: `أُرسلت دعوة التفعيل إلى ${email}` };
    }
    const exists = invite.error?.code === 'email_exists' || invite.error?.status === 422;
    if (exists) {
      const users = await db.auth.admin.listUsers({ perPage: 1000 });
      const match = users.data?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (match) await db.from('customers').update({ user_id: match.id, invited_at: new Date().toISOString() }).eq('id', created.id);
    }
    return exists
      ? { ok: true, message: 'لهذا البريد حساب مسجَّل من قبل؛ فُعّل كعميل دون إرسال دعوة' }
      : { ok: false, message: 'أُضيف العميل لكن تعذر إرسال الدعوة؛ اطلب منه إنشاء حساب بالبريد نفسه' };
  });

/** Admin-only: accounts that signed up on their own but are not customers yet, so the admin can activate them. */
export const pendingSignups = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  setResponseHeader('Cache-Control', 'no-store');
  const { data: isAdmin, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  if (roleError || !isAdmin) throw new Error('هذا الحساب غير مخول بالإدارة');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const [users, customers, admins] = await Promise.all([
    db.auth.admin.listUsers({ perPage: 1000 }),
    db.from('customers').select('email,user_id'),
    db.from('user_roles').select('user_id').eq('role', 'admin'),
  ]);
  if (users.error || customers.error || admins.error) throw new Error('تعذر تحميل المسجلين');
  const known = new Set(customers.data.flatMap((c) => [c.email.toLowerCase(), c.user_id]));
  const staff = new Set(admins.data.map((a) => a.user_id));
  return users.data.users
    .filter((u) => u.email && !staff.has(u.id) && !known.has(u.id) && !known.has(u.email.toLowerCase()))
    .map((u) => ({ id: u.id, email: u.email!, confirmed: Boolean(u.email_confirmed_at), createdAt: u.created_at }));
});

/** Open to signed-out visitors: a short note about a sign-in problem, capped per hour so it cannot be flooded. */
export const reportLoginProblem = createServerFn({ method: 'POST' })
  .inputValidator((input) => reportSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { count, error: countError } = await db.from('login_reports').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if (countError || (count ?? 0) >= 20) return { ok: false, message: 'تعذر الإرسال الآن؛ حاول لاحقاً' };
    const { error } = await db.from('login_reports').insert({ email: data.email, message: data.message });
    return error ? { ok: false, message: 'تعذر الإرسال؛ حاول لاحقاً' } : { ok: true, message: 'وصلنا بلاغك، شكراً.' };
  });
