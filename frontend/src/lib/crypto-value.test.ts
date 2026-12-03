import { describe, expect, it } from 'vitest';
import { formatUsdt, valueHoldings } from './crypto-value';

const prices = { USDT: '1', BTC: '97000.12', ETH: '3600.5' };

describe('valueHoldings', () => {
  it('multiplies and adds without losing any digit', () => {
    const { rows, total, partial } = valueHoldings(
      [
        { asset: 'BTC', quantity: '999999999999999999.999999999999999999' },
        { asset: 'USDT', quantity: '0.000000000000000001' },
      ],
      prices,
    );

    expect(rows[0]).toEqual({
      asset: 'BTC',
      quantity: '999999999999999999.999999999999999999',
      price: '97000.12',
      value: '97000119999999999999999.99999999999990299988',
    });
    expect(total).toBe('97000119999999999999999.99999999999990300088');
    expect(partial).toBe(false);
  });

  it('keeps the sign of negative quantities', () => {
    const { rows, total } = valueHoldings(
      [
        { asset: 'ETH', quantity: '-0.5' },
        { asset: 'USDT', quantity: '100' },
      ],
      prices,
    );

    expect(rows[0].value).toBe('-1800.25');
    expect(total).toBe('-1700.25');
  });

  it('leaves assets without a price unvalued and marks the total as partial', () => {
    const { rows, total, partial } = valueHoldings(
      [
        { asset: 'SOL', quantity: '3' },
        { asset: 'USDT', quantity: '10' },
        { asset: 'constructor', quantity: '1' },
      ],
      prices,
    );

    expect(rows[0]).toEqual({ asset: 'SOL', quantity: '3', price: null, value: null });
    expect(rows[2].value).toBeNull();
    expect(total).toBe('10');
    expect(partial).toBe(true);
  });

  it('has no total when nothing has a price', () => {
    expect(valueHoldings([{ asset: 'SOL', quantity: '3' }], prices)).toMatchObject({ total: null, partial: true });
  });
});

describe('formatUsdt', () => {
  it.each([
    ['0', '0,00'],
    ['10', '10,00'],
    ['1.5', '1,50'],
    ['1.004999999999999999', '1,00'],
    ['1.005', '1,01'],
    ['0.999', '1,00'],
    ['-1.005', '-1,01'],
    ['-0.001', '0,00'],
    ['97000119999999999999999.99999999999990299988', '97000120000000000000000,00'],
  ])('rounds %s to %s for display', (value, shown) => {
    expect(formatUsdt(value)).toBe(shown);
  });
});
