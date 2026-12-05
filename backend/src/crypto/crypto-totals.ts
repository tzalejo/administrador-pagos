import { FIAT_ASSETS, trimDecimal } from './domain/operation-rules';

const FIAT_SQL_LIST = FIAT_ASSETS.map((asset) => `'${asset}'`).join(', ');

/**
 * Totals are summed by Postgres on numeric columns, so no amount ever becomes a JS number.
 * $1 is always the owner id.
 */
export const HOLDINGS_SQL = `
  SELECT leg.asset, SUM(leg.amount)::text AS quantity
  FROM crypto_operations op
  CROSS JOIN LATERAL (VALUES
    (op."receivedAsset", op."receivedAmount"),
    (op."givenAsset", -op."givenAmount"),
    (op."feeAsset", -op."feeAmount")
  ) AS leg(asset, amount)
  WHERE op."userId" = $1 AND leg.asset IS NOT NULL AND leg.asset NOT IN (${FIAT_SQL_LIST})
  GROUP BY leg.asset
  ORDER BY leg.asset
`;

/**
 * $2 is the year. Months are calendar months in Argentina. Only P2P buys count as money
 * invested; swaps are reported apart and opening balances are left out. Fees are not applied.
 */
export const MONTHLY_TOTALS_SQL = `
  SELECT to_char(local.at, 'YYYY-MM') AS month, leg.kind, leg.asset, SUM(leg.amount)::text AS quantity
  FROM crypto_operations op
  CROSS JOIN LATERAL (SELECT op."executedAt" AT TIME ZONE 'America/Argentina/Buenos_Aires' AS at) AS local
  CROSS JOIN LATERAL (VALUES
    (CASE op.type WHEN 'P2P_BUY' THEN 'spent' ELSE 'swapOut' END, op."givenAsset", op."givenAmount"),
    (CASE op.type WHEN 'P2P_BUY' THEN 'bought' ELSE 'swapIn' END, op."receivedAsset", op."receivedAmount")
  ) AS leg(kind, asset, amount)
  WHERE op."userId" = $1 AND op.type IN ('P2P_BUY', 'SPOT_SWAP') AND EXTRACT(YEAR FROM local.at) = $2
  GROUP BY month, leg.kind, leg.asset
  ORDER BY month DESC, leg.kind, leg.asset
`;

export interface AssetQuantity {
  asset: string;
  quantity: string;
}

export interface MonthlyTotal {
  month: string;
  /** One entry per fiat currency; currencies are never added together. */
  spent: AssetQuantity[];
  bought: AssetQuantity[];
  swapsIn: AssetQuantity[];
  swapsOut: AssetQuantity[];
}

export interface MonthlyTotalRow extends AssetQuantity {
  month: string;
  kind: 'spent' | 'bought' | 'swapIn' | 'swapOut';
}

const LIST_OF = { spent: 'spent', bought: 'bought', swapIn: 'swapsIn', swapOut: 'swapsOut' } as const;

export const toAssetQuantity = ({ asset, quantity }: AssetQuantity): AssetQuantity => ({
  asset,
  quantity: trimDecimal(quantity),
});

/** Keeps the month order of the rows. */
export function toMonthlyTotals(rows: MonthlyTotalRow[]): MonthlyTotal[] {
  const months = new Map<string, MonthlyTotal>();
  for (const row of rows) {
    let total = months.get(row.month);
    if (!total) {
      total = { month: row.month, spent: [], bought: [], swapsIn: [], swapsOut: [] };
      months.set(row.month, total);
    }
    total[LIST_OF[row.kind]].push(toAssetQuantity(row));
  }
  return [...months.values()];
}
