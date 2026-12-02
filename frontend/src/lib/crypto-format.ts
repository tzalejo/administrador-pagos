// Crypto amounts are strings end to end: never convert them to numbers.
const DECIMAL = /^\d{1,18}([.,]\d{1,18})?$/;

/** Accepts a comma or a dot as decimal separator, no thousands. Returns null unless positive. */
export function parseDecimal(raw: string): string | null {
  const value = raw.trim();
  if (!DECIMAL.test(value) || !/[1-9]/.test(value)) return null;
  return value.replace(',', '.');
}

export function formatDecimal(value: string): string {
  return value.replace('.', ',');
}

/**
 * Turns a datetime-local value (YYYY-MM-DDTHH:mm) into a date-time with an explicit offset.
 * `offsetMinutes` follows Date#getTimezoneOffset: positive west of UTC.
 */
export function toOffsetDateTime(
  local: string,
  offsetMinutes = new Date(local).getTimezoneOffset(),
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const abs = Math.abs(offsetMinutes);
  const sign = offsetMinutes > 0 ? '-' : '+';
  return `${local.slice(0, 16)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
