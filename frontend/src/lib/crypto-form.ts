import {
  formatDecimal,
  looksLikeThousands,
  parseDecimal,
  toDateTimeLocal,
  toOffsetDateTime,
} from './crypto-format';
import type {
  CostCurrency,
  CreateCryptoOperationPayload,
  CryptoOperation,
  CryptoOperationType,
  UpdateCryptoOperationPayload,
} from './api';

export const OPERATION_TYPE_LABELS: Record<CryptoOperationType, string> = {
  P2P_BUY: 'Compra P2P',
  SPOT_SWAP: 'Intercambio spot',
  OPENING_BALANCE: 'Saldo inicial',
};

export const CRYPTO_ASSETS = ['BTC', 'USDT', 'USDC', 'ETH', 'BNB'] as const;

/** Currencies that can pay a P2P buy; the first one is the default. */
export const FIAT_ASSETS = ['ARS', 'USD'] as const;

export const isFiat = (asset?: string) => (FIAT_ASSETS as readonly (string | undefined)[]).includes(asset);

export const emptyOperationForm = {
  type: 'P2P_BUY' as CryptoOperationType,
  givenAsset: '',
  givenAmount: '',
  receivedAsset: '',
  receivedAmount: '',
  feeAsset: '',
  feeAmount: '',
  costAmount: '',
  costCurrency: '' as CostCurrency | '',
  executedAt: '',
  externalId: '',
  notes: '',
};

export type OperationForm = typeof emptyOperationForm;

const ASSET = /^[A-Z0-9]{2,10}$/;

/** Builds the API payload using only the fields that apply to the selected type. */
export function buildOperationPayload(
  form: OperationForm,
): { payload?: CreateCryptoOperationPayload; errors: string[] } {
  const errors: string[] = [];
  const isOpening = form.type === 'OPENING_BALANCE';
  const isP2p = form.type === 'P2P_BUY';

  const amount = (raw: string, label: string, currency?: string) => {
    const value = parseDecimal(raw);
    if (value === null) {
      errors.push(`${label}: use un número positivo, sin separador de miles y con hasta 18 decimales.`);
    } else if (isFiat(currency) && looksLikeThousands(raw)) {
      errors.push(`${label}: escriba el monto en ${currency} sin separador de miles (por ejemplo, 150000).`);
    }
    return value ?? '';
  };
  const asset = (raw: string, label: string) => {
    const value = raw.trim().toUpperCase();
    if (!ASSET.test(value)) errors.push(`${label}: use de 2 a 10 letras o números.`);
    return value;
  };

  if (!form.executedAt) errors.push('Ingrese la fecha y hora.');

  const payload: CreateCryptoOperationPayload = {
    type: form.type,
    executedAt: form.executedAt ? toOffsetDateTime(form.executedAt) : '',
  };

  if (!isOpening) {
    payload.givenAsset = isP2p ? form.givenAsset || FIAT_ASSETS[0] : asset(form.givenAsset, 'Activo entregado');
    payload.givenAmount = amount(form.givenAmount, 'Monto entregado', payload.givenAsset);
  }
  payload.receivedAsset = isP2p ? 'USDT' : asset(form.receivedAsset, 'Activo recibido');
  payload.receivedAmount = amount(form.receivedAmount, 'Monto recibido');

  if (!isOpening && (form.feeAmount.trim() || form.feeAsset.trim())) {
    if (!form.feeAmount.trim() || !form.feeAsset.trim()) {
      errors.push('La comisión necesita monto y activo.');
    } else {
      payload.feeAsset = asset(form.feeAsset, 'Activo de la comisión');
      payload.feeAmount = amount(form.feeAmount, 'Monto de la comisión', payload.feeAsset);
    }
  }

  if (isOpening && (form.costAmount.trim() || form.costCurrency)) {
    if (!form.costAmount.trim() || !form.costCurrency) {
      errors.push('El costo necesita monto y moneda.');
    } else {
      payload.costAmount = amount(form.costAmount, 'Costo', form.costCurrency);
      payload.costCurrency = form.costCurrency;
    }
  }

  if (form.type === 'SPOT_SWAP') {
    if (isFiat(payload.givenAsset) || isFiat(payload.receivedAsset)) {
      errors.push('Un intercambio no puede usar ARS ni USD.');
    } else if (payload.givenAsset && payload.givenAsset === payload.receivedAsset) {
      errors.push('Los activos entregado y recibido deben ser distintos.');
    }
  }
  if (isOpening && isFiat(payload.receivedAsset)) errors.push('El saldo inicial no puede ser en ARS ni USD.');

  if (!isOpening && form.externalId.trim()) payload.externalId = form.externalId.trim();
  if (form.notes.trim()) payload.notes = form.notes.trim();

  return errors.length ? { errors } : { payload, errors };
}

/** Prefills the form with a stored operation. Amounts use a decimal comma, never rounded. */
export function formFromOperation(op: CryptoOperation): OperationForm {
  const amount = (value: string | null) => (value === null ? '' : formatDecimal(value));
  return {
    type: op.type,
    givenAsset: op.givenAsset ?? '',
    givenAmount: amount(op.givenAmount),
    receivedAsset: op.receivedAsset,
    receivedAmount: amount(op.receivedAmount),
    feeAsset: op.feeAsset ?? '',
    feeAmount: amount(op.feeAmount),
    costAmount: amount(op.costAmount),
    costCurrency: op.costCurrency ?? '',
    executedAt: toDateTimeLocal(new Date(op.executedAt)),
    externalId: op.externalId ?? '',
    notes: op.notes ?? '',
  };
}

/**
 * PATCH keeps omitted fields, so every empty or inapplicable field is sent as null.
 * An untouched date is omitted: the input has no seconds and would truncate the stored value.
 */
export function buildUpdatePayload(
  form: OperationForm,
  original: CryptoOperation,
): { payload?: UpdateCryptoOperationPayload; errors: string[] } {
  const { payload, errors } = buildOperationPayload(form);
  if (!payload) return { errors };

  const { executedAt, ...fields } = payload;
  const unchangedDate = form.executedAt === toDateTimeLocal(new Date(original.executedAt));
  return {
    errors,
    payload: {
      givenAsset: null,
      givenAmount: null,
      feeAsset: null,
      feeAmount: null,
      costAmount: null,
      costCurrency: null,
      externalId: null,
      notes: null,
      ...fields,
      ...(!unchangedDate && { executedAt }),
    },
  };
}

// Backend crypto messages are in English; the UI is in Spanish.
const API_MESSAGES: Record<string, string> = {
  'An operation with this order number already exists': 'Ya existe una operación con ese número de orden.',
  'P2P_BUY must have givenAsset ARS or USD and receivedAsset USDT':
    'Una compra P2P se paga en ARS o USD y recibe USDT.',
  'SPOT_SWAP assets cannot be ARS or USD': 'Un intercambio no puede usar ARS ni USD.',
  'SPOT_SWAP assets must be different': 'Los activos entregado y recibido deben ser distintos.',
  'receivedAsset cannot be ARS or USD': 'El saldo inicial no puede ser en ARS ni USD.',
};

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Datos inválidos. Revise los campos.',
  401: 'La sesión venció. Vuelva a iniciar sesión.',
  403: 'Solo se pueden modificar operaciones manuales.',
  404: 'La operación no existe.',
  409: 'Ya existe una operación con ese número de orden.',
};

export function translateApiMessage(status: number, messages: string[]): string {
  const known = messages.map((m) => API_MESSAGES[m]).filter(Boolean);
  if (known.length) return known.join(' ');
  return STATUS_MESSAGES[status] ?? 'No se pudo completar la operación. Intente de nuevo.';
}
