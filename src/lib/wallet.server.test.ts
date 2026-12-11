import { describe, expect, it } from 'vitest';
import { walletAmount, WALLET_ISSUER } from './wallet.server';

describe('official wallet balance', () => {
  it('reads the exact provider DZT asset rather than XLM or another issuer', () => {
    expect(walletAmount({ balances: [
      { asset_type: 'native', balance: '9.0' },
      { asset_code: 'DZT', asset_issuer: 'other', balance: '8000.0' },
      { asset_code: 'DZT', asset_issuer: WALLET_ISSUER, balance: '1250.7500000' },
    ] })).toBe(1250.75);
  });
  it('reads a genuine zero balance', () => {
    expect(walletAmount({ balances: [{ asset_code: 'DZT', asset_issuer: WALLET_ISSUER, balance: '0.0000000' }] })).toBe(0);
  });
  it('returns zero for an existing account without the DZT asset as the SDK does', () => {
    expect(walletAmount({ balances: [] })).toBe(0);
  });
  it('does not report an unavailable account as zero', () => {
    expect(() => walletAmount({ status: 404 })).toThrow();
  });
  it('rejects invalid asset amounts rather than inventing a balance', () => {
    expect(() => walletAmount({ balances: [{ asset_code: 'DZT', asset_issuer: WALLET_ISSUER, balance: 'invalid' }] })).toThrow();
  });
});