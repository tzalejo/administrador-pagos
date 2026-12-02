import { describe, expect, it } from 'vitest';
import { argentinaYear, formatMonth, formatQuantities } from './crypto-totals';

describe('formatMonth', () => {
  it('names the month of a YYYY-MM key without going through Date', () => {
    expect(formatMonth('2026-01')).toBe('Enero 2026');
    expect(formatMonth('2026-12')).toBe('Diciembre 2026');
  });
});

describe('formatQuantities', () => {
  it('keeps every digit and uses a decimal comma', () => {
    expect(
      formatQuantities([
        { asset: 'ETH', quantity: '999999999999999999.999999999999999999' },
        { asset: 'BNB', quantity: '-0.000000000000000001' },
      ]),
    ).toBe('999999999999999999,999999999999999999 ETH, -0,000000000000000001 BNB');
  });
});

describe('argentinaYear', () => {
  it('is the year in Buenos Aires, not in UTC', () => {
    expect(argentinaYear(new Date('2027-01-01T02:59:00Z'))).toBe(2026);
    expect(argentinaYear(new Date('2027-01-01T03:00:00Z'))).toBe(2027);
  });
});
