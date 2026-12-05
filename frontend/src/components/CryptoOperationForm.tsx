import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import type {
  CreateCryptoOperationPayload,
  CryptoOperation,
  CryptoOperationType,
  UpdateCryptoOperationPayload,
} from '@/lib/api';
import {
  buildOperationPayload,
  buildUpdatePayload,
  CRYPTO_ASSETS,
  emptyOperationForm,
  FIAT_ASSETS,
  formFromOperation,
  isFiat,
  OPERATION_TYPE_LABELS,
  translateApiMessage,
} from '@/lib/crypto-form';
import type { OperationForm } from '@/lib/crypto-form';
import { toDateTimeLocal } from '@/lib/crypto-format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShortcutBtn } from '@/components/ui/shortcut-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const SELECT_CLS =
  'flex h-9 w-full rounded-md border border-input bg-input px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]';

interface Props {
  /** Operation being edited; omitted to create a new one. Remount (key) to switch. */
  operation?: CryptoOperation;
  onClose: () => void;
}

type Submission =
  | { id: number; data: UpdateCryptoOperationPayload }
  | { id?: undefined; data: CreateCryptoOperationPayload };

export function CryptoOperationForm({ operation, onClose }: Props) {
  const [form, setForm] = useState<OperationForm>(() =>
    operation
      ? formFromOperation(operation)
      : { ...emptyOperationForm, executedAt: toDateTimeLocal(new Date()) },
  );
  const [errors, setErrors] = useState<string[]>([]);
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (submission: Submission) =>
      submission.id === undefined
        ? api.crypto.create(submission.data)
        : api.crypto.update(submission.id, submission.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['crypto'] });
      onClose();
    },
    onError: (error) =>
      setErrors([
        error instanceof ApiError
          ? translateApiMessage(error.status, error.messages)
          : 'No se pudo conectar con el servidor.',
      ]),
  });

  function save() {
    if (mutation.isPending) return;
    if (operation) {
      const { payload, errors } = buildUpdatePayload(form, operation);
      setErrors(errors);
      if (payload) mutation.mutate({ id: operation.id, data: payload });
    } else {
      const { payload, errors } = buildOperationPayload(form);
      setErrors(errors);
      if (payload) mutation.mutate({ data: payload });
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    save();
  }

  const set = (key: keyof OperationForm, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  function field(
    key: keyof OperationForm,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) {
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`crypto-${key}`} className="text-xs">{label}</Label>
        <Input
          id={`crypto-${key}`}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
          {...props}
        />
      </div>
    );
  }

  function assetSelect(key: 'givenAsset' | 'receivedAsset' | 'feeAsset', label: string) {
    // A stored asset outside the list must stay selectable, or saving would drop it.
    const stored = operation?.[key];
    const options: string[] = [...CRYPTO_ASSETS];
    if (stored && !options.includes(stored)) options.push(stored);
    // The fiat leg of a P2P buy is not a choice for other operation types.
    const choices = key === 'feeAsset' ? options : options.filter((asset) => !isFiat(asset));

    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`crypto-${key}`} className="text-xs">{label}</Label>
        <select
          id={`crypto-${key}`}
          className={SELECT_CLS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        >
          <option value="">-</option>
          {choices.map((asset) => (
            <option key={asset} value={asset}>{asset}</option>
          ))}
        </select>
      </div>
    );
  }

  const isP2p = form.type === 'P2P_BUY';
  const isOpening = form.type === 'OPENING_BALANCE';
  const p2pCurrency = form.givenAsset || FIAT_ASSETS[0];
  const amountProps = { inputMode: 'decimal', placeholder: '0,00' } as const;

  return (
    <Card className="glow-border">
      <CardHeader className="pb-3 pt-4 px-5">
        <CardTitle className="text-sm">{operation ? 'Editar operación' : 'Nueva operación'}</CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-4">
        <form className="flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crypto-type" className="text-xs">Tipo *</Label>
              <select
                id="crypto-type"
                autoFocus
                className={SELECT_CLS}
                value={form.type}
                onChange={(e) => {
                  // Amounts and assets do not carry over between types.
                  setForm({
                    ...emptyOperationForm,
                    type: e.target.value as CryptoOperationType,
                    executedAt: form.executedAt,
                    notes: form.notes,
                  });
                  setErrors([]);
                }}
              >
                {Object.entries(OPERATION_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            {field('executedAt', 'Fecha y hora *', { type: 'datetime-local' })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!isOpening && (
              <>
                {field('givenAmount', isP2p ? `${p2pCurrency} entregados *` : 'Monto entregado *', amountProps)}
                {isP2p ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="crypto-givenAsset" className="text-xs">Activo entregado *</Label>
                    <select
                      id="crypto-givenAsset"
                      className={SELECT_CLS}
                      value={p2pCurrency}
                      onChange={(e) => set('givenAsset', e.target.value)}
                    >
                      {FIAT_ASSETS.map((currency) => (
                        <option key={currency} value={currency}>{currency}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  assetSelect('givenAsset', 'Activo entregado *')
                )}
              </>
            )}
            {field('receivedAmount', isP2p ? 'USDT recibidos *' : isOpening ? 'Cantidad *' : 'Monto recibido *', amountProps)}
            {isP2p
              ? field('receivedAsset', 'Activo recibido', { value: 'USDT', disabled: true })
              : assetSelect('receivedAsset', isOpening ? 'Activo *' : 'Activo recibido *')}
            {isOpening ? (
              <>
                {field('costAmount', 'Costo (opcional)', amountProps)}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="crypto-costCurrency" className="text-xs">Moneda del costo</Label>
                  <select
                    id="crypto-costCurrency"
                    className={SELECT_CLS}
                    value={form.costCurrency}
                    onChange={(e) => set('costCurrency', e.target.value)}
                  >
                    <option value="">-</option>
                    <option value="ARS">ARS</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                {field('feeAmount', 'Comisión (opcional)', amountProps)}
                {assetSelect('feeAsset', 'Activo de la comisión')}
              </>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Decimales con coma o punto, sin separador de miles.
          </p>

          {!isOpening && field('externalId', 'Número de orden (opcional)', { maxLength: 64 })}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="crypto-notes" className="text-xs">Notas</Label>
            <Textarea
              id="crypto-notes"
              rows={2}
              className="resize-none"
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </div>

          {errors.length > 0 && (
            <ul role="alert" className="text-destructive text-sm border border-destructive/30 bg-destructive/10 rounded-md px-3 py-2">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}

          <div className="flex gap-2">
            <ShortcutBtn type="button" shortcut="g" size="sm" onClick={save} disabled={mutation.isPending}>
              {mutation.isPending ? 'Guardando...' : 'Guardar'}
            </ShortcutBtn>
            {/* Lets Enter submit the form from any input. */}
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
            <ShortcutBtn type="button" shortcut="c" size="sm" variant="ghost" onClick={onClose}>
              Cancelar
            </ShortcutBtn>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
