import { Keypair } from '@stellar/stellar-base';
import type { supabaseAdmin } from '@/integrations/supabase/client.server';
import { decrypt, object, provider, settings } from './sofizpay.server';

// Exact asset used by sofizpay-js-sdk 1.4.1 getBalance, not native XLM.
export const WALLET_ASSET = 'DZT';
export const WALLET_ISSUER = 'GCAZI7YBLIDJWIVEL7ETNAZGPP3LC24NO6KAOBWZHUERXQ7M5BC52DLV';

export function walletAmount(account: unknown): number {
  const balances = object(account)['balances'];
  if (!Array.isArray(balances)) throw new Error('تعذر قراءة بيانات رصيد المحفظة');
  const asset = balances.map(object).find((row) => row['asset_code'] === WALLET_ASSET && row['asset_issuer'] === WALLET_ISSUER);
  if (!asset) return 0;
  const raw = asset['balance'];
  if (typeof raw !== 'string' || !/^\d+(?:\.\d+)?$/.test(raw)) throw new Error('استجابة رصيد المحفظة غير صالحة');
  const amount = Number(raw);
  if (!Number.isFinite(amount)) throw new Error('استجابة رصيد المحفظة غير صالحة');
  return amount;
}

export async function readWalletBalance(db: typeof supabaseAdmin) {
  const checkedAt = new Date().toISOString();
  try {
    const config = await settings(db);
    if (!config) return { ok: false as const, amount: null, currency: WALLET_ASSET, checkedAt, message: 'احفظ مفتاح المحفظة في الإعدادات أولاً' };
    const secret = await decrypt(config.encrypted_secret_key);
    // Prefer the address derived from the actual recharge key, never a different wallet.
    const address = secret.startsWith('S') && secret.length === 56
      ? Keypair.fromSecret(secret).publicKey()
      : config.public_key;
    if (!address) return { ok: false as const, amount: null, currency: WALLET_ASSET, checkedAt, message: 'عنوان المحفظة غير مضبوط؛ تحقق من مفتاح الحساب في الإعدادات' };
    Keypair.fromPublicKey(address);
    const result = await provider(db, `/accounts/${address}`, 'GET', {}, null, false, { baseUrl: 'https://horizon.stellar.org', auth: 'none' });
    if (!result.ok) return { ok: false as const, amount: null, currency: WALLET_ASSET, checkedAt, message: result.status === 404 ? 'المحفظة غير موجودة أو غير مفعّلة على الشبكة' : 'تعذر تحديث الرصيد الآن؛ حاول مجدداً' };
    return { ok: true as const, amount: walletAmount(result.body), currency: WALLET_ASSET, checkedAt, message: null };
  } catch {
    return { ok: false as const, amount: null, currency: WALLET_ASSET, checkedAt, message: 'تعذر قراءة رصيد المحفظة؛ تحقق من مفتاح الحساب أو أعد المحاولة' };
  }
}