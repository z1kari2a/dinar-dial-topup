import { describe, expect, it } from 'vitest';
import { CUSTOMER_ERROR_FALLBACK, customerMessage, customerOrderMessage, customerRejection } from './customer-messages';

describe('customer refusal reasons', () => {
  it('removes the supplier but retains and translates insufficient balance', () => {
    expect(customerRejection('SofizPay: Insufficient balance.')).toBe('سبب الرفض: الرصيد غير كافٍ.');
  });
  it('removes the supplier but retains and translates an invalid phone number', () => {
    expect(customerRejection('SofizPay: Invalid phone number.')).toBe('سبب الرفض: رقم الهاتف غير صحيح.');
  });
  it('prefers the actual status_message over a generic message', () => {
    expect(customerRejection({ status_message: 'SofizPay: Invalid phone number.', message: 'Request failed' })).toBe('سبب الرفض: رقم الهاتف غير صحيح.');
  });
  it('reads nested API errors without exposing the object', () => {
    expect(customerRejection({ error: { message: 'SofizPay: Insufficient balance.' } })).toBe('سبب الرفض: الرصيد غير كافٍ.');
  });
  it('strips domains and transport metadata without hiding the rejection', () => {
    expect(customerRejection('https://epay.sofizpay.com/api/operations HTTP 400 provider=OtherVendor Invalid phone number. request_id=abc123')).toBe('سبب الرفض: رقم الهاتف غير صحيح.');
  });
  it('retains unrecognized original reasons rather than replacing them', () => {
    expect(customerRejection('SofizPay: تجاوز الحد اليومي للشحن')).toBe('سبب الرفض: تجاوز الحد اليومي للشحن');
  });
  it('keeps credential failure reasons without showing provider field names', () => {
    expect(customerRejection('SofizPay: encrypted_sk is required')).toBe('سبب الرفض: بيانات تفعيل الخدمة غير مكتملة');
    expect(customerRejection('SofizPay: Invalid secret key format')).toBe('سبب الرفض: تعذّر التحقق من صلاحية الخدمة');
  });
  it('never returns an empty or identity-only error', () => {
    for (const source of [null, '', {}, 'SofizPay: https://sofizpay.com HTTP 500']) {
      expect(customerRejection(source)).toBe(CUSTOMER_ERROR_FALLBACK);
    }
  });
  it('does not mutate the original administration diagnostics', () => {
    const source = { status: 'Failed', status_message: 'SofizPay: Invalid phone number.', last_api_response: { message: 'Original response' } };
    expect(customerOrderMessage(source)).toBe('سبب الرفض: رقم الهاتف غير صحيح.');
    expect(source.status_message).toBe('SofizPay: Invalid phone number.');
    expect(source.last_api_response.message).toBe('Original response');
  });
  it('falls back to the saved API response when status_message is empty', () => {
    expect(customerOrderMessage({ status: 'Failed', status_message: '', last_api_response: { error: 'SofizPay: Insufficient balance.' } })).toBe('سبب الرفض: الرصيد غير كافٍ.');
  });
  it('sanitizing an already sanitized message does not duplicate its prefix', () => {
    expect(customerRejection(customerRejection('SofizPay: Insufficient balance.'))).toBe('سبب الرفض: الرصيد غير كافٍ.');
    expect(customerMessage(new Error('SofizPay: Invalid phone number.'))).toBe('رقم الهاتف غير صحيح.');
  });
});