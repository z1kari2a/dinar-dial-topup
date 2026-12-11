import { lineOnlyOffers, actualStatus, redact, isFinal, postOutcome, profitFor, phoneOffersFrom, streamResult, type PhoneOffer, type Transaction } from './sofizpay';
import type { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Json } from '@/integrations/supabase/types';
import { extractFailureReason } from './customer-messages';
type DB = typeof supabaseAdmin;
export function object(v: unknown): Record<string, unknown> { return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string,unknown> : {}; }
export async function encryptionKey() {
  const source = process.env['SOFIZ_ENCRYPTION_KEY'];
  if (!source) throw new Error('مفتاح تشفير الخادم غير مهيأ');
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
  return crypto.subtle.importKey('raw',hash,'AES-GCM',false,['encrypt','decrypt']);
}
export async function encrypt(secret:string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(),new TextEncoder().encode(secret));
  return JSON.stringify({iv:Array.from(iv),data:Array.from(new Uint8Array(data))});
}
export async function decrypt(stored:string) {
  const v = JSON.parse(stored) as {iv:number[];data:number[]};
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(v.iv)},await encryptionKey(),new Uint8Array(v.data)));
}
export async function settings(db:DB) {
  const {data,error}=await db.from('api_settings').select('*').limit(1).maybeSingle();
  if(error) throw new Error('تعذر قراءة إعدادات الخدمة');
  return data;
}
type ProviderOptions = { baseUrl?: string; auth?: 'secret' | 'rsa' | 'none'; paymentId?: string | null; stream?: boolean; timeoutMs?: number };
const BILL_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAv9toBr7vZ4XIkVzlzdGR
vNVaKw7A9Z3/Vnq3bK8fLaaUTmoweL3CEKSbz1lxYUjzuRzY/nmDuCpPS/7t0i5c
kWRifPaPgIoiUFr1fGLzjN+cttxtvbPQof2Zuxllbq5ox+XyZpc1eo8PjwhRobCB
djDZ1iSV1VkhOWanrnNXeXFzUnRYHQUZmQ8FWOFQ8D9vUZanmq/ZJ6nJ4SZoj2lV
dKrLBbh/MWtn9MmyrPrywoJYCnc7c+ylJIWnAhNv4jTafB5bqDTd6oSElV9lQqPf
diO93j+Q/uBoAZQZ2EqWY0E4Ooz4Dd9dHl7EiNiAh19G9VTcBFN/QfXOdyCGajwC
WwIDAQAB
-----END PUBLIC KEY-----`;
function pemBytes(pem:string) {
  const binary=atob(pem.replace(/-----[^-]+-----|\s/g,''));
  return Uint8Array.from(binary,char=>char.charCodeAt(0));
}
/** RSA-OAEP SHA-256 required by the documented live-bill endpoints. */
export async function encryptBillSecret(secret:string) {
  if(!secret.startsWith('S')) return secret;
  const key=await crypto.subtle.importKey('spki',pemBytes(BILL_PUBLIC_KEY),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  const encrypted=await crypto.subtle.encrypt({name:'RSA-OAEP'},key,new TextEncoder().encode(secret));
  let binary=''; for(const byte of new Uint8Array(encrypted)) binary+=String.fromCharCode(byte);
  return btoa(binary);
}
export function serviceEnabled(config:Awaited<ReturnType<typeof settings>>,service:string) {
  return !!config && Array.isArray(config.enabled_services) && config.enabled_services.includes(service);
}
export async function provider(db:DB, path:string, method:'GET'|'POST'|'PATCH', body:Record<string,unknown> = {}, transactionId:string|null=null, briefLog=false, options:ProviderOptions={}) {
  const auth=options.auth??'secret';
  const config=await settings(db);
  if(auth!=='none' && !config) throw new Error('احفظ مفتاح SofizPay في الإعدادات أولاً');
  const key=config && auth!=='none' ? await decrypt(config.encrypted_secret_key) : '';
  const requestKey=auth==='rsa' ? await encryptBillSecret(key) : key;
  const url=new URL(path,options.baseUrl??'https://sofizpay.com');
  if(method==='GET') {
    for(const [name,value] of Object.entries(body)) if(value!==undefined && value!==null) url.searchParams.set(name,String(value));
    if(auth!=='none') url.searchParams.set('encrypted_sk',requestKey);
  }
  const start=Date.now(); let status:number|null=null; let result:unknown=null; let errorMessage:string|null=null;
  try {
    const response=await fetch(url,{method,redirect:'manual',headers:{'Content-Type':'application/json'},...(method!=='GET'?{body:JSON.stringify({...body,...(auth==='none'?{}:{encrypted_sk:requestKey})})}:{}),signal:AbortSignal.timeout(options.timeoutMs??20000)});
    status=response.status;
    const text=await response.text();
    if(options.stream) result=streamResult(text);
    else try { result=JSON.parse(text); } catch { result={message:'استجابة غير JSON من الخدمة'}; }
    if(!response.ok || object(result)['status']==='error' || object(result)['status']==='failed') errorMessage=extractFailureReason(result)||`رفضت الخدمة الطلب (${status})`;
  } catch { errorMessage='تعذر تأكيد نتيجة الطلب بسبب انقطاع الاتصال أو انتهاء المهلة'; }
  const safe=redact(result,key); const safeError=errorMessage ? String(redact(errorMessage,key)):null;
  const {error:logError}=await db.from('api_logs').insert({transaction_id:transactionId,payment_id:options.paymentId??null,request_id:crypto.randomUUID(),endpoint:url.pathname,method,response_code:status,response_time:Date.now()-start,success:!safeError,error_message:safeError,request_summary:redact({...body,query:Object.fromEntries([...url.searchParams].filter(([k])=>k!=='encrypted_sk'))},key),response_summary:briefLog && Array.isArray(object(safe)['products'])?{status:String(object(safe)['status']??''),count:(object(safe)['products'] as unknown[]).length}:safe});
  if(logError) throw new Error('تعذر حفظ سجل الاتصال؛ لا تعِد إرسال الشحن');
  return {ok:!safeError,status,body:Array.isArray(safe)?{data:safe}:object(safe),message:safeError};
}
export async function testConnection(db:DB) {
  const result=await provider(db,'/services/operation-history/?limit=1&offset=0','GET');
  const authenticated=result.ok && result.body['status']==='success' && Array.isArray(object(result.body['data'])['operations']);
  const message=authenticated?'الاتصال بالخدمة والمصادقة ناجحان':result.message??'شكل استجابة غير متوقع؛ لم تُؤكد المصادقة';
  const config=await settings(db);
  if(config) await db.from('api_settings').update({last_test_at:new Date().toISOString(),last_test_ok:authenticated,last_test_message:message}).eq('id',config.id);
  return {ok:authenticated,message,checkedAt:new Date().toISOString(),httpStatus:result.status};
}
export async function verify(db:DB,tx:Transaction) {
  if(!tx.operation_id) return tx;
  const result=await provider(db,`/operation-details/${encodeURIComponent(tx.operation_id)}/`,'GET',{},tx.id);
  const data=object(result.body['data']);
  const operation=object(data['operation']);
  const record=Object.keys(operation).length?operation:Object.keys(data).length?data:result.body;
  const status=result.ok?actualStatus(record['status']):'Unknown';
  const message=result.message??String(record['status_message']??result.body['message']??'');
  const {data:updated,error}=await db.from('transactions').update({status,local_status:isFinal(status)?'verified':'unconfirmed',status_message:message,verification_count:tx.verification_count+1,last_verified_at:new Date().toISOString(),updated_at:new Date().toISOString(),last_api_response:result.body as Json}).eq('id',tx.id).select().single();
  if(error) throw new Error('تعذر حفظ نتيجة التحقق؛ لا تعِد إرسال الشحن');
  await settle(db,updated);
  return updated;
}
/** Signed move of a customer's balance or earnings; null when it would go negative or was already recorded for this order. */
export async function move(db:DB,what:'balance'|'earnings',customer:string,amount:number,kind:string,transaction:string|null,note:string|null=null):Promise<number|null> {
  const rpc=db as unknown as {rpc:(fn:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>};
  const {data,error}=await rpc.rpc(what==='balance'?'move_customer_balance':'move_customer_earnings',{_customer:customer,_amount:amount,_kind:kind,_transaction:transaction,_note:note});
  return error || typeof data!=='number' ? null : data;
}
/** Closes a customer's order once its result is final: a failed order he paid for is refunded, a completed one earns his profit. Each happens once. */
export async function settle(db:DB,tx:Transaction) {
  if(!tx.customer_id) return;
  if(tx.status==='Failed') {
    const {data:charge}=await db.from('balance_entries').select('id').eq('transaction_id',tx.id).eq('kind','charge').maybeSingle();
    if(charge) await move(db,'balance',tx.customer_id,Number(tx.amount),'refund',tx.id);
  }
  if(tx.status==='Completed' && Number(tx.profit)>0) await move(db,'earnings',tx.customer_id,Number(tx.profit),'profit',tx.id);
}
/** Live offers this exact number can buy, read from the operator (up to ~60 s for Djezzy and Ooredoo). */
export async function lookupPhoneOffers(db:DB,phone:string) {
  const r=await provider(db,'/services/get-phone-offers','GET',{phone},null,false,{auth:'none',baseUrl:'https://www.sofizpay.com',stream:true,timeoutMs:70000});
  if(!r.ok) {
    // The operator's offer service sometimes does not answer in time (e.g. "Request timeout - no response received from WebSocket").
    const busy=/timeout|websocket|انتهاء المهلة|انقطاع/i.test(r.message??'');
    return {ok:false as const,message:busy?'شبكة المتعامل لم تردّ في الوقت المحدد؛ أعد المحاولة بعد قليل':'تعذر جلب عروض هذا الرقم الآن؛ أعد المحاولة',offers:[] as PhoneOffer[],extras:[] as string[]};
  }
  const offers=phoneOffersFrom(r.body);
  return {ok:true as const,message:null,offers,extras:lineOnlyOffers(r.body,offers)};
}
export type OrderInput={internalId:string;phone:string;operator:string;amount:number;offer:string;serviceType?:'phone'|'internet'|'game'|'bill';targetField?:'phone'|'playerId';extraFields?:Record<string,unknown>};
/** One paid order, for the admin or for a customer: reserve the id, charge the customer in full, POST once, never retry. */
export async function submitOrder(db:DB,input:OrderInput,customer:{id:string;rate:number}|null=null) {
  const serviceType=input.serviceType??(input.operator==='idoom'?'internet':'phone');
  const {data:previous}=await db.from('transactions').select('*').eq('idempotency_key',input.internalId).maybeSingle();
  if(previous) {
    if((previous.customer_id??null)!==(customer?.id??null)) return {ok:false as const,code:'reserved' as const,message:'هذا المعرّف مستعمل؛ لم يُرسل شحن جديد'};
    return {ok:true as const,message:'هذا الطلب موجود بالفعل؛ لم يُرسل مجدداً',transaction:previous};
  }
  const config=await settings(db);
  if(!config) return {ok:false as const,code:'unavailable' as const,message:'أضف مفتاح API قبل الشحن'};
  if(!serviceEnabled(config,serviceType==='game'?'games':serviceType==='bill'?'bills':serviceType)) return {ok:false as const,code:'unavailable' as const,message:'هذه الخدمة معطلة من SofizPay Integration'};
  if((config.min_amount!==null && input.amount<config.min_amount)||(config.max_amount!==null && input.amount>config.max_amount)) return {ok:false as const,code:'limits' as const,message:'المبلغ خارج الحدود المضبوطة'};
  if(serviceType==='phone' && !['prepaid','postpaid'].includes(input.offer)) {
    const live=await lookupPhoneOffers(db,input.phone);
    if(!live.offers.some(o=>o.name===input.offer && o.amount===input.amount)) return {ok:false as const,code:'limits' as const,message:'هذا العرض أو سعره لم يعد متاحاً لهذا الرقم؛ أعد جلب العروض'};
  }
  const connection=await testConnection(db);
  if(!connection.ok) return {ok:false as const,code:'unavailable' as const,message:connection.message};
  const {data:tx,error}=await db.from('transactions').insert({id:input.internalId,idempotency_key:input.internalId,service_type:serviceType,phone:input.phone,operator:input.operator,amount:input.amount,offer:input.offer,status:'Unknown',local_status:'submitting',...(customer?{customer_id:customer.id,cost:input.amount,rate_percent:customer.rate,profit:profitFor(input.amount,customer.rate)}:{})}).select().single();
  if(error || !tx) return {ok:false as const,code:'reserved' as const,message:'الطلب محجوز أو تعذر حفظه؛ لم يُرسل شحن جديد'};
  if(customer && await move(db,'balance',customer.id,-input.amount,'charge',tx.id)===null) {
    await db.from('transactions').update({status:'Failed',local_status:'rejected',status_message:'رصيد العميل غير كافٍ؛ لم يُرسل الطلب',updated_at:new Date().toISOString()}).eq('id',tx.id);
    return {ok:false as const,code:'balance' as const,message:'رصيدك غير كافٍ لهذا الشحن'};
  }
  const targetField=input.targetField??'phone';
  const response=await provider(db,'/services/operation_post','POST',{...input.extraFields,[targetField]:input.phone,operator:input.operator,amount:input.amount,offer:input.offer},tx.id);
  const operationId=response.body['operation_id'];
  const outcome=postOutcome(response.status,response.body);
  const {data:stored,error:saveError}=await db.from('transactions').update({operation_id:typeof operationId==='string'?operationId:null,transaction_id:typeof response.body['transaction_id']==='string'?response.body['transaction_id']:null,local_status:outcome==='accepted'?'submitted':outcome==='rejected'?'rejected':'unconfirmed',status:outcome==='rejected'?'Failed':'Unknown',status_message:response.message??'تم استلام الرد؛ يلزم تأكيد الحالة من تفاصيل العملية',last_api_response:response.body as Json,updated_at:new Date().toISOString()}).eq('id',tx.id).select().single();
  if(saveError || !stored) throw new Error('نتيجة الشحن غير مؤكدة؛ لا تعِد إرسال الطلب');
  if(!stored.operation_id) { await settle(db,stored); return {ok:true as const,message:stored.status_message??'تم تحديث العملية',transaction:stored}; }
  const verified=await verify(db,stored);
  return {ok:true as const,message:verified.status_message??'تم تحديث العملية',transaction:verified};
}/** Re-checks unsettled orders that have an operation id, oldest-checked first, so a dropped connection never leaves a balance hanging. Bounded per run. */
export async function sweepPending(db:DB,limit=25) {
  const cutoff=new Date(Date.now()-60_000).toISOString();
  const {data,error}=await db.from('transactions').select('*').not('operation_id','is',null).not('status','in','("Completed","Failed")').lt('created_at',cutoff).lt('verification_count',60).order('last_verified_at',{ascending:true,nullsFirst:true}).limit(limit);
  if(error) throw new Error('تعذر تحميل العمليات المعلّقة');
  let completed=0,failed=0,still=0;
  for(const tx of data) {
    try { const u=await verify(db,tx); if(u.status==='Completed') completed++; else if(u.status==='Failed') failed++; else still++; }
    catch { still++; }
  }
  return {checked:data.length,completed,failed,still};
}
