import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { idoomOffer, internetSchema, phoneOffersSchema, rechargeSchema } from './sofizpay';
import { billFetchSchema, billPaySchema, createInvoiceSchema, createItemsSchema, digitalOrderSchema, serviceCodes, updateInvoiceSchema, updateItemSchema } from './integration';
import { manualSettlementSchema } from './manual-settlement';

export const adminWallet = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
  setResponseHeader('Cache-Control','no-store');
  const {data:isAdmin,error}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
  if(error || !isAdmin) throw new Error('هذا الحساب غير مخول بالإدارة');
  const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
  const {readWalletBalance}=await import('./wallet.server');
  return readWalletBalance(db);
});

export const adminData = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
  setResponseHeader('Cache-Control','no-store');
  const {data:isAdmin,error}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
  if(error || !isAdmin) return {authorized:false as const};
  const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
  const {settings}=await import('./sofizpay.server');
  const config=await settings(db);
  const [total,counts,latest]=await Promise.all([
    db.from('transactions').select('id',{head:true,count:'exact'}),
    Promise.all(['Completed','Failed','Pending','Processing','Unknown'].map(status=>db.from('transactions').select('id',{head:true,count:'exact'}).eq('status',status))),
    db.from('transactions').select('*').order('created_at',{ascending:false}).limit(5),
  ]);
  const [completed,failed,pending,processing,unknown]=counts;
  if(total?.error || latest?.error) throw new Error('تعذر تحميل لوحة التحكم');
  return {authorized:true as const,total:total?.count??0,completed:completed?.count??0,failed:failed?.count??0,pending:(pending?.count??0)+(processing?.count??0),unknown:unknown?.count??0,latest:latest?.data??[],settings:config?{configured:true,last_test_at:config.last_test_at,last_test_ok:config.last_test_ok,last_test_message:config.last_test_message,min_amount:config.min_amount,max_amount:config.max_amount,requests_per_minute:config.requests_per_minute,enabled_services:config.enabled_services}:null};
});

export const apiAction = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input)=>z.discriminatedUnion('action',[
    z.object({action:z.literal('save'),key:z.string().min(1).max(10000).optional(),min:z.number().positive().nullable(),max:z.number().positive().nullable(),rate:z.number().int().min(1).max(300)}),
    z.object({action:z.literal('services'),services:z.array(z.enum(serviceCodes)).max(serviceCodes.length)}),
    z.object({action:z.literal('test')}),
    z.object({action:z.literal('sync'),offset:z.number().int().nonnegative().default(0)}),
    z.object({action:z.literal('verify'),id:z.uuid()}),
    manualSettlementSchema,
    z.object({action:z.literal('sweep')}),
    z.object({action:z.literal('recharge'),input:rechargeSchema}),
    z.object({action:z.literal('products')}),
    z.object({action:z.literal('game'),input:digitalOrderSchema}),
    z.object({action:z.literal('billFetch'),input:billFetchSchema}),
    z.object({action:z.literal('billPay'),input:billPaySchema}),
    z.object({action:z.literal('merchantList')}),
    z.object({action:z.literal('invoiceCreate'),input:createInvoiceSchema}),
    z.object({action:z.literal('invoiceUpdate'),input:updateInvoiceSchema}),
    z.object({action:z.literal('itemsCreate'),input:createItemsSchema}),
    z.object({action:z.literal('itemUpdate'),input:updateItemSchema}),
    z.object({action:z.literal('internet'),input:internetSchema}),
  ]).parse(input))
  .handler(async({data,context})=>{
    setResponseHeader('Cache-Control','no-store');
    const {data:isAdmin,error:roleError}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
    if(roleError || !isAdmin) throw new Error('هذا الحساب غير مخول بالإدارة');
    if(data.action==='manualSettle') {
      const {error}=await context.supabase.rpc('manual_settle_transaction',{_transaction:data.id,_outcome:data.outcome,_note:data.note});
      if(error) throw new Error(error.message);
      return {ok:true,message:data.outcome==='Completed'?'تمت تسوية العملية بنجاح وتسجيل الربح المستحق':'تمت تسوية العملية بالفشل وإرجاع المبلغ المدفوع'};
    }
    const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
    const {encrypt,settings,provider,testConnection,verify,object,submitOrder,serviceEnabled}=await import('./sofizpay.server');
    const limitConfig=await settings(db);
    const {data:allowed,error:limitError}=await db.rpc('consume_api_limit',{_user_id:context.userId,_limit:limitConfig?.requests_per_minute??30});
    if(limitError || !allowed) return {ok:false,message:'بلغت حد الطلبات في الدقيقة؛ انتظر ثم حاول مجدداً'};
    if(data.action==='save') {
      if(data.min!==null && data.max!==null && data.max<data.min) throw new Error('الحد الأقصى يجب ألا يقل عن الحد الأدنى');
      const existing=await settings(db);
      if(!existing && !data.key) throw new Error('أدخل المفتاح السري أولاً');
      const values={min_amount:data.min,max_amount:data.max,requests_per_minute:data.rate,updated_at:new Date().toISOString(),...(data.key?{encrypted_secret_key:await encrypt(data.key),last_test_ok:null,last_test_at:null,last_test_message:null}:{})};
      const {error}=existing?await db.from('api_settings').update(values).eq('id',existing.id):await db.from('api_settings').insert({...values,encrypted_secret_key:await encrypt(data.key??'')});
      if(error) throw new Error('تعذر حفظ الإعدادات');
      return {ok:true,message:'حُفظ المفتاح مشفّراً على الخادم'};
    }
    if(data.action==='test') return testConnection(db);
    if(data.action==='services') {
      const existing=await settings(db);
      if(!existing) return {ok:false,message:'احفظ مفتاح API أولاً'};
      const {error:updateError}=await db.from('api_settings').update({enabled_services:data.services,updated_at:new Date().toISOString()}).eq('id',existing.id);
      if(updateError) throw new Error('تعذر حفظ تفعيل الخدمات');
      return {ok:true,message:'حُفظ تفعيل الخدمات',services:data.services};
    }
    if(data.action==='sweep') {
      const {sweepPending}=await import('./sofizpay.server');
      const r=await sweepPending(db);
      return {ok:true,message:r.checked?`فُحصت ${r.checked}: مكتملة ${r.completed}، فاشلة ومسترجعة ${r.failed}، ما زالت معلّقة ${r.still}`:'لا توجد عمليات معلّقة تحتاج فحصاً'};
    }
    if(data.action==='verify') {
      const {data:tx,error}=await db.from('transactions').select('*').eq('id',data.id).single();
      if(error || !tx) throw new Error('العملية غير موجودة');
      const updated=await verify(db,tx);return {ok:true,message:'تم تحديث حالة العملية',transaction:updated};
    }
    if(data.action==='products') {
      if(!serviceEnabled(limitConfig,'games')) return {ok:false,message:'خدمة الألعاب معطلة من SofizPay Integration',products:[]};
      // The documented no-search call lists families; each family search returns its priced packages.
      return (await import('./integration.server')).digitalCatalog(db);
    }
    if(data.action==='game') return (await import('./integration.server')).purchaseDigital(db,data.input);
    if(data.action==='billFetch') return (await import('./integration.server')).getBills(db,data.input);
    if(data.action==='billPay') return (await import('./integration.server')).payBill(db,data.input);
    if(data.action==='merchantList') return (await import('./integration.server')).listMerchant(db);
    if(data.action==='invoiceCreate') return (await import('./integration.server')).createMerchantInvoice(db,data.input);
    if(data.action==='invoiceUpdate') return (await import('./integration.server')).updateMerchantInvoice(db,data.input);
    if(data.action==='itemsCreate') return (await import('./integration.server')).createMerchantItems(db,data.input);
    if(data.action==='itemUpdate') return (await import('./integration.server')).updateMerchantItem(db,data.input);
    if(data.action==='sync') {
      const response=await provider(db,`/services/operation-history/?limit=50&offset=${data.offset}`,'GET');
      const payload=object(response.body['data']);
      const rows=payload['operations'];
      if(!response.ok || response.body['status']!=='success' || !Array.isArray(rows)) return {ok:false,message:response.message??'تعذر قراءة سجل العمليات'};
      let imported=0;
      for(const raw of rows) {
        const row=object(raw); const operationId=row['id'];
        if(typeof operationId!=='string' || typeof row['operator']!=='string' || String(row['operator']).length>60 || typeof row['offer']!=='string' || String(row['offer']).length>100 || !Number.isFinite(Number(row['amount'])) || Number(row['amount'])<=0) continue;
        const {data:existing}=await db.from('transactions').select('*').eq('operation_id',operationId).limit(1).maybeSingle();
        if(existing) {await verify(db,existing);continue;}
        const operator=String(row['operator']);
        const serviceType=operator==='idoom'?'internet':['mobilis','djezzy','ooredoo'].includes(operator)?'phone':['sonelgaz','AT','ade','seaal'].includes(operator)?'bill':'game';
        const {data:inserted,error}=await db.from('transactions').insert({idempotency_key:`import:${operationId}`,operation_id:operationId,service_type:serviceType,phone:String(row['phone']??row['playerId']??row['bill']??''),operator,amount:Number(row['amount']),offer:String(row['offer']),status:'Unknown',local_status:'imported',status_message:'مستوردة؛ جارٍ التحقق من التفاصيل',last_api_response:row as import('@/integrations/supabase/types').Json,...(typeof row['created_at']==='string' && Number.isFinite(Date.parse(row['created_at']))?{created_at:row['created_at']}:{}),transaction_id:typeof object(row['blockchain_transaction'])['id']==='string'?String(object(row['blockchain_transaction'])['id']):null}).select().single();
        if(error) throw new Error('تعذر حفظ العملية المستوردة');
        if(inserted) {await verify(db,inserted);imported++;}
      }
      return {ok:true,message:`تمت مزامنة ${rows.length} عملية، واستيراد ${imported}`,hasMore:object(payload['pagination'])['has_more']===true,nextOffset:data.offset+50};
    }
    // Phone and Idoom orders share everything from here on: one reservation, one POST, never retried.
    const input=data.action==='internet'
      ?{internalId:data.input.internalId,phone:data.input.phone,operator:'idoom',amount:data.input.amount,offer:idoomOffer(data.input.service,data.input.amount)}
      :{internalId:data.input.internalId,phone:data.input.phone,operator:data.input.operator as string,amount:data.input.amount,offer:data.input.offer as string};
    return submitOrder(db,input);
  });

/** Offers a number can buy, for the admin or an active customer; customers see the reason without provider details. */
export const phoneOffers = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input)=>phoneOffersSchema.parse(input))
  .handler(async({data,context})=>{
    setResponseHeader('Cache-Control','no-store');
    const {data:isAdmin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
    const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
    if(!isAdmin) {
      const {findCustomer}=await import('./customers.server');
      const customer=await findCustomer(db,context.userId);
      if(!customer?.active) throw new Error('حسابك غير مفعّل بعد');
    }
    const {data:allowed}=await db.rpc('consume_api_limit',{_user_id:context.userId,_limit:30});
    if(!allowed) return {ok:false,message:'طلبات كثيرة؛ انتظر دقيقة ثم حاول مجدداً',offers:[],extras:[] as string[]};
    const {lookupPhoneOffers}=await import('./sofizpay.server');
    const result=await lookupPhoneOffers(db,data.phone);
    if(result.ok || isAdmin) return result;
    const {customerRejection}=await import('./customer-messages');
    return {...result,message:customerRejection(result.message)};
  });
