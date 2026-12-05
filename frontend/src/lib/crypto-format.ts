// Crypto amounts are strings end to end: never convert them to numbers.
const DECIMAL = /^\d{1,18}([.,]\d{1,18})?$/;

/** Accepts a comma or a dot as decimal separator, no thousands. Returns null unless positive. */
export function parseDecimal(raw: string): string | null {
  const value = raw.trim();
  if (!DECIMAL.test(value) || !/[1-9]/.test(value)) return null;
  return value.replace(',', '.');
}

/**
 * "150.000" is how fiat thousands are usually written, but it parses as 150.
 * Only meant for ARS and USD amounts: crypto amounts legitimately use three decimals.
 */
export function looksLikeThousands(raw: string): boolean {
  return /^0*[1-9]\d*\.\d{3}$/.test(raw.trim());
}

export function formatDecimal(value: string): string {
  return value.replace('.', ',');
}

/** The local time of `date` in the format of a datetime-local input (YYYY-MM-DDTHH:mm). */
export function toDateTimeLocal(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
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
