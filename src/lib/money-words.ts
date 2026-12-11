const small = ['صفر', 'واحد', 'زوج', 'ثلاثة', 'ربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'حداش', 'طناش', 'تلطاش', 'ربعتاش', 'خمستاش', 'ستاش', 'سبعتاش', 'ثمنتاش', 'تسعتاش'];
const tens = ['', '', 'عشرين', 'ثلاثين', 'ربعين', 'خمسين', 'ستين', 'سبعين', 'ثمانين', 'تسعين'];
const hundreds = ['', 'مية', 'ميتين', 'ثلاثمية', 'ربعمية', 'خمسمية', 'ستمية', 'سبعمية', 'ثمانمية', 'تسعمية'];

function underThousand(n: number): string {
  if (n < 20) return small[n] ?? '';
  if (n < 100) return n % 10 ? `${small[n % 10]} و${tens[Math.floor(n / 10)]}` : tens[Math.floor(n / 10)] ?? '';
  const head = hundreds[Math.floor(n / 100)] ?? '';
  return n % 100 ? `${head} و${underThousand(n % 100)}` : head;
}

/** Presentation only: Algerian colloquial money counts centimes, without changing DZD amounts sent or stored. */
export function amountInDarja(value: string | number | null): string {
  if (value === null || (typeof value === 'string' && !value.trim())) return '';
  const normalized = typeof value === 'string' ? value.trim().replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)).replace('٫', '.').replace(',', '.') : String(value);
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return '';
  const dinars = Number(normalized);
  const cents = Math.round(Math.abs(dinars) * 100);
  if (!Number.isSafeInteger(cents) || cents >= 1_000_000_000_000) return '';
  if (cents === 0) return 'صفر';
  const parts: string[] = [];
  let remainder = cents;
  for (const group of [
    { scale: 1_000_000_000, one: 'مليار', two: 'زوج ملاير', plural: 'ملاير', singular: 'مليار' },
    { scale: 1_000_000, one: 'مليون', two: 'زوج ملاين', plural: 'ملاين', singular: 'مليون' },
    { scale: 1_000, one: 'الف', two: 'الفين', plural: 'الاف', singular: 'الف' },
  ]) {
    const count = Math.floor(remainder / group.scale);
    if (count) parts.push(count === 1 ? group.one : count === 2 ? group.two : `${underThousand(count)} ${count < 11 ? group.plural : group.singular}`);
    remainder %= group.scale;
  }
  if (remainder) parts.push(`${underThousand(remainder)} سنتيم`);
  return `${dinars < 0 ? 'ناقص ' : ''}${parts.join(' و')}`;
}