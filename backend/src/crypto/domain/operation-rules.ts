export const OPERATION_TYPES = ['P2P_BUY', 'SPOT_SWAP', 'OPENING_BALANCE'] as const;
export const COST_CURRENCIES = ['ARS', 'USDT'] as const;

export type OperationType = (typeof OPERATION_TYPES)[number];
export type CostCurrency = (typeof COST_CURRENCIES)[number];
export type OperationSource = 'MANUAL' | 'BINANCE';

export interface OperationInput {
  type: OperationType;
  givenAsset?: string | null;
  givenAmount?: string | null;
  receivedAsset?: string | null;
  receivedAmount?: string | null;
  feeAsset?: string | null;
  feeAmount?: string | null;
  costAmount?: string | null;
  costCurrency?: CostCurrency | null;
  externalId?: string | null;
  notes?: string | null;
  executedAt?: string | null;
}

export type NormalizedOperation = Required<OperationInput>;

export const FIAT_ASSETS = ['ARS', 'USD'] as const;
const isFiat = (asset: string | null) => (FIAT_ASSETS as readonly (string | null)[]).includes(asset);
/** Mirrors numeric(36,18): at most 18 integer and 18 decimal digits. */
const AMOUNT = /^\d{1,18}(\.\d{1,18})?$/;
const ASSET = /^[A-Z0-9]{2,10}$/;

const blankToNull = (value?: string | null) => value?.trim() || null;
const toAsset = (value?: string | null) => blankToNull(value)?.toUpperCase() ?? null;

export function normalizeOperation(input: OperationInput): NormalizedOperation {
  return {
    type: input.type,
    givenAsset: toAsset(input.givenAsset),
    givenAmount: input.givenAmount ?? null,
    receivedAsset: toAsset(input.receivedAsset),
    receivedAmount: input.receivedAmount ?? null,
    feeAsset: toAsset(input.feeAsset),
    feeAmount: input.feeAmount ?? null,
    costAmount: input.costAmount ?? null,
    costCurrency: input.costCurrency ?? null,
    externalId: blankToNull(input.externalId),
    notes: blankToNull(input.notes),
    executedAt: input.executedAt ?? null,
  };
}

/** Returns every broken rule; an empty list means the operation can be stored. */
export function validateOperation(op: NormalizedOperation): string[] {
  if (!OPERATION_TYPES.includes(op.type)) return [`type must be one of ${OPERATION_TYPES.join(', ')}`];

  const errors: string[] = [];
  const isOpening = op.type === 'OPENING_BALANCE';

  const required: (keyof NormalizedOperation)[] = ['receivedAsset', 'receivedAmount', 'executedAt'];
  if (!isOpening) required.push('givenAsset', 'givenAmount');
  for (const field of required) {
    if (op[field] === null) errors.push(`${field} is required`);
  }

  for (const field of ['givenAmount', 'receivedAmount', 'feeAmount', 'costAmount'] as const) {
    const amount = op[field];
    if (amount !== null && !(AMOUNT.test(amount) && /[1-9]/.test(amount))) {
      errors.push(`${field} must be a positive decimal with up to 18 integer and 18 decimal digits`);
    }
  }

  for (const field of ['givenAsset', 'receivedAsset', 'feeAsset'] as const) {
    const asset = op[field];
    if (asset !== null && !ASSET.test(asset)) errors.push(`${field} must be 2 to 10 letters or digits`);
  }

  if ((op.feeAsset === null) !== (op.feeAmount === null)) {
    errors.push('feeAsset and feeAmount must be provided together');
  }
  if ((op.costAmount === null) !== (op.costCurrency === null)) {
    errors.push('costAmount and costCurrency must be provided together');
  }
  if (op.costCurrency !== null && !COST_CURRENCIES.includes(op.costCurrency)) {
    errors.push(`costCurrency must be one of ${COST_CURRENCIES.join(', ')}`);
  }

  if (op.type === 'P2P_BUY' && (!isFiat(op.givenAsset) || op.receivedAsset !== 'USDT')) {
    errors.push('P2P_BUY must have givenAsset ARS or USD and receivedAsset USDT');
  }
  if (op.type === 'SPOT_SWAP') {
    if (isFiat(op.givenAsset) || isFiat(op.receivedAsset)) errors.push('SPOT_SWAP assets cannot be ARS or USD');
    if (op.givenAsset === op.receivedAsset) errors.push('SPOT_SWAP assets must be different');
  }

  if (isOpening) {
    if (isFiat(op.receivedAsset)) errors.push('receivedAsset cannot be ARS or USD');
    for (const field of ['givenAsset', 'givenAmount', 'feeAsset', 'feeAmount', 'externalId'] as const) {
      if (op[field] !== null) errors.push(`${field} is not allowed for OPENING_BALANCE`);
    }
  } else if (op.costAmount !== null || op.costCurrency !== null) {
    errors.push('costAmount and costCurrency are only allowed for OPENING_BALANCE');
  }

  return errors;
}

/** Removes the zero padding Postgres adds to numeric(36,18), without any float conversion. */
export function trimDecimal(value: string): string {
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}
