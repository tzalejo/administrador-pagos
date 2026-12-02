import { describe, expect, it } from 'vitest';
import { buildOperationPayload, emptyOperationForm, translateApiMessage } from './crypto-form';

const base = { ...emptyOperationForm, executedAt: '2026-11-30T23:00' };

describe('buildOperationPayload', () => {
  it('builds a P2P buy with fixed ARS/USDT legs and string amounts', () => {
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

describe('translateApiMessage', () => {
  it('maps known backend messages and statuses to Spanish', () => {
    expect(translateApiMessage(409, ['An operation with this order number already exists'])).toBe(
      'Ya existe una operación con ese número de orden.',
    );
    expect(translateApiMessage(400, ['SPOT_SWAP assets cannot be ARS'])).toBe(
      'Un intercambio no puede usar ARS.',
    );
    expect(translateApiMessage(400, ['something new'])).toBe('Datos inválidos. Revise los campos.');
    expect(translateApiMessage(401, [])).toBe('La sesión venció. Vuelva a iniciar sesión.');
    expect(translateApiMessage(500, [])).toBe('No se pudo completar la operación. Intente de nuevo.');
  });
});
