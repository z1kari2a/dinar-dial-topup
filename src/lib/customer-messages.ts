/** Presentation-only: never use these values to overwrite provider diagnostics. */
export const CUSTOMER_ERROR_FALLBACK = 'تعذّر تنفيذ الطلب، يرجى المحاولة لاحقاً.';

export function extractFailureReason(value: unknown, depth = 0): string {
  if (depth > 5 || value == null) return '';
  if (typeof value === 'string') {
    const text = value.trim();
    if (/^[\[{]/.test(text)) {
      try { return extractFailureReason(JSON.parse(text), depth + 1); } catch { /* Plain text below. */ }
    }
    return text;
  }
  if (value instanceof Error) return extractFailureReason(value.message, depth + 1);
  if (typeof value !== 'object' || Array.isArray(value)) return '';
  const row = value as Record<string, unknown>;
  for (const key of ['status_message', 'error', 'message', 'detail', 'reason', 'operation', 'data']) {
    const reason = extractFailureReason(row[key], depth + 1);
    if (reason) return reason;
  }
  return '';
}

/** Strip only identity/transport metadata, preserving the actual refusal text. */
export function customerMessage(value: unknown): string {
  let text = extractFailureReason(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi, ' ')
    .replace(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|dz|app|dev|pay|co|ai)\b(?:\/[^\s]*)?/gi, ' ')
    .replace(/(?:provider|supplier|vendor|upstream|المورد|المزوّد|المزود)(?:\s+name)?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;:،؛]+)/gi, ' ')
    .replace(/(?:Sofiz[\s-]*Pay|SofizPay\s+Integration|سوفيز\s*باي|موبيليس|أوريدو|جيزي|Mobilis|Ooredoo|Djezzy|Alg[eé]rie\s*T[eé]l[eé]com|اتصالات الجزائر|Sonelgaz|سونلغاز|SEAAL|سيال|ADE|Idoom)/gi, ' ')
    .replace(/\b(?:encrypted_sk|api[_ -]?key|authorization|bearer|token|request[_ -]?id|trace[_ -]?id|endpoint|host)\s*[:=]\s*[^\s,;]+/gi, ' ')
    .replace(/\b(?:GET|POST|PATCH|PUT|DELETE)\s+\/[^\s,;]+/g, ' ')
    .replace(/\bHTTP(?:\/\d(?:\.\d)?)?\s*[:=]?\s*\d{3}\b/gi, ' ')
    .replace(/\b(?:API|Integration)\b/gi, ' ')
    .replace(/\bencrypted_sk\s+is\s+required\b/gi, 'بيانات تفعيل الخدمة غير مكتملة')
    .replace(/\binvalid\s+(?:secret\s+|encrypted\s+)?key(?:\s+format)?\b/gi, 'تعذّر التحقق من صلاحية الخدمة')
    .replace(/\bInvalid\s+JSON\b/gi, 'صيغة بيانات الطلب غير صحيحة')
    .replace(/\b(?:non[- ]JSON|not\s+JSON)\b/gi, 'بصيغة غير صالحة')
    .replace(/\bJSON\b/g, 'بيانات')
    .replace(/سبب الرفض\s*[:：]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:：,،;؛.\-–()[\]]+|[\s:：,،;؛\-–()[\]]+$/g, '')
    .trim();
  text = text
    .replace(/insufficient\s+(?:wallet\s+|account\s+)?(?:balance|funds)/gi, 'الرصيد غير كافٍ')
    .replace(/invalid\s+(?:phone|mobile|telephone)\s+number/gi, 'رقم الهاتف غير صحيح')
    .replace(/invalid\s+(?:player|account)\s*(?:id|identifier)/gi, 'معرف اللاعب أو الحساب غير صحيح')
    .replace(/invalid\s+(?:api\s*)?key/gi, 'تعذّر التحقق من صلاحية الخدمة')
    .replace(/(?:service\s+unavailable|temporarily\s+unavailable)/gi, 'الخدمة غير متاحة حالياً')
    .replace(/\s+([.،])/g, '$1');
  return /[\p{L}\p{N}]/u.test(text) ? text : CUSTOMER_ERROR_FALLBACK;
}

export function customerRejection(value: unknown): string {
  const reason = customerMessage(value);
  return reason === CUSTOMER_ERROR_FALLBACK ? reason : `سبب الرفض: ${reason}`;
}

export function customerOrderMessage(tx: { status: string; status_message?: unknown; last_api_response?: unknown }): string {
  if (tx.status === 'Completed') return 'تم الشحن بنجاح';
  if (tx.status === 'Failed') {
    return customerRejection(extractFailureReason(tx.status_message) || extractFailureReason(tx.last_api_response));
  }
  return 'أُرسل الطلب وهو قيد المعالجة';
}