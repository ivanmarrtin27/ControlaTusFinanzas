import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DeltaBadge } from '@/components/money/DeltaBadge'
import { ConfigBanner } from '@/components/money/ConfigBanner'
import { AmountInput } from '@/components/ui/AmountInput'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ColorField } from '@/components/ui/ColorField'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Select } from '@/components/ui/Select'
import { Sheet } from '@/components/ui/Sheet'
import { MoneyListSkeleton } from '@/components/ui/Skeleton'
import { Textarea } from '@/components/ui/Textarea'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useMoneyData } from '@/hooks/useMoneyData'
import { formatMoney, numberToAmountInput, parseUserAmount } from '@/lib/currency'
import {
  accountDeltaSince,
  formatDeltaAbsolute,
  monthStartAsOf,
  reconcileDiff,
} from '@/lib/delta'
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPE_OPTIONS } from '@/lib/labels'
import {
  createAccount,
  deleteAccountCascade,
  getAccountDeleteImpact,
  MoneyApiError,
  reconcileAccountBalance,
  updateAccount,
  type AccountDeleteImpact,
} from '@/lib/moneyApi'
import type { Account, AccountType } from '@/types/database'

type Draft = {
  id?: string
  name: string
  type: AccountType
  color: string
  opening_balance: string
  description: string
  is_active: boolean
}

const emptyDraft = (): Draft => ({
  name: '',
  type: 'bank',
  color: '#1DB954',
  opening_balance: '',
  description: '',
  is_active: true,
})

export function CuentasPage() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const currency = profile?.currency ?? 'EUR'
  const money = useMoneyData()
  const toast = useToast()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showInactive, setShowInactive] = useState(false)
  const [reconcileMode, setReconcileMode] = useState(false)
  const [targetBalance, setTargetBalance] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleteAck, setDeleteAck] = useState(false)
  const [deleteImpact, setDeleteImpact] = useState<AccountDeleteImpact | null>(null)
  const [deleteImpactLoading, setDeleteImpactLoading] = useState(false)

  const monthStart = useMemo(() => monthStartAsOf(), [])

  const visible = useMemo(
    () => money.accounts.filter((a) => showInactive || a.is_active),
    [money.accounts, showInactive],
  )

  const accountMonthDeltas = useMemo(() => {
    const map = new Map<string, ReturnType<typeof accountDeltaSince>>()
    for (const account of money.accounts) {
      const current = money.balancesByAccount.get(account.id) ?? 0
      map.set(
        account.id,
        accountDeltaSince(
          account,
          current,
          money.transactions,
          money.transfers,
          monthStart,
        ),
      )
    }
    return map
  }, [money.accounts, money.balancesByAccount, money.transactions, money.transfers, monthStart])

  const editingBalance = draft.id
    ? (money.balancesByAccount.get(draft.id) ?? 0)
    : null

  const reconcilePreview = useMemo(() => {
    if (editingBalance == null) return null
    const target = parseUserAmount(targetBalance)
    if (target == null) return null
    return reconcileDiff(editingBalance, target)
  }, [editingBalance, targetBalance])

  function openCreate() {
    setDraft(emptyDraft())
    setFormError(null)
    setReconcileMode(false)
    setTargetBalance('')
    setSheetOpen(true)
  }

  function openEdit(account: Account) {
    setDraft({
      id: account.id,
      name: account.name,
      type: account.type,
      color: account.color,
      opening_balance: numberToAmountInput(account.opening_balance),
      description: account.description ?? '',
      is_active: account.is_active,
    })
    setFormError(null)
    setReconcileMode(false)
    setDeleteConfirm(false)
    setDeleteAck(false)
    setDeleteImpact(null)
    setTargetBalance(numberToAmountInput(money.balancesByAccount.get(account.id) ?? 0))
    setSheetOpen(true)
  }

  async function handleSave() {
    if (!money.userId) {
      setFormError('Inicia sesión para guardar cuentas.')
      return
    }
    const name = draft.name.trim()
    if (!name) {
      setFormError('El nombre es obligatorio.')
      return
    }
    const opening =
      draft.opening_balance.trim() === '' ? 0 : parseUserAmount(draft.opening_balance)
    if (opening == null) {
      setFormError('Saldo inicial no válido.')
      return
    }
    const description = draft.description.trim() || null

    setSaving(true)
    setFormError(null)
    const wasEdit = Boolean(draft.id)
    try {
      if (draft.id) {
        await updateAccount(draft.id, {
          name,
          type: draft.type,
          color: draft.color,
          opening_balance: opening,
          description,
          is_active: draft.is_active,
        })
      } else {
        await createAccount({
          user_id: money.userId,
          name,
          type: draft.type,
          color: draft.color,
          opening_balance: opening,
          description,
          is_active: draft.is_active,
        })
      }
      setSheetOpen(false)
      toast.success(wasEdit ? 'Cuenta actualizada' : 'Cuenta creada')
      await money.refresh()
    } catch (err) {
      setFormError(err instanceof MoneyApiError || err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  async function handleReconcile() {
    if (!money.userId || !draft.id || editingBalance == null) return
    const target = parseUserAmount(targetBalance)
    if (target == null) {
      setFormError('Saldo objetivo no válido.')
      return
    }
    const diff = reconcileDiff(editingBalance, target)
    if (Math.abs(diff) < 0.005) {
      setFormError('El saldo ya coincide; no hace falta ajuste.')
      return
    }

    const signed = formatDeltaAbsolute(diff, currency)
    const ok = window.confirm(
      `Se creará un movimiento «Ajuste de saldo» de ${signed} para que el saldo pase de ${formatMoney(editingBalance, currency)} a ${formatMoney(target, currency)}.\n\nNo se borran movimientos anteriores. ¿Continuar?`,
    )
    if (!ok) return

    setSaving(true)
    setFormError(null)
    try {
      const created = await reconcileAccountBalance({
        userId: money.userId,
        accountId: draft.id,
        currentBalance: editingBalance,
        targetBalance: target,
      })
      if (!created) {
        setFormError('El saldo ya coincide; no hace falta ajuste.')
        return
      }
      setReconcileMode(false)
      setSheetOpen(false)
      toast.success('Saldo actualizado con ajuste')
      await money.refresh()
    } catch (err) {
      setFormError(err instanceof MoneyApiError || err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  async function openDeleteConfirm() {
    if (!draft.id) return
    setDeleteConfirm(true)
    setDeleteAck(false)
    setDeleteImpact(null)
    setDeleteImpactLoading(true)
    setFormError(null)
    try {
      const impact = await getAccountDeleteImpact(draft.id)
      setDeleteImpact(impact)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo calcular el impacto.')
      setDeleteConfirm(false)
    } finally {
      setDeleteImpactLoading(false)
    }
  }

  async function handleDelete() {
    if (!draft.id || !money.userId || !deleteAck) return
    setSaving(true)
    setFormError(null)
    try {
      await deleteAccountCascade(draft.id, money.userId)
      setDeleteConfirm(false)
      setDeleteAck(false)
      setSheetOpen(false)
      toast.success('Cuenta eliminada definitivamente')
      await money.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo eliminar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="page">
      <header className="page-header page-header-row">
        <div>
          <h1>Cuentas</h1>
          <p className="page-header-lead">Bancarias, efectivo, tarjetas y otras.</p>
        </div>
        <div className="header-actions action-pair">
          <Button
            variant="secondary"
            onClick={() => navigate('/movimientos?transferencia=1')}
            disabled={!money.configured || !money.userId || money.activeAccounts.length < 2}
          >
            Transferir
          </Button>
          <Button onClick={openCreate} disabled={!money.configured || !money.userId}>
            Nueva
          </Button>
        </div>
      </header>

      <div className="stack-md">
        <ConfigBanner configured={money.configured} error={money.error} />

        <div className="chip-row chip-row-justify" role="group" aria-label="Filtrar cuentas">
          <button
            type="button"
            className={`chip${!showInactive ? ' chip-active' : ''}`}
            onClick={() => setShowInactive(false)}
          >
            Activas
          </button>
          <button
            type="button"
            className={`chip${showInactive ? ' chip-active' : ''}`}
            onClick={() => setShowInactive(true)}
          >
            Todas
          </button>
        </div>

        {money.loading ? (
          <MoneyListSkeleton rows={4} />
        ) : visible.length === 0 ? (
          <EmptyState
            title="Sin cuentas"
            description="Crea tu primera cuenta para empezar a registrar movimientos."
            action={
              <Button onClick={openCreate} disabled={!money.configured || !money.userId}>
                Crear cuenta
              </Button>
            }
          />
        ) : (
          <div className="money-list">
            {visible.map((account) => {
              const balance = money.balancesByAccount.get(account.id) ?? 0
              const monthDelta = accountMonthDeltas.get(account.id)
              return (
                <button
                  key={account.id}
                  type="button"
                  className="money-row"
                  onClick={() => openEdit(account)}
                >
                  <span className="money-dot" style={{ background: account.color }} />
                  <span className="money-row-main">
                    <strong>{account.name}</strong>
                    <span className="muted">
                      {ACCOUNT_TYPE_LABELS[account.type]}
                      {!account.is_active ? ' · Inactiva' : ''}
                    </span>
                    {account.description ? (
                      <span className="muted money-row-desc">{account.description}</span>
                    ) : null}
                    {monthDelta ? (
                      <span className="money-row-delta">
                        <DeltaBadge
                          delta={monthDelta}
                          currency={currency}
                          label="este mes"
                          compact
                        />
                      </span>
                    ) : null}
                  </span>
                  <span className="amount">{formatMoney(balance, currency)}</span>
                </button>
              )
            })}
          </div>
        )}

        <Card>
          <p className="label muted" style={{marginBottom: '0.35rem'}}>
            Patrimonio (cuentas activas)
          </p>
          <p className="amount amount-kpi" style={{ margin: 0 }}>
            {formatMoney(money.totalBalance, currency)}
          </p>
          <p className="muted text-sm" style={{marginTop: '0.45rem', lineHeight: 1.4}}>
            El saldo de cada cuenta = saldo inicial + ingresos − gastos ± transferencias. Usa
            «Actualizar saldo» si el banco no coincide: se crea un ajuste sin borrar historial.
          </p>
        </Card>
      </div>

      <Sheet
        open={sheetOpen}
        title={draft.id ? 'Editar cuenta' : 'Nueva cuenta'}
        onClose={() => {
          setSheetOpen(false)
          setDeleteConfirm(false)
          setDeleteAck(false)
          setDeleteImpact(null)
        }}
        initialFocus="panel"
      >
        <div className="money-form">
          <Input
            label="Nombre"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            required
          />

          {draft.id ? (
            <section className="account-money-actions" aria-labelledby="account-money-actions-title">
              <div className="account-money-actions-head">
                <h3 id="account-money-actions-title" className="account-money-actions-title">
                  Acciones de dinero
                </h3>
                {editingBalance != null ? (
                  <p className="account-money-actions-balance">
                    Saldo actual:{' '}
                    <strong className="amount">{formatMoney(editingBalance, currency)}</strong>
                  </p>
                ) : null}
              </div>
              {!reconcileMode ? (
                <div className="account-money-actions-buttons account-money-actions-buttons--3">
                  <Button
                    type="button"
                    onClick={() => {
                      setSheetOpen(false)
                      navigate(`/movimientos?nuevo=1&quick=income&cuenta=${draft.id}`)
                    }}
                  >
                    Ingreso
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setSheetOpen(false)
                      navigate(`/movimientos?transferencia=1&hacia=${draft.id}`)
                    }}
                  >
                    Transferir
                  </Button>
                  <Button
                    type="button"
                    className="account-money-action-wide"
                    onClick={() => {
                      setReconcileMode(true)
                      setTargetBalance(numberToAmountInput(editingBalance ?? 0))
                      setFormError(null)
                    }}
                  >
                    Actualizar saldo
                  </Button>
                  <p className="muted account-money-actions-hint">
                    Usa ingreso o transferencia para meter dinero. «Actualizar saldo» solo si el
                    banco no coincide: crea un ajuste sin borrar historial.
                  </p>
                </div>
              ) : (
                <div className="reconcile-box">
                  <AmountInput
                    label="Saldo real (objetivo)"
                    currency={currency}
                    allowNegative
                    value={targetBalance}
                    onChange={setTargetBalance}
                    placeholder="0,00"
                    hint="Importe que quieres ver en la app tras el ajuste."
                  />
                  {reconcilePreview != null && Math.abs(reconcilePreview) >= 0.005 ? (
                    <p>
                      Diferencia:{' '}
                      <strong className={reconcilePreview > 0 ? 'amount-income' : 'amount-expense'}>
                        {formatDeltaAbsolute(reconcilePreview, currency)}
                      </strong>{' '}
                      → movimiento de {reconcilePreview > 0 ? 'ingreso' : 'gasto'} «Ajuste de saldo».
                    </p>
                  ) : (
                    <p className="muted">Introduce el saldo real para ver la diferencia.</p>
                  )}
                  <div className="form-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setReconcileMode(false)
                        setFormError(null)
                      }}
                      disabled={saving}
                    >
                      Cancelar
                    </Button>
                    <Button type="button" onClick={() => void handleReconcile()} disabled={saving}>
                      {saving ? 'Ajustando…' : 'Confirmar ajuste'}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          <Select
            label="Tipo"
            value={draft.type}
            onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value as AccountType }))}
            options={ACCOUNT_TYPE_OPTIONS}
          />
          <ColorField
            label="Color"
            value={draft.color}
            onChange={(color) => setDraft((d) => ({ ...d, color }))}
          />
          <Textarea
            label="Descripción (opcional)"
            value={draft.description}
            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            placeholder="Notas sobre esta cuenta…"
            rows={2}
          />
          <AmountInput
            label="Saldo inicial"
            currency={currency}
            allowNegative
            value={draft.opening_balance}
            onChange={(opening_balance) => setDraft((d) => ({ ...d, opening_balance }))}
            placeholder="0,00"
            hint="Punto de partida. El saldo actual se deriva de este valor más movimientos y transferencias."
          />
          <label className="check-row">
            <input
              type="checkbox"
              className="checkbox"
              checked={draft.is_active}
              onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
            />
            <span>Cuenta activa</span>
          </label>

          <ErrorBanner message={formError} />

          {!reconcileMode && deleteConfirm && draft.id ? (
            <div className="account-delete-box" role="alertdialog" aria-labelledby="account-delete-title">
              <p id="account-delete-title" className="label" style={{ color: 'var(--danger)' }}>
                Eliminar definitivamente
              </p>
              <p className="text-sm muted" style={{ margin: '0.35rem 0 0.65rem' }}>
                Se borrará «{draft.name}» de toda la app, con su historial. No se puede deshacer.
                Si solo quieres ocultarla, desmarca «Cuenta activa» y guarda.
              </p>
              {deleteImpactLoading ? (
                <p className="muted text-sm">Calculando impacto…</p>
              ) : deleteImpact ? (
                <ul className="account-delete-impact text-sm">
                  <li>
                    <strong>{deleteImpact.transactions}</strong> movimiento
                    {deleteImpact.transactions === 1 ? '' : 's'}
                  </li>
                  <li>
                    <strong>{deleteImpact.transfers}</strong> transferencia
                    {deleteImpact.transfers === 1 ? '' : 's'}
                  </li>
                  <li>
                    <strong>{deleteImpact.contributions}</strong> aportación
                    {deleteImpact.contributions === 1 ? '' : 'es'} a objetivos
                  </li>
                </ul>
              ) : null}
              <label className="check-row" style={{ marginTop: '0.65rem' }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={deleteAck}
                  onChange={(e) => setDeleteAck(e.target.checked)}
                />
                <span>Entiendo que no se puede deshacer</span>
              </label>
              <div className="form-actions" style={{ marginTop: '0.75rem' }}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setDeleteConfirm(false)
                    setDeleteAck(false)
                  }}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void handleDelete()}
                  disabled={saving || !deleteAck || deleteImpactLoading}
                >
                  {saving ? 'Eliminando…' : 'Eliminar para siempre'}
                </Button>
              </div>
            </div>
          ) : null}

          {!reconcileMode && !deleteConfirm ? (
            <div className="form-actions">
              {draft.id ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void openDeleteConfirm()}
                  disabled={saving}
                >
                  Eliminar
                </Button>
              ) : (
                <Button type="button" variant="secondary" onClick={() => setSheetOpen(false)}>
                  Cancelar
                </Button>
              )}
              <Button type="button" onClick={() => void handleSave()} disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar'}
              </Button>
            </div>
          ) : null}
        </div>
      </Sheet>
    </main>
  )
}
