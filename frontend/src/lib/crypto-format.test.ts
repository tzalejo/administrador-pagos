import { describe, expect, it } from 'vitest';
import {
  formatDecimal,
  looksLikeThousands,
  parseDecimal,
  toDateTimeLocal,
  toOffsetDateTime,
} from './crypto-format';

describe('parseDecimal', () => {
  it('accepts a comma or a dot as the decimal separator', () => {
    expect(parseDecimal('1,5')).toBe('1.5');
    expect(parseDecimal('1.5')).toBe('1.5');
    expect(parseDecimal(' 150000 ')).toBe('150000');
  });

  it('keeps 18 integer and 18 decimal digits untouched', () => {
    expect(parseDecimal('0,000000000000000001')).toBe('0.000000000000000001');
    expect(parseDecimal('123456789012345678.123456789012345678')).toBe(
      '123456789012345678.123456789012345678',
    );
  });

  it.each(['', '1.234,5', '1,234.5', '1.000.000', '-1', '1e5', 'abc', '1,', ',5', '0', '0,00'])(
    'rejects %j',
    (raw) => expect(parseDecimal(raw)).toBeNull(),
  );

  it('rejects more than 18 integer or decimal digits', () => {
    expect(parseDecimal('0,0000000000000000001')).toBeNull();
    expect(parseDecimal('1234567890123456789')).toBeNull();
  });
});

describe('formatDecimal', () => {
  it('shows a comma without rounding or grouping', () => {
    expect(formatDecimal('150000.000000000000000001')).toBe('150000,000000000000000001');
    expect(formatDecimal('100')).toBe('100');
  });
});

describe('toOffsetDateTime', () => {
  it('appends the explicit offset to a datetime-local value', () => {
    expect(toOffsetDateTime('2026-11-30T23:00', 180)).toBe('2026-11-30T23:00:00-03:00');
    expect(toOffsetDateTime('2026-01-01T10:15', -330)).toBe('2026-01-01T10:15:00+05:30');
    expect(toOffsetDateTime('2026-01-01T10:15', 0)).toBe('2026-01-01T10:15:00+00:00');
  });

  it('uses the browser offset for that date by default', () => {
    const value = '2026-06-15T12:00';
    expect(new Date(toOffsetDateTime(value)).getTime()).toBe(new Date(value).getTime());
  });
});

describe('looksLikeThousands', () => {
  it.each(['150.000', ' 1.500 ', '12.345', '150000.000'])('flags %j', (raw) =>
    expect(looksLikeThousands(raw)).toBe(true),
  );

  it.each(['0.001', '0.500', '00.500', '1.25', '1.2500', '150,000', '150000', ''])(
    'does not flag %j',
    (raw) => expect(looksLikeThousands(raw)).toBe(false),
  );
});

describe('toDateTimeLocal', () => {
  it('shows an instant in local time for a datetime-local input', () => {
    expect(toDateTimeLocal(new Date(2026, 0, 5, 9, 7, 30))).toBe('2026-01-05T09:07');
  });
});
