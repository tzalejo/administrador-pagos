import { OperationInput, normalizeOperation, trimDecimal, validateOperation } from './operation-rules';

const executedAt = '2026-11-15T12:00:00Z';

const p2p: OperationInput = {
  type: 'P2P_BUY',
  givenAsset: 'ARS',
  givenAmount: '150000',
  receivedAsset: 'USDT',
  receivedAmount: '100',
  executedAt,
};
const swap: OperationInput = {
  type: 'SPOT_SWAP',
  givenAsset: 'USDT',
  givenAmount: '60',
  receivedAsset: 'ETH',
  receivedAmount: '0.02',
  executedAt,
};
const opening: OperationInput = {
  type: 'OPENING_BALANCE',
  receivedAsset: 'BNB',
  receivedAmount: '1',
  executedAt,
};

const errorsFor = (input: OperationInput) => validateOperation(normalizeOperation(input));

describe('crypto operation rules', () => {
  it.each([p2p, swap, opening])('accepts a minimal $type', (input) => {
    expect(errorsFor(input)).toEqual([]);
  });

  it.each([
    [p2p, ['givenAsset', 'givenAmount', 'receivedAsset', 'receivedAmount', 'executedAt']],
    [swap, ['givenAsset', 'givenAmount', 'receivedAsset', 'receivedAmount', 'executedAt']],
    [opening, ['receivedAsset', 'receivedAmount', 'executedAt']],
  ])('requires the mandatory fields of $type', (input, fields) => {
    for (const field of fields) {
      expect(errorsFor({ ...input, [field]: null })).toContainEqual(expect.stringContaining(field));
    }
  });

  it('rejects an unknown type', () => {
    expect(errorsFor({ ...p2p, type: 'SALE' as any })).not.toEqual([]);
  });

  it('only allows P2P_BUY from ARS or USD to USDT', () => {
    expect(errorsFor({ ...p2p, givenAsset: 'USD' })).toEqual([]);
    expect(errorsFor({ ...p2p, givenAsset: 'USDC' })).not.toEqual([]);
    expect(errorsFor({ ...p2p, givenAsset: 'EUR' })).not.toEqual([]);
    expect(errorsFor({ ...p2p, receivedAsset: 'BTC' })).not.toEqual([]);
  });

  it('requires different crypto assets in a swap', () => {
    expect(errorsFor({ ...swap, receivedAsset: 'usdt' })).not.toEqual([]);
    expect(errorsFor({ ...swap, givenAsset: 'ARS' })).not.toEqual([]);
    expect(errorsFor({ ...swap, receivedAsset: 'ARS' })).not.toEqual([]);
  });

  it('rejects ARS as an opening balance asset and a given leg on it', () => {
    expect(errorsFor({ ...opening, receivedAsset: 'ARS' })).not.toEqual([]);
    expect(errorsFor({ ...opening, givenAsset: 'USDT', givenAmount: '1' })).not.toEqual([]);
  });

  it.each(['ARS', 'USD'])('treats %s as fiat outside P2P buys', (fiat) => {
    expect(errorsFor({ ...swap, givenAsset: fiat })).toContainEqual('SPOT_SWAP assets cannot be ARS or USD');
    expect(errorsFor({ ...swap, receivedAsset: fiat })).toContainEqual('SPOT_SWAP assets cannot be ARS or USD');
    expect(errorsFor({ ...opening, receivedAsset: fiat })).toContainEqual('receivedAsset cannot be ARS or USD');
  });

  it.each(['0', '0.000', '-1', '1e3', '1,5', '.5', '1.', 'abc', '', ' 1'])(
    'rejects the amount "%s"',
    (amount) => {
      expect(errorsFor({ ...swap, givenAmount: amount })).not.toEqual([]);
    },
  );

  it('accepts 18 decimal and 18 integer places and rejects 19', () => {
    expect(errorsFor({ ...swap, givenAmount: '0.000000000000000001' })).toEqual([]);
    expect(errorsFor({ ...swap, givenAmount: '999999999999999999' })).toEqual([]);
    expect(errorsFor({ ...swap, givenAmount: '0.0000000000000000001' })).not.toEqual([]);
    expect(errorsFor({ ...swap, givenAmount: '1000000000000000000' })).not.toEqual([]);
  });

  it('requires fee amount and fee asset together', () => {
    expect(errorsFor({ ...swap, feeAmount: '0.1' })).not.toEqual([]);
    expect(errorsFor({ ...swap, feeAsset: 'BNB' })).not.toEqual([]);
    expect(errorsFor({ ...swap, feeAsset: 'BNB', feeAmount: '0' })).not.toEqual([]);
    expect(errorsFor({ ...swap, feeAsset: 'BNB', feeAmount: '0.1' })).toEqual([]);
  });

  it('requires cost amount and currency together, only on opening balances', () => {
    expect(errorsFor({ ...opening, costAmount: '10' })).not.toEqual([]);
    expect(errorsFor({ ...opening, costCurrency: 'USDT' })).not.toEqual([]);
    expect(errorsFor({ ...opening, costAmount: '10', costCurrency: 'EUR' as any })).not.toEqual([]);
    expect(errorsFor({ ...opening, costAmount: '10', costCurrency: 'ARS' })).toEqual([]);
    expect(errorsFor({ ...swap, costAmount: '10', costCurrency: 'ARS' })).not.toEqual([]);
  });

  it('rejects fee and order number on an opening balance', () => {
    expect(errorsFor({ ...opening, feeAsset: 'BNB', feeAmount: '0.1' })).not.toEqual([]);
    expect(errorsFor({ ...opening, externalId: '123' })).not.toEqual([]);
  });

  it.each(['A', 'ABCDEFGHIJK', 'BT-C', 'B C'])('rejects the asset "%s"', (asset) => {
    expect(errorsFor({ ...swap, receivedAsset: asset })).not.toEqual([]);
  });

  it('uppercases assets and turns blank or absent optionals into null', () => {
    expect(normalizeOperation({ ...swap, receivedAsset: 'eth', externalId: '  ' })).toMatchObject({
      receivedAsset: 'ETH',
      externalId: null,
      feeAmount: null,
      costAmount: null,
      notes: null,
    });
  });

  it.each([
    ['100.000000000000000000', '100'],
    ['0.000000000000000001', '0.000000000000000001'],
    ['1.500000000000000000', '1.5'],
    ['100', '100'],
  ])('trims stored padding of %s without losing precision', (stored, shown) => {
    expect(trimDecimal(stored)).toBe(shown);
  });
});
