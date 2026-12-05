import { useCallback, useEffect, useMemo, useState } from 'react'
import { IconClose } from '@/components/layout/icons'
import { ConfigBanner } from '@/components/money/ConfigBanner'
import { AmountInput } from '@/components/ui/AmountInput'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Sheet } from '@/components/ui/Sheet'
import { MoneyListSkeleton } from '@/components/ui/Skeleton'
import { Textarea } from '@/components/ui/Textarea'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useMoneyData } from '@/hooks/useMoneyData'
import { formatMoney, numberToAmountInput, parseUserAmount } from '@/lib/currency'
import { accountOptionLabel } from '@/lib/labels'
import { MoneyApiError } from '@/lib/moneyApi'
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  seedExampleTemplates,
  updateTemplate,
} from '@/lib/templateApi'
import {
  distributeAmount,
  normalizeTemplateSplits,
  serializeAccountSplits,
  splitsSum,
  splitsSumIsValid,
  type TemplateAccountSplit,
} from '@/lib/templateSplits'
import type { TransactionTemplate, TransactionType } from '@/types/database'

type SplitDraft = { account_id: string; percentage: string }

type Draft = {
  id?: string
  name: string
  type: TransactionType
  amount: string
  category_id: string
  note: string
  sort_order: string
  splits: SplitDraft[]
}

const emptyDraft = (): Draft => ({
  name: '',
  type: 'income',
  amount: '',
  category_id: '',
  note: '',
  sort_order: '0',
  splits: [{ account_id: '', percentage: '100' }],
})

function splitsFromTemplate(tpl: TransactionTemplate): SplitDraft[] {
  const normalized = normalizeTemplateSplits(tpl)
  if (normalized.length === 0) {
    return [{ account_id: '', percentage: '100' }]
  }
  return normalized.map((s) => ({
    account_id: s.account_id,
    percentage: String(s.percentage).replace('.', ','),
  }))
}

function parseSplitDrafts(drafts: SplitDraft[]): TemplateAccountSplit[] {
  const out: TemplateAccountSplit[] = []
  for (const row of drafts) {
    if (!row.account_id) continue
    const pct = parseUserAmount(row.percentage)
    if (pct == null || pct <= 0) continue
    out.push({ account_id: row.account_id, percentage: pct })
  }
  return out
}

export function PlantillasPage() {
  const { profile } = useAuth()
  const currency = profile?.currency ?? 'EUR'
  const money = useMoneyData()
  const toast = useToast()
  const [templates, setTemplates] = useState<TransactionTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft())
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async () => {
    if (!money.userId || !money.configured) {
      setTemplates([])
      setLoading(false)
      return
    }
    setLoading(true)
    setListError(null)
    try {
      setTemplates(await listTemplates(money.userId))
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'No se pudieron cargar las plantillas.')
    } finally {
      setLoading(false)
    }
  }, [money.userId, money.configured])

  useEffect(() => {
    void refresh()
  }, [refresh])

  function openCreate() {
    const firstAccount = money.activeAccounts[0]?.id ?? ''
    setDraft({
      ...emptyDraft(),
      splits: [{ account_id: firstAccount, percentage: '100' }],
    })
    setFormError(null)
    setSheetOpen(true)
  }

  function openEdit(tpl: TransactionTemplate) {
    setDraft({
      id: tpl.id,
      name: tpl.name,
      type: tpl.type,
      amount: numberToAmountInput(tpl.amount),
      category_id: tpl.category_id ?? '',
      note: tpl.note ?? '',
      sort_order: String(tpl.sort_order),
      splits: splitsFromTemplate(tpl),
    })
    setFormError(null)
    setSheetOpen(true)
  }

  async function handleSave() {
    if (!money.userId) {
      setFormError('Inicia sesión para guardar plantillas.')
      return
    }
    const name = draft.name.trim()
    if (!name) {
      setFormError('El nombre es obligatorio.')
      return
    }
    const amount = parseUserAmount(draft.amount)
    if (amount == null || amount <= 0) {
      setFormError('Introduce un importe mayor que 0.')
      return
    }

    const splits = parseSplitDrafts(draft.splits)
    if (splits.length === 0) {
      setFormError('Añade al menos una cuenta con porcentaje mayor que 0.')
      return
    }
    if (!splitsSumIsValid(splits)) {
      setFormError(`Los porcentajes deben sumar 100% (ahora ${splitsSum(splits).toFixed(1)}%).`)
      return
    }
    const accountIds = new Set(splits.map((s) => s.account_id))
    if (accountIds.size !== splits.length) {
      setFormError('No repitas la misma cuenta en varios tramos.')
      return
    }

    setSaving(true)
    setFormError(null)
    const wasEdit = Boolean(draft.id)
    try {
      const serialized = serializeAccountSplits(splits)
      const payload = {
        name,
        type: draft.type,
        amount,
        account_id: splits[0]!.account_id,
        category_id: draft.category_id || null,
        note: draft.note.trim() || null,
        sort_order: Number.parseInt(draft.sort_order, 10) || 0,
        account_splits: serialized,
      }
      if (draft.id) {
        await updateTemplate(draft.id, payload)
      } else {
        await createTemplate({ ...payload, user_id: money.userId })
      }
      setSheetOpen(false)
      toast.success(wasEdit ? 'Plantilla actualizada' : 'Plantilla creada')
      await refresh()
    } catch (err) {
      setFormError(err instanceof MoneyApiError ? err.message : 'No se pudo guardar.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!draft.id) return
    if (!window.confirm('¿Eliminar esta plantilla?')) return
    setSaving(true)
    setFormError(null)
    try {
      await deleteTemplate(draft.id)
      setSheetOpen(false)
      toast.success('Plantilla eliminada')
      await refresh()
    } catch (err) {
      setFormError(err instanceof MoneyApiError ? err.message : 'No se pudo eliminar.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSeedExamples() {
    if (!money.userId) return
    setSaving(true)
    setListError(null)
    try {
      await seedExampleTemplates(money.userId)
      toast.success('Ejemplos añadidos')
      await refresh()
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'No se pudieron crear los ejemplos.')
    } finally {
      setSaving(false)
    }
  }

  const categoryOptions = money.categories
    .filter((c) => c.is_active && c.kind === draft.type)
    .map((c) => ({ value: c.id, label: c.name }))

  const accountSelectOptions = money.accounts
    .filter((a) => a.is_active || draft.splits.some((s) => s.account_id === a.id))
    .map((a) => ({ value: a.id, label: accountOptionLabel(a) }))

  const parsedSplits = useMemo(() => parseSplitDrafts(draft.splits), [draft.splits])
  const pctSum = splitsSum(parsedSplits)
  const previewAmount = parseUserAmount(draft.amount)
  const distributionPreview = useMemo(() => {
    if (previewAmount == null || previewAmount <= 0 || parsedSplits.length === 0) return []
    return distributeAmount(previewAmount, parsedSplits)
  }, [previewAmount, parsedSplits])

  return (
    <main className="page">
      <header className="page-header page-header-row">
        <div>
          <h1>Plantillas</h1>
          <p className="page-header-lead">
            Atajos con importe fijo o reparto % entre cuentas.
          </p>
        </div>
        <Button size="sm" onClick={openCreate} disabled={!money.userId}>
          Nueva
        </Button>
      </header>

      <div className="stack-md">
        <ConfigBanner configured={money.configured} error={money.error ?? listError} />

        {loading ? (
          <MoneyListSkeleton rows={4} />
        ) : templates.length === 0 ? (
          <EmptyState
            title="Sin plantillas"
            description="Crea plantillas como «Nómina» (50% banco, 40% inversión, 10% ahorro) y aplícalas al añadir un movimiento."
            action={
              <div className="header-actions">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleSeedExamples()}
                  disabled={saving}
                >
                  Añadir ejemplos
                </Button>
                <Button size="sm" onClick={openCreate}>
                  Crear plantilla
                </Button>
              </div>
            }
          />
        ) : (
          <div className="money-list">
            {templates.map((tpl) => {
              const splits = normalizeTemplateSplits(tpl)
              const multi = splits.length > 1
              const account =
                splits[0]?.account_id != null
                  ? money.accountsById.get(splits[0].account_id)
                  : undefined
              const category = tpl.category_id
                ? money.categoriesById.get(tpl.category_id)
                : undefined
              const splitLabel = multi
                ? splits
                    .map((s) => {
                      const name = money.accountsById.get(s.account_id)?.name ?? '?'
                      return `${s.percentage}% ${name}`
                    })
                    .join(' · ')
                : account
                  ? account.name
                  : null
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className="money-row"
                  onClick={() => openEdit(tpl)}
                >
                  <span
                    className="money-dot"
                    style={{
                      background: category?.color ?? account?.color ?? 'var(--accent)',
                    }}
                  />
                  <span className="money-row-main">
                    <strong>
                      {tpl.name}
                      {multi ? (
                        <span className="money-row-badge" title="Distribución porcentual">
                          %
                        </span>
                      ) : null}
                    </strong>
                    <span className="muted money-row-meta">
                      {tpl.type === 'income' ? 'Ingreso' : 'Gasto'}
                      {splitLabel ? ` · ${splitLabel}` : ''}
                      {category ? ` · ${category.name}` : ''}
                    </span>
                  </span>
                  <span
                    className={`amount${tpl.type === 'expense' ? ' amount-expense' : ' amount-income'}`}
                  >
                    {formatMoney(tpl.amount, currency)}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <Sheet
        open={sheetOpen}
        title={draft.id ? 'Editar plantilla' : 'Nueva plantilla'}
        initialFocus="panel"
        onClose={() => setSheetOpen(false)}
        footer={
          draft.id ? (
            <Button
              variant="destructive"
              block
              onClick={() => void handleDelete()}
              disabled={saving}
            >
              Eliminar plantilla
            </Button>
          ) : null
        }
      >
        <div className={`money-form money-form--${draft.type}`}>
          <Input
            label="Nombre"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            required
          />
          <div className="chip-row tx-type-chips" role="group" aria-label="Tipo">
            <button
              type="button"
              className={`chip chip-expense${draft.type === 'expense' ? ' chip-active' : ''}`}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  type: 'expense',
                  category_id: '',
                }))
              }
            >
              Gasto
            </button>
            <button
              type="button"
              className={`chip chip-income${draft.type === 'income' ? ' chip-active' : ''}`}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  type: 'income',
                  category_id: '',
                }))
              }
            >
              Ingreso
            </button>
          </div>
          <AmountInput
            label="Importe de referencia"
            currency={currency}
            value={draft.amount}
            onChange={(amount) => setDraft((d) => ({ ...d, amount }))}
            placeholder="0,00"
            required
          />

          <div className="field">
            <div className="section-head" style={{ marginBottom: '0.4rem' }}>
              <span className="field-label" style={{ margin: 0 }}>
                Distribución por cuentas
              </span>
              <span
                className={`muted${Math.abs(pctSum - 100) > 0.05 && parsedSplits.length > 0 ? ' field-error' : ''}`}
                style={{ fontSize: '0.8rem' }}
              >
                Suma: {pctSum.toFixed(1)}%
              </span>
            </div>
            <div className="template-splits">
              {draft.splits.map((row, index) => {
                const accountId = `template-split-account-${index}`
                const pctId = `template-split-pct-${index}`
                return (
                  <div key={index} className="template-split-row">
                    <Select
                      id={accountId}
                      label={`Cuenta ${index + 1}`}
                      hideLabel
                      value={row.account_id}
                      onChange={(e) =>
                        setDraft((d) => {
                          const next = [...d.splits]
                          next[index] = { ...next[index]!, account_id: e.target.value }
                          return { ...d, splits: next }
                        })
                      }
                      options={[
                        { value: '', label: 'Elegir cuenta' },
                        ...accountSelectOptions,
                      ]}
                    />
                    <div className="field template-split-pct">
                      <label className="field-label sr-only" htmlFor={pctId}>
                        Porcentaje tramo {index + 1}
                      </label>
                      <div className="pct-input-wrap">
                        <input
                          id={pctId}
                          className="input pct-input"
                          inputMode="decimal"
                          autoComplete="off"
                          value={row.percentage}
                          onChange={(e) =>
                            setDraft((d) => {
                              const next = [...d.splits]
                              next[index] = { ...next[index]!, percentage: e.target.value }
                              return { ...d, splits: next }
                            })
                          }
                          placeholder="0"
                          aria-label={`Porcentaje tramo ${index + 1}`}
                        />
                        <span className="pct-input-suffix" aria-hidden="true">
                          %
                        </span>
                      </div>
                    </div>
                    {draft.splits.length > 1 ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="template-split-remove"
                        aria-label="Quitar tramo"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            splits: d.splits.filter((_, i) => i !== index),
                          }))
                        }
                      >
                        <IconClose className="icon-sm" />
                      </Button>
                    ) : (
                      <span className="template-split-spacer" aria-hidden />
                    )}
                  </div>
                )
              })}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    splits: [...d.splits, { account_id: '', percentage: '' }],
                  }))
                }
              >
                Añadir cuenta
              </Button>
            </div>
          </div>

          {distributionPreview.length > 0 ? (
            <div className="split-preview" aria-live="polite">
              <p className="split-preview-title">Vista previa del reparto</p>
              <ul className="split-preview-list">
                {distributionPreview.map((leg) => {
                  const account = money.accountsById.get(leg.account_id)
                  return (
                    <li key={`${leg.account_id}-${leg.percentage}`}>
                      <span>
                        {account?.name ?? 'Cuenta'}{' '}
                        <span className="muted">({leg.percentage}%)</span>
                      </span>
                      <span className="mono">{formatMoney(leg.amount, currency)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}

          <Select
            label="Categoría (opcional)"
            value={draft.category_id}
            onChange={(e) => setDraft((d) => ({ ...d, category_id: e.target.value }))}
            options={[
              { value: '', label: 'Sin categoría' },
              ...categoryOptions,
            ]}
          />
          <Textarea
            label="Nota (opcional)"
            value={draft.note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
          />
          <Input
            label="Orden"
            inputMode="numeric"
            value={draft.sort_order}
            onChange={(e) => setDraft((d) => ({ ...d, sort_order: e.target.value }))}
          />
          <ErrorBanner message={formError} />
          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={() => setSheetOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant={draft.type === 'income' ? 'income' : 'expense'}
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </div>
      </Sheet>
    </main>
  )
}
