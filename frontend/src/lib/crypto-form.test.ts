import { describe, expect, it } from 'vitest';
import {
  buildOperationPayload,
  buildUpdatePayload,
  emptyOperationForm,
  formFromOperation,
  translateApiMessage,
} from './crypto-form';
import type { CryptoOperation } from './api';

const base = { ...emptyOperationForm, executedAt: '2026-11-30T23:00' };

describe('buildOperationPayload', () => {
  it('builds a P2P buy paid in ARS by default and string amounts', () => {
    const { payload } = buildOperationPayload({
      ...base,
      givenAmount: '150000,50',
      receivedAmount: '100.000000000000000001',
      externalId: ' 123 ',
      costAmount: '9',
    });
    expect(payload).toMatchObject({
      type: 'P2P_BUY',
      givenAsset: 'ARS',
      givenAmount: '150000.50',
      receivedAsset: 'USDT',
      receivedAmount: '100.000000000000000001',
      externalId: '123',
    });
    expect(payload?.executedAt).toMatch(/^2026-11-30T23:00:00[+-]\d{2}:\d{2}$/);
    expect(payload).not.toHaveProperty('costAmount');
  });

  it('sends only the received leg and cost for an opening balance', () => {
    const { payload } = buildOperationPayload({
      ...base,
      type: 'OPENING_BALANCE',
      givenAmount: '5',
      receivedAsset: 'bnb',
      receivedAmount: '1',
      externalId: '123',
    });
    expect(payload).toEqual({
      type: 'OPENING_BALANCE',
      receivedAsset: 'BNB',
      receivedAmount: '1',
      executedAt: expect.any(String),
    });
  });

  it('reports Spanish errors and no payload', () => {
    const { payload, errors } = buildOperationPayload({
      ...emptyOperationForm,
      type: 'SPOT_SWAP',
      givenAsset: 'USDT',
      givenAmount: '1.000,5',
      receivedAsset: 'USDT',
      receivedAmount: '1',
      feeAmount: '1',
    });
    expect(payload).toBeUndefined();
    expect(errors).toEqual([
      'Ingrese la fecha y hora.',
      'Monto entregado: use un número positivo, sin separador de miles y con hasta 18 decimales.',
      'La comisión necesita monto y activo.',
      'Los activos entregado y recibido deben ser distintos.',
    ]);
  });
});

const thousands = (label: string, currency = 'ARS') =>
  `${label}: escriba el monto en ${currency} sin separador de miles (por ejemplo, 150000).`;

describe('ARS thousands separator', () => {
  it('rejects it in the P2P given amount', () => {
    const { payload, errors } = buildOperationPayload({
      ...base,
      givenAmount: '150.000',
      receivedAmount: '1.250',
    });
    expect(payload).toBeUndefined();
    expect(errors).toEqual([thousands('Monto entregado')]);
  });

  it('rejects it in a USD P2P given amount, naming the currency', () => {
    const { payload, errors } = buildOperationPayload({
      ...base,
      givenAsset: 'USD',
      givenAmount: '1.500',
      receivedAmount: '1.250',
    });
    expect(payload).toBeUndefined();
    expect(errors).toEqual([thousands('Monto entregado', 'USD')]);
  });

  it('rejects it in an ARS opening cost and an ARS fee', () => {
    expect(
      buildOperationPayload({
        ...base,
        type: 'OPENING_BALANCE',
        receivedAsset: 'BTC',
        receivedAmount: '1.250',
        costAmount: '150.000',
        costCurrency: 'ARS',
      }).errors,
    ).toEqual([thousands('Costo')]);
    expect(
      buildOperationPayload({
        ...base,
        givenAmount: '150000',
        receivedAmount: '100',
        feeAmount: '1.500',
        feeAsset: 'ARS',
      }).errors,
    ).toEqual([thousands('Monto de la comisión')]);
  });

  it('keeps three crypto decimals', () => {
    const { payload } = buildOperationPayload({
      ...base,
      type: 'OPENING_BALANCE',
      receivedAsset: 'BTC',
      receivedAmount: '1.250',
      costAmount: '1.500',
      costCurrency: 'USDT',
    });
    expect(payload).toMatchObject({ receivedAmount: '1.250', costAmount: '1.500' });
  });
});

describe('P2P buy paid in USD', () => {
  const usd: CryptoOperation = {
    id: 8,
    type: 'P2P_BUY',
    givenAsset: 'USD',
    givenAmount: '100.5',
    receivedAsset: 'USDT',
    receivedAmount: '99',
    feeAsset: null,
    feeAmount: null,
    costAmount: null,
    costCurrency: null,
    externalId: null,
    notes: null,
    executedAt: '2026-03-10T15:42:00.000Z',
    source: 'MANUAL',
  };

  it('sends the chosen currency', () => {
    const { payload } = buildOperationPayload({
      ...base,
      givenAsset: 'USD',
      givenAmount: '100,5',
      receivedAmount: '99',
    });
    expect(payload).toMatchObject({ givenAsset: 'USD', givenAmount: '100.5', receivedAsset: 'USDT' });
  });

  it('keeps the currency when editing', () => {
    const form = formFromOperation(usd);
    expect(form.givenAsset).toBe('USD');
    expect(buildUpdatePayload(form, usd).payload?.givenAsset).toBe('USD');
  });

  it.each(['ARS', 'USD'])('rejects %s in swaps and opening balances', (fiat) => {
    const form = { ...base, givenAmount: '1', receivedAmount: '1' };
    expect(
      buildOperationPayload({ ...form, type: 'SPOT_SWAP', givenAsset: fiat, receivedAsset: 'BTC' }).errors,
    ).toEqual(['Un intercambio no puede usar ARS ni USD.']);
    expect(
      buildOperationPayload({ ...form, type: 'OPENING_BALANCE', receivedAsset: fiat }).errors,
    ).toEqual(['El saldo inicial no puede ser en ARS ni USD.']);
  });
});

const stored: CryptoOperation = {
  id: 7,
  type: 'SPOT_SWAP',
  givenAsset: 'SOL',
  givenAmount: '1.125',
  receivedAsset: 'BTC',
  receivedAmount: '0.000000000000000001',
  feeAsset: 'BNB',
  feeAmount: '0.001',
  costAmount: null,
  costCurrency: null,
  externalId: 'A1',
  notes: 'note',
  executedAt: '2026-03-10T15:42:37.000Z',
  source: 'MANUAL',
};

describe('formFromOperation', () => {
  it('prefills exact strings, any stored asset and the original local time', () => {
    const form = formFromOperation(stored);
    expect(form).toMatchObject({
      type: 'SPOT_SWAP',
      givenAsset: 'SOL',
      givenAmount: '1,125',
      receivedAmount: '0,000000000000000001',
      feeAmount: '0,001',
      costAmount: '',
      costCurrency: '',
      externalId: 'A1',
      notes: 'note',
    });
    expect(new Date(form.executedAt).getTime()).toBe(Date.parse('2026-03-10T15:42:00Z'));
  });

  it('prefills a stored ARS amount with decimals so it stays valid', () => {
    const form = formFromOperation({
      ...stored,
      type: 'P2P_BUY',
      givenAsset: 'ARS',
      givenAmount: '1500.125',
      receivedAsset: 'USDT',
      feeAsset: null,
      feeAmount: null,
    });
    expect(buildUpdatePayload(form, stored).payload?.givenAmount).toBe('1500.125');
  });
});

describe('buildUpdatePayload', () => {
  it('sends null for cleared fields and omits an untouched date', () => {
    const { payload } = buildUpdatePayload(
      { ...formFromOperation(stored), feeAmount: '', feeAsset: '', externalId: '', notes: ' ' },
      stored,
    );
    expect(payload).toEqual({
      type: 'SPOT_SWAP',
      givenAsset: 'SOL',
      givenAmount: '1.125',
      receivedAsset: 'BTC',
      receivedAmount: '0.000000000000000001',
      feeAsset: null,
      feeAmount: null,
      costAmount: null,
      costCurrency: null,
      externalId: null,
      notes: null,
    });
  });

  it('sends a changed date with an offset', () => {
    const { payload } = buildUpdatePayload(
      { ...formFromOperation(stored), executedAt: '2026-04-01T10:00' },
      stored,
    );
    expect(payload?.executedAt).toMatch(/^2026-04-01T10:00:00[+-]\d{2}:\d{2}$/);
  });

  it('clears the fields of the previous type', () => {
    const { payload } = buildUpdatePayload(
      { ...formFromOperation(stored), type: 'OPENING_BALANCE' },
      stored,
    );
    expect(payload).toMatchObject({
      givenAsset: null,
      givenAmount: null,
      feeAsset: null,
      feeAmount: null,
      externalId: null,
    });
  });

  it('reports errors and no payload', () => {
    const result = buildUpdatePayload({ ...formFromOperation(stored), receivedAmount: '' }, stored);
    expect(result.payload).toBeUndefined();
    expect(result.errors).toHaveLength(1);
  });
});

describe('translateApiMessage', () => {
  it('maps known backend messages and statuses to Spanish', () => {
    expect(translateApiMessage(409, ['An operation with this order number already exists'])).toBe(
      'Ya existe una operación con ese número de orden.',
    );
    expect(translateApiMessage(400, ['SPOT_SWAP assets cannot be ARS or USD'])).toBe(
      'Un intercambio no puede usar ARS ni USD.',
    );
    expect(translateApiMessage(400, ['receivedAsset cannot be ARS or USD'])).toBe(
      'El saldo inicial no puede ser en ARS ni USD.',
    );
    expect(translateApiMessage(400, ['something new'])).toBe('Datos inválidos. Revise los campos.');
    expect(translateApiMessage(401, [])).toBe('La sesión venció. Vuelva a iniciar sesión.');
    expect(translateApiMessage(500, [])).toBe('No se pudo completar la operación. Intente de nuevo.');
  });
});
