import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import type { CryptoOperation } from '@/lib/api';
import { OPERATION_TYPE_LABELS, translateApiMessage } from '@/lib/crypto-form';
import { formatDecimal } from '@/lib/crypto-format';
import { CryptoOperationForm } from '@/components/CryptoOperationForm';
import { CryptoHoldings, CryptoMonthlyTotals } from '@/components/CryptoTotals';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShortcutBtn } from '@/components/ui/shortcut-button';
import { Badge } from '@/components/ui/badge';

const amount = (value: string, asset: string | null) => `${formatDecimal(value)} ${asset}`;

const errorMessage = (error: Error) =>
  error instanceof ApiError
    ? translateApiMessage(error.status, error.messages)
    : 'No se pudo conectar con el servidor.';

interface RowProps {
  operation: CryptoOperation;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}

function OperationRow({ operation: op, onEdit, onDelete, deleting }: RowProps) {
  const details = [
    new Date(op.executedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
    op.feeAmount && `Comisión ${amount(op.feeAmount, op.feeAsset)}`,
    op.costAmount && `Costo ${amount(op.costAmount, op.costCurrency)}`,
    op.externalId && `Orden ${op.externalId}`,
    op.notes,
  ].filter(Boolean);

  return (
    <li className="px-5 py-2.5 hover:bg-secondary/20 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground break-all">
          {op.givenAmount && `${amount(op.givenAmount, op.givenAsset)} → `}
          {amount(op.receivedAmount, op.receivedAsset)}
        </p>
        <Badge variant="outline" className="text-[10px] text-muted-foreground">
          {OPERATION_TYPE_LABELS[op.type]}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground break-words">{details.join(' · ')}</p>
      {op.source === 'MANUAL' && (
        <div className="flex justify-end gap-1.5 mt-1.5">
          <Button size="sm" variant="outline" onClick={onEdit} disabled={deleting}>
            Editar
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/40"
            onClick={onDelete}
            disabled={deleting}
          >
            Eliminar
          </Button>
        </div>
      )}
    </li>
  );
}

export function CryptoPage() {
  // 'new' creates; an operation edits it; null hides the form.
  const [editing, setEditing] = useState<CryptoOperation | 'new' | null>(null);
  const qc = useQueryClient();
  const { data: operations, isLoading, error } = useQuery({
    queryKey: ['crypto', 'operations'],
    queryFn: api.crypto.list,
  });

  const deletion = useMutation({
    mutationFn: (id: number) => api.crypto.remove(id),
    onSuccess: (_, id) =>
      setEditing((current) => (current !== 'new' && current?.id === id ? null : current)),
    // Also refreshes after a failure: the operation may no longer exist.
    onSettled: () => qc.invalidateQueries({ queryKey: ['crypto'] }),
  });

  function confirmDelete(id: number) {
    if (confirm('¿Eliminar esta operación?')) deletion.mutate(id);
  }

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Cripto</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Compras, intercambios y saldos iniciales</p>
        </div>
        <ShortcutBtn size="sm" shortcut="a" onClick={() => setEditing('new')}>
          + Agregar
        </ShortcutBtn>
      </div>

      {editing && (
        <CryptoOperationForm
          key={editing === 'new' ? 'new' : editing.id}
          operation={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}

      <CryptoHoldings />
      <CryptoMonthlyTotals />

      <Card>
        <CardHeader className="border-b border-border pb-3 pt-4 px-5">
          <CardTitle className="text-sm">Operaciones</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {[error, deletion.error].map(
            (failure, index) =>
              failure && (
                <p key={index === 0 ? 'list' : 'delete'} role="alert" className="text-destructive text-sm px-5 py-3">
                  {errorMessage(failure)}
                </p>
              ),
          )}
          {isLoading ? (
            <p className="text-muted-foreground text-sm px-5 py-4">Cargando...</p>
          ) : operations?.length === 0 ? (
            <p className="text-muted-foreground text-sm px-5 py-4">Todavía no hay operaciones.</p>
          ) : (
            // The API returns operations newest first.
            <ul className="divide-y divide-border">
              {operations?.map((operation) => (
                <OperationRow
                  key={operation.id}
                  operation={operation}
                  onEdit={() => setEditing(operation)}
                  onDelete={() => confirmDelete(operation.id)}
                  deleting={deletion.isPending && deletion.variables === operation.id}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
