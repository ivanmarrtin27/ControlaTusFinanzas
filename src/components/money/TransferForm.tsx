import { useEffect, useState, type FormEvent } from 'react'
import { IconArrowRight } from '@/components/layout/icons'
import { AmountInput } from '@/components/ui/AmountInput'
import { Button } from '@/components/ui/Button'
import { DateField } from '@/components/ui/DateField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { numberToAmountInput, parseUserAmount } from '@/lib/currency'
import { dateInputToIso, toDateInputValue } from '@/lib/dates'
import { accountOptionLabel } from '@/lib/labels'
import type { Account, TransactionType, Transfer } from '@/types/database'

interface TransferFormProps {
  accounts: Account[]
  initial?: Partial<Transfer>
  submitLabel: string
  onSubmit: (values: {
    from_account_id: string
    to_account_id: string
    amount: number
    concept: string | null
    occurred_at: string
  }) => Promise<void>
  onCancel: () => void
  formId?: string
  showActions?: boolean
  onBusyChange?: (busy: boolean) => void
  /** Switch Añadir sheet back to ingreso/gasto (create only). */
  onRequestTransaction?: (type: Extract<TransactionType, 'expense' | 'income'>) => void
  /** When false, parent owns Gasto/Ingreso/Transferir chips (stable sheet chrome). */
  showTypeChips?: boolean
  currency?: string
}

export function TransferForm({
  accounts,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  formId,
  showActions = true,
  onBusyChange,
  onRequestTransaction,
  showTypeChips = true,
  currency = 'EUR',
}: TransferFormProps) {
  const isEdit = Boolean(initial && 'id' in initial && initial.id)
  const active = accounts.filter(
    (a) => a.is_active || a.id === initial?.from_account_id || a.id === initial?.to_account_id,
  )
  const [fromId, setFromId] = useState(initial?.from_account_id ?? active[0]?.id ?? '')
  const [toId, setToId] = useState(
    initial?.to_account_id ??
      active.find((a) => a.id !== (initial?.from_account_id ?? active[0]?.id))?.id ??
      '',
  )
  const [amount, setAmount] = useState(
    initial?.amount != null ? numberToAmountInput(initial.amount) : '',
  )
  const [concept, setConcept] = useState(initial?.concept ?? '')
  const [occurredAt, setOccurredAt] = useState(toDateInputValue(initial?.occurred_at ?? new Date()))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const options = active.map((a) => ({ value: a.id, label: accountOptionLabel(a) }))

  useEffect(() => {
    onBusyChange?.(saving)
  }, [saving, onBusyChange])

  // Same cold-load race as TransactionForm: options appear before draft ids sync.
  useEffect(() => {
    const list = accounts.filter(
      (a) => a.is_active || a.id === initial?.from_account_id || a.id === initial?.to_account_id,
    )
    if (list.length === 0) return
    const ids = new Set(list.map((a) => a.id))

    setFromId((prev) => {
      if (prev && ids.has(prev)) return prev
      if (initial?.from_account_id && ids.has(initial.from_account_id)) {
        return initial.from_account_id
      }
      return list[0]?.id ?? ''
    })
    setToId((prev) => {
      if (prev && ids.has(prev)) return prev
      if (initial?.to_account_id && ids.has(initial.to_account_id)) {
        return initial.to_account_id
      }
      const preferredFrom =
        (initial?.from_account_id && ids.has(initial.from_account_id)
          ? initial.from_account_id
          : null) ?? list[0]?.id
      return list.find((a) => a.id !== preferredFrom)?.id ?? ''
    })
  }, [accounts, initial?.from_account_id, initial?.to_account_id])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const n = parseUserAmount(amount)
    if (n == null || !(n > 0)) {
      setError('Introduce un importe mayor que 0 (puedes usar coma o punto).')
      return
    }
    if (options.length < 2) {
      setError('Necesitas al menos dos cuentas activas para transferir.')
      return
    }
    const resolvedFrom =
      fromId && options.some((o) => o.value === fromId) ? fromId : (options[0]?.value ?? '')
    const resolvedTo =
      toId && options.some((o) => o.value === toId)
        ? toId
        : (options.find((o) => o.value !== resolvedFrom)?.value ?? '')
    if (!resolvedFrom || !resolvedTo) {
      setError('Selecciona cuenta origen y destino.')
      return
    }
    if (resolvedFrom === resolvedTo) {
      setError('Elige dos cuentas distintas.')
      return
    }
    if (!occurredAt) {
      setError('Selecciona una fecha.')
      return
    }

    setSaving(true)
    try {
      await onSubmit({
        from_account_id: resolvedFrom,
        to_account_id: resolvedTo,
        amount: n,
        concept: concept.trim() || null,
        occurred_at: dateInputToIso(occurredAt),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la transferencia.')
      setSaving(false)
      return
    }
    setSaving(false)
  }

  return (
    <form
      id={formId}
      className="money-form transfer-form money-form--transfer"
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
    >
      {showTypeChips && onRequestTransaction && !isEdit ? (
        <div className="chip-row tx-type-chips" role="group" aria-label="Tipo de movimiento">
          <button
            type="button"
            className="chip chip-expense"
            onClick={() => onRequestTransaction('expense')}
          >
            Gasto
          </button>
          <button
            type="button"
            className="chip chip-income"
            onClick={() => onRequestTransaction('income')}
          >
            Ingreso
          </button>
          <button type="button" className="chip chip-transfer chip-active" aria-current="true">
            Transferir
          </button>
        </div>
      ) : null}

      <div className="transfer-route" role="group" aria-label="Cuentas de la transferencia">
        <Select
          label="Desde"
          name="from_account_id"
          value={fromId}
          onChange={(e) => setFromId(e.target.value)}
          options={options}
          placeholder={options.length ? undefined : 'Crea una cuenta primero'}
        />
        <div className="transfer-route-connector" aria-hidden="true">
          <span className="transfer-route-rail" />
          <span className="transfer-route-mark">
            <IconArrowRight className="transfer-route-arrow" />
          </span>
          <span className="transfer-route-rail" />
        </div>
        <Select
          label="Hacia"
          name="to_account_id"
          value={toId}
          onChange={(e) => setToId(e.target.value)}
          options={options}
          placeholder={options.length ? undefined : 'Crea otra cuenta'}
        />
      </div>

      <div className="transfer-details">
        <AmountInput
          label="Importe"
          name="amount"
          currency={currency}
          placeholder="0,00"
          value={amount}
          onChange={setAmount}
          enterKeyHint="next"
        />
        <DateField
          label="Fecha"
          name="occurred_at"
          value={occurredAt}
          onChange={setOccurredAt}
        />
        <Input
          label="Notas (opcional)"
          name="concept"
          value={concept}
          onChange={(e) => setConcept(e.target.value)}
          placeholder="Transferencia"
          autoComplete="off"
          enterKeyHint="done"
        />
      </div>

      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}

      {showActions ? (
        <div className="form-actions">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || options.length < 2}>
            {saving ? 'Guardando…' : submitLabel}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
