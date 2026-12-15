import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ReceiptField } from '@/components/money/ReceiptField'
import { TemplateChips } from '@/components/money/TemplateChips'
import { AmountInput } from '@/components/ui/AmountInput'
import { Button } from '@/components/ui/Button'
import { DateField } from '@/components/ui/DateField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { formatMoney, numberToAmountInput, parseUserAmount } from '@/lib/currency'
import { dateInputToIso, toDateInputValue } from '@/lib/dates'
import { accountOptionLabel } from '@/lib/labels'
import {
  distributeAmount,
  isMultiAccountTemplate,
  normalizeTemplateSplits,
} from '@/lib/templateSplits'
import { resolveDefaultAccountId, setLastAccountId } from '@/lib/txDefaults'
import type {
  Account,
  Category,
  Tag,
  Transaction,
  TransactionTemplate,
  TransactionType,
} from '@/types/database'

export interface TransactionFormValues {
  type: TransactionType
  amount: string
  concept: string
  note: string
  account_id: string
  category_id: string
  occurred_at: string
  tag_ids: string[]
}

export type TransactionSubmitValues = {
  type: TransactionType
  amount: number
  concept: string
  note: string | null
  account_id: string
  category_id: string | null
  occurred_at: string
  tag_ids: string[]
  receipt_file: File | null
  clear_receipt: boolean
  /**
   * Si hay plantilla multi-cuenta, una pata por cuenta.
   * El padre crea un movimiento por cada elemento (o uno solo si length === 1).
   */
  distribution?: { account_id: string; amount: number }[]
}

interface TransactionFormProps {
  accounts: Account[]
  categories: Category[]
  tags?: Tag[]
  templates?: TransactionTemplate[]
  /** Plantilla ya elegida fuera del form (p. ej. chips de la lista). */
  initialTemplate?: TransactionTemplate | null
  initial?: Partial<Transaction> & { type?: TransactionType; tag_ids?: string[] }
  submitLabel: string
  cancelLabel?: string
  onSubmit: (values: TransactionSubmitValues) => Promise<void>
  onCancel: () => void
  enableReceipt?: boolean
  lockType?: boolean
  formId?: string
  showActions?: boolean
  onBusyChange?: (busy: boolean) => void
  onTypeChange?: (type: TransactionType) => void
  /** Switch Añadir sheet to transfer mode (create only). */
  onRequestTransfer?: () => void
  /** When false, parent owns Gasto/Ingreso/Transferir chips (stable sheet chrome). */
  showTypeChips?: boolean
  currency?: string
}

function buildInitial(
  accounts: Account[],
  categories: Category[],
  initial?: TransactionFormProps['initial'],
): TransactionFormValues {
  const type = initial?.type ?? 'expense'
  const cats = categories.filter((c) => c.is_active && c.kind === type)
  const isEdit = Boolean(initial && 'id' in initial && initial.id)
  return {
    type,
    amount: initial?.amount != null ? numberToAmountInput(initial.amount) : '',
    concept: initial?.concept ?? '',
    note: initial?.note ?? '',
    account_id: isEdit
      ? (initial?.account_id ?? '')
      : resolveDefaultAccountId(accounts, initial?.account_id),
    category_id: initial?.category_id ?? cats[0]?.id ?? '',
    occurred_at: toDateInputValue(initial?.occurred_at ?? new Date()),
    tag_ids: initial?.tag_ids ?? [],
  }
}

export function TransactionForm({
  accounts,
  categories,
  tags = [],
  templates = [],
  initialTemplate = null,
  initial,
  submitLabel,
  cancelLabel = 'Cancelar',
  onSubmit,
  onCancel,
  enableReceipt = true,
  lockType = false,
  formId,
  showActions = true,
  onBusyChange,
  onTypeChange,
  onRequestTransfer,
  showTypeChips = true,
  currency = 'EUR',
}: TransactionFormProps) {
  const [values, setValues] = useState(() => buildInitial(accounts, categories, initial))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [clearReceipt, setClearReceipt] = useState(false)
  const [activeTemplate, setActiveTemplate] = useState<TransactionTemplate | null>(
    () => initialTemplate,
  )
  const amountRef = useRef<HTMLInputElement>(null)
  const isEdit = Boolean(initial && 'id' in initial && initial.id)
  const hasExtras =
    Boolean(values.note.trim()) ||
    Boolean(initial?.receipt_path) ||
    Boolean(receiptFile) ||
    clearReceipt

  useEffect(() => {
    onBusyChange?.(saving)
  }, [saving, onBusyChange])

  useEffect(() => {
    onTypeChange?.(values.type)
  }, [values.type, onTypeChange])

  useEffect(() => {
    if (isEdit) return
    setValues((v) => {
      const active = accounts.filter((a) => a.is_active)
      if (v.account_id && active.some((a) => a.id === v.account_id)) return v
      const next = resolveDefaultAccountId(accounts, initial?.account_id)
      if (next === v.account_id) return v
      return { ...v, account_id: next }
    })
  }, [accounts, isEdit, initial?.account_id])

  // Solo autofocus importe al crear (no al editar) → teclado iOS OK.
  useEffect(() => {
    if (isEdit) return
    const node = amountRef.current
    if (!node) return
    const id = window.setTimeout(() => {
      node.focus()
      node.select()
    }, 40)
    return () => window.clearTimeout(id)
  }, [isEdit])

  const categoryOptions = categories
    .filter((c) => c.is_active && c.kind === values.type)
    .map((c) => ({ value: c.id, label: c.name }))

  const accountOptions = accounts
    .filter((a) => a.is_active || a.id === values.account_id)
    .map((a) => ({ value: a.id, label: accountOptionLabel(a) }))

  const typeTemplates = useMemo(
    () => templates.filter((t) => t.type === values.type),
    [templates, values.type],
  )

  const activeAccounts = useMemo(
    () => new Set(accounts.filter((a) => a.is_active).map((a) => a.id)),
    [accounts],
  )

  const parsedAmount = parseUserAmount(values.amount)
  const multiAccountTemplate =
    !isEdit && activeTemplate != null && isMultiAccountTemplate(activeTemplate)

  /** Tramos de plantilla multi-cuenta (siempre, con o sin importe). */
  const templateSplitRows = useMemo(() => {
    if (!multiAccountTemplate || !activeTemplate) return []
    const splits = normalizeTemplateSplits(activeTemplate).filter(
      (s) => !activeAccounts.size || activeAccounts.has(s.account_id),
    )
    if (splits.length <= 1) return []
    const hasAmount = parsedAmount != null && parsedAmount > 0
    const legs = hasAmount
      ? distributeAmount(parsedAmount!, splits, activeAccounts)
      : splits.map((s) => ({ ...s, amount: 0 }))
    return legs
  }, [multiAccountTemplate, activeTemplate, parsedAmount, activeAccounts])

  function toggleTag(tagId: string) {
    setValues((v) => {
      const has = v.tag_ids.includes(tagId)
      return {
        ...v,
        tag_ids: has ? v.tag_ids.filter((id) => id !== tagId) : [...v.tag_ids, tagId],
      }
    })
  }

  function applyTemplate(tpl: TransactionTemplate) {
    const splits = normalizeTemplateSplits(tpl)
    const primaryAccount =
      splits[0]?.account_id ??
      tpl.account_id ??
      values.account_id
    setActiveTemplate(tpl)
    setValues((v) => {
      const nextType = tpl.type
      const nextCats = categories.filter((c) => c.is_active && c.kind === nextType)
      return {
        ...v,
        type: nextType,
        // El importe lo introduce el usuario; la plantilla solo reparte.
        concept: tpl.name,
        note: tpl.note ?? '',
        account_id: primaryAccount || v.account_id,
        category_id:
          tpl.category_id && nextCats.some((c) => c.id === tpl.category_id)
            ? tpl.category_id
            : (nextCats[0]?.id ?? ''),
      }
    })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    const amount = parseUserAmount(values.amount)
    if (amount == null || !(amount > 0)) {
      setError('Introduce un importe mayor que 0 (puedes usar coma o punto).')
      amountRef.current?.focus()
      return
    }
    if (!values.concept.trim()) {
      setError('El concepto es obligatorio.')
      return
    }
    if (accountOptions.length === 0) {
      setError('Crea una cuenta antes de registrar un movimiento.')
      return
    }
    if (!values.occurred_at) {
      setError('Selecciona una fecha.')
      return
    }

    const occurredAt = dateInputToIso(values.occurred_at)
    const base = {
      type: values.type,
      concept: values.concept.trim(),
      note: values.note.trim() || null,
      category_id: values.category_id || null,
      occurred_at: occurredAt,
      receipt_file: receiptFile,
      clear_receipt: clearReceipt,
    }

    let distribution: { account_id: string; amount: number }[] | undefined
    let accountId = values.account_id

    if (!isEdit && activeTemplate && isMultiAccountTemplate(activeTemplate)) {
      const legs = distributeAmount(
        amount,
        normalizeTemplateSplits(activeTemplate),
        activeAccounts,
      )
      if (legs.length === 0) {
        setError('La plantilla no tiene cuentas válidas para repartir el importe.')
        return
      }
      if (legs.some((l) => !activeAccounts.has(l.account_id))) {
        setError('Alguna cuenta de la plantilla ya no existe o está inactiva.')
        return
      }
      distribution = legs.map((l) => ({ account_id: l.account_id, amount: l.amount }))
      accountId = legs[0]!.account_id
    } else {
      accountId =
        values.account_id && accountOptions.some((o) => o.value === values.account_id)
          ? values.account_id
          : (accountOptions[0]?.value ?? '')
      if (!accountId) {
        setError('Selecciona una cuenta.')
        return
      }
    }

    setSaving(true)
    try {
      await onSubmit({
        ...base,
        amount,
        account_id: accountId,
        tag_ids: values.tag_ids,
        distribution,
      })
      setLastAccountId(accountId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el movimiento.')
      setSaving(false)
      return
    }
    setSaving(false)
  }

  const toneClass = values.type === 'income' ? 'money-form--income' : 'money-form--expense'
  return (
    <form
      id={formId}
      className={`money-form ${toneClass}`}
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
    >
      {!lockType && showTypeChips ? (
        <div className="chip-row tx-type-chips" role="group" aria-label="Tipo de movimiento">
          <button
            type="button"
            className={`chip chip-expense${values.type === 'expense' ? ' chip-active' : ''}`}
            onClick={() =>
              setValues((v) => {
                setActiveTemplate(null)
                const nextCats = categories.filter((c) => c.is_active && c.kind === 'expense')
                return {
                  ...v,
                  type: 'expense',
                  category_id: nextCats.some((c) => c.id === v.category_id)
                    ? v.category_id
                    : (nextCats[0]?.id ?? ''),
                }
              })
            }
          >
            Gasto
          </button>
          <button
            type="button"
            className={`chip chip-income${values.type === 'income' ? ' chip-active' : ''}`}
            onClick={() =>
              setValues((v) => {
                setActiveTemplate(null)
                const nextCats = categories.filter((c) => c.is_active && c.kind === 'income')
                return {
                  ...v,
                  type: 'income',
                  category_id: nextCats.some((c) => c.id === v.category_id)
                    ? v.category_id
                    : (nextCats[0]?.id ?? ''),
                }
              })
            }
          >
            Ingreso
          </button>
          {onRequestTransfer && !isEdit ? (
            <button
              type="button"
              className="chip chip-transfer"
              onClick={onRequestTransfer}
            >
              Transferir
            </button>
          ) : null}
        </div>
      ) : null}

      <AmountInput
        ref={amountRef}
        label="Importe"
        name="amount"
        currency={currency}
        placeholder="0,00"
        value={values.amount}
        onChange={(amount) => setValues((v) => ({ ...v, amount }))}
        enterKeyHint="next"
      />

      <Input
        label="Concepto"
        name="concept"
        value={values.concept}
        onChange={(e) => setValues((v) => ({ ...v, concept: e.target.value }))}
        autoComplete="off"
        enterKeyHint="next"
      />

      <div className={multiAccountTemplate ? 'field' : 'form-grid-2'}>
        {!multiAccountTemplate ? (
          <Select
            label="Cuenta"
            name="account_id"
            value={values.account_id}
            onChange={(e) => {
              setActiveTemplate(null)
              setValues((v) => ({ ...v, account_id: e.target.value }))
            }}
            options={accountOptions}
            placeholder={accountOptions.length ? undefined : 'Crea una cuenta primero'}
          />
        ) : null}
        <Select
          label="Categoría"
          name="category_id"
          value={values.category_id}
          onChange={(e) => setValues((v) => ({ ...v, category_id: e.target.value }))}
          options={[
            {
              value: '',
              label: categoryOptions.length ? 'Sin categoría' : 'Sin categorías activas',
            },
            ...categoryOptions,
          ]}
        />
      </div>

      {multiAccountTemplate ? (
        <p className="muted split-hint text-sm" style={{ margin: '-0.35rem 0 0' }}>
          Se repartirá según la plantilla (sin elegir una sola cuenta).
        </p>
      ) : null}

      <DateField
        label="Fecha"
        name="occurred_at"
        value={values.occurred_at}
        onChange={(occurred_at) => setValues((v) => ({ ...v, occurred_at }))}
      />

      {!isEdit && typeTemplates.length > 0 ? (
        <div className="field">
          <span className="field-label">Plantilla</span>
          <TemplateChips
            templates={typeTemplates}
            currency={currency}
            onSelect={applyTemplate}
            selectedId={activeTemplate?.id}
          />
        </div>
      ) : null}

      {templateSplitRows.length > 1 ? (
        <div className="split-preview" aria-live="polite">
          <p className="split-preview-title">Distribución</p>
          <ul className="split-preview-list">
            {templateSplitRows.map((leg) => {
              const account = accounts.find((a) => a.id === leg.account_id)
              const showEuro = parsedAmount != null && parsedAmount > 0 && leg.amount > 0
              return (
                <li key={leg.account_id}>
                  <span>
                    {account?.name ?? 'Cuenta'}{' '}
                    <span className="muted">({leg.percentage}%)</span>
                  </span>
                  {showEuro ? (
                    <span className="amount amount-sm">{formatMoney(leg.amount, currency)}</span>
                  ) : (
                    <span className="muted text-sm">{leg.percentage}%</span>
                  )}
                </li>
              )
            })}
          </ul>
          {!(parsedAmount != null && parsedAmount > 0) ? (
            <p className="muted text-sm" style={{ margin: '0.45rem 0 0' }}>
              Introduce el importe para ver los euros de cada tramo.
            </p>
          ) : null}
        </div>
      ) : null}

      {tags.length > 0 ? (
        <div className="field">
          <span className="field-label">Etiquetas</span>
          <div className="chip-row chip-row-scroll" role="group" aria-label="Etiquetas del movimiento">
            {tags.map((tag) => {
              const active = values.tag_ids.includes(tag.id)
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`chip${active ? ' chip-active' : ''}`}
                  style={
                    active
                      ? { borderColor: tag.color, background: `${tag.color}33` }
                      : { borderColor: tag.color }
                  }
                  onClick={() => toggleTag(tag.id)}
                >
                  {tag.name}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <details className="form-more" open={hasExtras || isEdit}>
        <summary>Más opciones</summary>
        <div className="form-more-body">
          <Textarea
            label="Nota (opcional)"
            name="note"
            value={values.note}
            onChange={(e) => setValues((v) => ({ ...v, note: e.target.value }))}
          />

          {enableReceipt ? (
            <ReceiptField
              receiptPath={initial?.receipt_path ?? null}
              file={receiptFile}
              clearExisting={clearReceipt}
              onFileChange={(f) => {
                setReceiptFile(f)
                if (f) setClearReceipt(false)
              }}
              onClearExisting={() => setClearReceipt(true)}
            />
          ) : null}
        </div>
      </details>

      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}

      {showActions ? (
        <div className="form-actions">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={values.type === 'income' ? 'income' : 'expense'}
            disabled={saving || accountOptions.length === 0}
          >
            {saving ? 'Guardando…' : submitLabel}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
