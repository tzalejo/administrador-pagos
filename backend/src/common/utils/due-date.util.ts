export type TemplateCurrency = 'ARS' | 'USD';

/**
 * Builds a due date string ('YYYY-MM-DD') from a period date and an optional
 * due day, clamping the day to the last day of the period's month.
 *
 * periodDate: 'YYYY-MM-DD' (day is ignored, only year/month matter).
 * dueDay: 1-31, null/undefined leaves periodDate unchanged.
 */
export function buildDueDate(periodDate: string, dueDay?: number | null): string {
  if (dueDay == null) return periodDate;

  const [year, month] = periodDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Math.max(Math.trunc(dueDay), 1), lastDay);

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Derives amountArs/amountUsd from a template's defaultAmount/currency.
 * If either is missing, both amounts are null (no default to apply).
 */
export function templateAmounts(t: {
  defaultAmount?: number | null;
  currency?: TemplateCurrency | null;
}): { amountArs: number | null; amountUsd: number | null } {
  if (t.defaultAmount == null || t.currency == null) {
    return { amountArs: null, amountUsd: null };
  }

  if (t.currency === 'USD') {
    return { amountArs: null, amountUsd: t.defaultAmount };
  }

  return { amountArs: t.defaultAmount, amountUsd: null };
}
