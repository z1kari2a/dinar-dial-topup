import { describe, expect, it } from 'vitest';
import { amountInDarja } from './money-words';

describe('Algerian monetary wording', () => {
  it('reads 2000 dinars as ميتين الف', () => expect(amountInDarja(2000)).toBe('ميتين الف'));
  it('reads 20000 dinars as زوج ملاين', () => expect(amountInDarja(20000)).toBe('زوج ملاين'));
  it.each([
    [500, 'خمسين الف'], [1000, 'مية الف'], [1500, 'مية وخمسين الف'],
    [2500, 'ميتين وخمسين الف'], [10000, 'مليون'], [25000, 'زوج ملاين وخمسمية الف'],
    [-2000, 'ناقص ميتين الف'], [0, 'صفر'], [2000.25, 'ميتين الف وخمسة وعشرين سنتيم'],
  ])('reads %s without changing the monetary value', (value, words) => expect(amountInDarja(value)).toBe(words));
  it('supports Arabic numeral monetary entry', () => expect(amountInDarja('٢٠٠٠')).toBe('ميتين الف'));
  it.each(['', 'not money', '12.3.4'])('omits invalid or empty input %s', value => expect(amountInDarja(value)).toBe(''));
});