// Exact decimal arithmetic on strings: amounts and prices never become JS numbers.
import type { AssetQuantity } from './api';
import { formatDecimal } from './crypto-format';

/** The decimal number `units / 10^scale`. */
interface Decimal {
  units: bigint;
  scale: number;
}

function parse(value: string): Decimal {
  const [integer, fraction = ''] = value.split('.');
  return { units: BigInt(integer + fraction), scale: fraction.length };
}

const rescale = ({ units, scale }: Decimal, to: number) => units * 10n ** BigInt(to - scale);

const multiply = (a: Decimal, b: Decimal): Decimal => ({ units: a.units * b.units, scale: a.scale + b.scale });

function add(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return { units: rescale(a, scale) + rescale(b, scale), scale };
}

/** Writes `units / 10^scale` with exactly `scale` decimals. */
function write({ units, scale }: Decimal): string {
  const digits = String(units < 0n ? -units : units).padStart(scale + 1, '0');
  const point = digits.length - scale;
  const fraction = scale ? `.${digits.slice(point)}` : '';
  return `${units < 0n ? '-' : ''}${digits.slice(0, point)}${fraction}`;
}

const trim = (value: string) => (value.includes('.') ? value.replace(/\.?0+$/, '') : value);

export interface ValuedHolding extends AssetQuantity {
  price: string | null;
  value: string | null;
}

export interface Valuation {
  rows: ValuedHolding[];
  /** Exact sum of the priced rows; null when no row has a price. */
  total: string | null;
  /** True when at least one asset is left out of the total. */
  partial: boolean;
}

export function valueHoldings(holdings: AssetQuantity[], prices: Record<string, string>): Valuation {
  let sum: Decimal | null = null;
  const rows = holdings.map(({ asset, quantity }): ValuedHolding => {
    const price = Object.prototype.hasOwnProperty.call(prices, asset) ? prices[asset] : null;
    if (price === null) return { asset, quantity, price, value: null };

    const value = multiply(parse(quantity), parse(price));
    sum = sum ? add(sum, value) : value;
    return { asset, quantity, price, value: trim(write(value)) };
  });

  return {
    rows,
    total: sum && trim(write(sum)),
    partial: rows.some((row) => row.value === null),
  };
}

/** Display only: two decimals, halves rounded away from zero. */
export function formatUsdt(value: string): string {
  const { units, scale } = parse(value);
  const padded = rescale({ units: units < 0n ? -units : units, scale }, Math.max(scale, 2));
  const step = 10n ** BigInt(Math.max(scale, 2) - 2);
  const rounded = (padded + step / 2n) / step;
  return formatDecimal(write({ units: units < 0n ? -rounded : rounded, scale: 2 }));
}
