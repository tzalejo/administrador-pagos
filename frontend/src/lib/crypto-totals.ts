import type { AssetQuantity } from './api';
import { formatDecimal } from './crypto-format';

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** "2026-11" to "Noviembre 2026". */
export function formatMonth(key: string): string {
  const [year, month] = key.split('-');
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

export function formatQuantities(quantities: AssetQuantity[]): string {
  return quantities.map(({ asset, quantity }) => `${formatDecimal(quantity)} ${asset}`).join(', ');
}

/** Monthly totals are grouped by Argentine months, so the default year follows that zone too. */
export function argentinaYear(date: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric' }).format(date),
  );
}
