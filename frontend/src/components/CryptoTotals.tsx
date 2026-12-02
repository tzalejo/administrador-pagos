import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CryptoMonthlyTotal } from '@/lib/api';
import { formatDecimal } from '@/lib/crypto-format';
import { argentinaYear, formatMonth, formatQuantities } from '@/lib/crypto-totals';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function Status({ error, children }: { error?: boolean; children: string }) {
  return (
    <p
      role={error ? 'alert' : undefined}
      className={`text-sm px-5 py-4 ${error ? 'text-destructive' : 'text-muted-foreground'}`}
    >
      {children}
    </p>
  );
}

export function CryptoHoldings() {
  // The ['crypto'] prefix makes every create, edit and delete refresh the totals.
  const { data, isLoading, isError } = useQuery({
    queryKey: ['crypto', 'holdings'],
    queryFn: api.crypto.holdings,
  });

  return (
    <Card>
      <CardHeader className="border-b border-border pb-3 pt-4 px-5">
        <CardTitle className="text-sm">Tenencias</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isError && <Status error>No se pudieron cargar las tenencias.</Status>}
        {isLoading ? (
          <Status>Cargando...</Status>
        ) : data?.length === 0 ? (
          <Status>Todavía no hay tenencias.</Status>
        ) : (
          <ul className="divide-y divide-border">
            {data?.map(({ asset, quantity }) => (
              <li key={asset} className="flex flex-wrap justify-between gap-2 px-5 py-2 text-sm">
                <span className="text-muted-foreground">{asset}</span>
                <span className="font-medium text-foreground break-all">{formatDecimal(quantity)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function MonthRow({ total }: { total: CryptoMonthlyTotal }) {
  return (
    <li className="px-5 py-2.5">
      <p className="text-sm font-medium text-foreground">{formatMonth(total.month)}</p>
      <p className="text-xs text-foreground break-all">
        Invertido: {formatDecimal(total.arsSpent)} ARS · Comprado:{' '}
        {formatQuantities(total.bought) || '0 USDT'}
      </p>
      {(total.swapsIn.length > 0 || total.swapsOut.length > 0) && (
        <p className="text-xs text-muted-foreground break-all">
          Intercambios: recibido {formatQuantities(total.swapsIn)} · entregado{' '}
          {formatQuantities(total.swapsOut)}
        </p>
      )}
    </li>
  );
}

export function CryptoMonthlyTotals() {
  const [year, setYear] = useState(() => argentinaYear(new Date()));
  const { data, isLoading, isError } = useQuery({
    queryKey: ['crypto', 'monthly', year],
    queryFn: () => api.crypto.monthly(year),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-3 pt-4 px-5">
        <CardTitle className="text-sm">Compras por mes</CardTitle>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" aria-label="Año anterior" onClick={() => setYear(year - 1)}>
            ‹
          </Button>
          <span className="text-sm text-foreground">{year}</span>
          <Button size="sm" variant="outline" aria-label="Año siguiente" onClick={() => setYear(year + 1)}>
            ›
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isError && <Status error>No se pudieron cargar los totales mensuales.</Status>}
        {isLoading ? (
          <Status>Cargando...</Status>
        ) : data?.length === 0 ? (
          <Status>No hay compras ni intercambios en este año.</Status>
        ) : (
          <ul className="divide-y divide-border">
            {data?.map((total) => <MonthRow key={total.month} total={total} />)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
