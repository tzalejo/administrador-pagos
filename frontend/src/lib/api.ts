const BASE = '/api';

export class ApiError extends Error {
  readonly status: number;
  readonly messages: string[];

  constructor(status: number, message: string | string[]) {
    super(String(message));
    this.status = status;
    this.messages = [message].flat();
  }
}

function getToken(): string | null {
  return localStorage.getItem('token');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: 'Error desconocido' }));
    throw new ApiError(res.status, error.message ?? 'Error en la petición');
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ access_token: string; user: { id: number; email: string; name: string } }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
      ),
    me: () => request<{ id: number; email: string; name: string }>('/auth/me'),
  },

  categories: {
    list: () => request<Category[]>('/categories'),
  },

  templates: {
    list: () => request<ServiceTemplate[]>('/service-templates'),
    create: (data: CreateTemplatePayload) =>
      request<ServiceTemplate>('/service-templates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<CreateTemplatePayload>) =>
      request<ServiceTemplate>(`/service-templates/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/service-templates/${id}`, { method: 'DELETE' }),
  },

  periods: {
    list: () => request<Period[]>('/periods'),
    get: (id: string) => request<Period>(`/periods/${id}`),
    create: (data: { periodDate: string; notes?: string }) =>
      request<Period>('/periods', { method: 'POST', body: JSON.stringify(data) }),
    cloneTemplates: (id: string) =>
      request<Period>(`/periods/${id}/clone-templates`, { method: 'POST' }),
    update: (id: string, data: Partial<Period>) =>
      request<Period>(`/periods/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: string) => request<void>(`/periods/${id}`, { method: 'DELETE' }),
  },

  entries: {
    create: (periodId: string, data: CreateEntryPayload) =>
      request<PaymentEntry>(`/periods/${periodId}/entries`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: number, data: Partial<CreateEntryPayload>) =>
      request<PaymentEntry>(`/entries/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/entries/${id}`, { method: 'DELETE' }),
  },

  crypto: {
    list: () => request<CryptoOperation[]>('/crypto/operations'),
    holdings: () => request<AssetQuantity[]>('/crypto/holdings'),
    prices: () => request<CryptoPrices>('/crypto/prices'),
    monthly: (year: number) => request<CryptoMonthlyTotal[]>(`/crypto/monthly?year=${year}`),
    create: (data: CreateCryptoOperationPayload) =>
      request<CryptoOperation>('/crypto/operations', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: UpdateCryptoOperationPayload) =>
      request<CryptoOperation>(`/crypto/operations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/crypto/operations/${id}`, { method: 'DELETE' }),
  },

  reports: {
    yearly: (year: number) => request<YearlySummaryItem[]>(`/reports/yearly?year=${year}`),
    serviceHistory: (name: string) =>
      request<ServiceHistoryItem[]>(`/reports/service/${encodeURIComponent(name)}`),
    categories: (year: number) =>
      request<CategoryTotal[]>(`/reports/categories?year=${year}`),
  },
};

export interface Category {
  id: number;
  name: string;
  label: string;
}

export interface ServiceTemplate {
  id: number;
  name: string;
  category: Category | null;
  isRecurring: boolean;
  isActive: boolean;
  sortOrder: number;
  dueDay: number | null;
  defaultAmount: number | null;
  currency: 'ARS' | 'USD' | null;
}

export interface CreateTemplatePayload {
  name?: string;
  categoryId?: number | null;
  isRecurring?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  dueDay?: number | null;
  defaultAmount?: number | null;
  currency?: 'ARS' | 'USD' | null;
}

export interface Period {
  id: number;
  periodDate: string;
  notes: string;
  entries: PaymentEntry[];
  createdAt: string;
}

export interface PaymentEntry {
  id: number;
  serviceTemplate: ServiceTemplate;
  category: Category | null;
  amountArs: number | null;
  amountUsd: number | null;
  paymentMethod: string;
  dueDate: string | null;
  status: string;
  notes: string;
  sortOrder: number;
}

export interface CreateEntryPayload {
  serviceTemplateId: number;
  categoryId?: number | null;
  amountArs?: number | null;
  amountUsd?: number | null;
  paymentMethod?: string;
  dueDate?: string | null;
  status?: string;
  notes?: string;
  sortOrder?: number;
}

export interface YearlySummaryItem {
  periodId: number;
  periodDate: string;
  totalArs: number;
  totalUsd: number;
  pendingCount: number;
  paidCount: number;
  entryCount: number;
}

export interface ServiceHistoryItem {
  periodId: number;
  periodDate: string;
  amountArs: number | null;
  amountUsd: number | null;
  status: string;
  paymentMethod: string;
  notes: string;
}

export interface CategoryTotal {
  category: string;
  total: number;
}

export type CryptoOperationType = 'P2P_BUY' | 'SPOT_SWAP' | 'OPENING_BALANCE';
export type CostCurrency = 'ARS' | 'USDT';

/** Amounts are decimal strings: never convert them to numbers. */
export interface CreateCryptoOperationPayload {
  type: CryptoOperationType;
  givenAsset?: string;
  givenAmount?: string;
  receivedAsset?: string;
  receivedAmount?: string;
  feeAsset?: string;
  feeAmount?: string;
  costAmount?: string;
  costCurrency?: CostCurrency;
  externalId?: string;
  notes?: string;
  executedAt: string;
}

type ClearableCryptoField =
  | 'givenAsset'
  | 'givenAmount'
  | 'feeAsset'
  | 'feeAmount'
  | 'costAmount'
  | 'costCurrency'
  | 'externalId'
  | 'notes';

/** PATCH semantics: an omitted field is unchanged, null clears it. */
export type UpdateCryptoOperationPayload = Partial<
  Omit<CreateCryptoOperationPayload, ClearableCryptoField>
> & {
  [K in ClearableCryptoField]?: CreateCryptoOperationPayload[K] | null;
};

export interface CryptoOperation {
  id: number;
  type: CryptoOperationType;
  givenAsset: string | null;
  givenAmount: string | null;
  receivedAsset: string;
  receivedAmount: string;
  feeAsset: string | null;
  feeAmount: string | null;
  costAmount: string | null;
  costCurrency: CostCurrency | null;
  externalId: string | null;
  notes: string | null;
  executedAt: string;
  source: 'MANUAL' | 'BINANCE';
}

export interface AssetQuantity {
  asset: string;
  quantity: string;
}

export interface CryptoPrices {
  /** USDT per unit, by asset, as decimal strings. */
  prices: Record<string, string>;
  fetchedAt: string;
  stale: boolean;
}

export interface CryptoMonthlyTotal {
  /** YYYY-MM, an Argentine calendar month. */
  month: string;
  /** One entry per fiat currency (ARS, USD). */
  spent: AssetQuantity[];
  bought: AssetQuantity[];
  swapsIn: AssetQuantity[];
  swapsOut: AssetQuantity[];
}
