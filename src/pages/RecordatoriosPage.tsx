import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ConfigBanner } from '@/components/money/ConfigBanner'
import { AmountInput } from '@/components/ui/AmountInput'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useAuth } from '@/contexts/AuthContext'
import { usePlanData } from '@/hooks/usePlanData'
import { formatMoney, parseUserAmount } from '@/lib/currency'
import {
  buildReminders,
  clearDismissedReminders,
  dismissReminder,
  filterActiveReminders,
  readDismissedReminderIds,
  requestBrowserNotificationPermission,
  showBrowserNotifications,
  type Reminder,
} from '@/lib/reminders'
import {
  createUserReminder,
  defaultDueAt,
  deleteUserReminder,
  formatDueAtDisplay,
  isUserReminderSnoozed,
  markUserReminderDone,
  readUserReminders,
  REPEAT_LABELS,
  restoreUserReminder,
  snoozeUserReminder,
  sortUserReminders,
  STATUS_LABELS,
  USER_REMINDERS_CHANGED,
  type UserReminder,
  type UserReminderRepeat,
} from '@/lib/userReminders'

type StatusFilter = 'pending' | 'done' | 'all'

const REPEAT_OPTIONS = [
  { value: 'none', label: REPEAT_LABELS.none },
  { value: 'daily', label: REPEAT_LABELS.daily },
  { value: 'weekly', label: REPEAT_LABELS.weekly },
  { value: 'monthly', label: REPEAT_LABELS.monthly },
]

export function RecordatoriosPage() {
  const { profile } = useAuth()
  const currency = profile?.currency ?? 'EUR'
  const plan = usePlanData()
  const [dismissed, setDismissed] = useState(() => readDismissedReminderIds())
  const [permMessage, setPermMessage] = useState<string | null>(null)
  const [userReminders, setUserReminders] = useState(() => readUserReminders())
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending')
  const [formOpen, setFormOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [dueAt, setDueAt] = useState(() => defaultDueAt())
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState('')
  const [repeat, setRepeat] = useState<UserReminderRepeat>('none')
  const [notify, setNotify] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)

  const systemAll = useMemo(
    () =>
      buildReminders({
        budgetWarnings: plan.budgetWarnings,
        recurringRules: plan.recurringRules,
        debts: plan.debts,
        goals: plan.goals,
        transactions: plan.transactions,
      }),
    [
      plan.budgetWarnings,
      plan.recurringRules,
      plan.debts,
      plan.goals,
      plan.transactions,
    ],
  )

  const systemActive = useMemo(
    () => filterActiveReminders(systemAll, dismissed),
    [systemAll, dismissed],
  )

  const accountOptions = useMemo(
    () => [
      { value: '', label: 'Sin cuenta' },
      ...plan.activeAccounts.map((a) => ({ value: a.id, label: a.name })),
    ],
    [plan.activeAccounts],
  )

  const accountNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of plan.activeAccounts) map.set(a.id, a.name)
    return map
  }, [plan.activeAccounts])

  const filteredUser = useMemo(() => {
    const sorted = sortUserReminders(userReminders)
    if (statusFilter === 'all') return sorted
    return sorted.filter((r) => r.status === statusFilter)
  }, [userReminders, statusFilter])

  const pendingCount = useMemo(
    () => userReminders.filter((r) => r.status === 'pending').length,
    [userReminders],
  )

  useEffect(() => {
    const refresh = () => setUserReminders(readUserReminders())
    window.addEventListener(USER_REMINDERS_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(USER_REMINDERS_CHANGED, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  useEffect(() => {
    if (systemActive.length === 0) return
    showBrowserNotifications(systemActive)
  }, [systemActive])

  function handleDismiss(reminder: Reminder) {
    dismissReminder(reminder.id)
    setDismissed(readDismissedReminderIds())
  }

  function handleClearDismissed() {
    clearDismissedReminders()
    setDismissed(new Set())
  }

  async function handleEnableBrowser() {
    const result = await requestBrowserNotificationPermission()
    if (result === 'unsupported') {
      setPermMessage('Este navegador no soporta notificaciones del sistema.')
    } else if (result === 'denied') {
      setPermMessage('Permiso denegado. Puedes activarlo en la configuración del navegador.')
    } else if (result === 'granted') {
      setPermMessage('Notificaciones del navegador activadas. Se mostrarán avisos al abrir la app.')
      showBrowserNotifications(systemActive)
    } else {
      setPermMessage(null)
    }
  }

  function resetForm() {
    setTitle('')
    setNotes('')
    setDueAt(defaultDueAt())
    setAmount('')
    setAccountId('')
    setRepeat('none')
    setNotify(true)
    setFormError(null)
  }

  function handleCreate(event: FormEvent) {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setFormError('Escribe un título para el recordatorio.')
      return
    }
    if (!dueAt) {
      setFormError('Indica fecha y hora.')
      return
    }
    let parsedAmount: number | null = null
    if (amount.trim() !== '') {
      parsedAmount = parseUserAmount(amount)
      if (parsedAmount == null || parsedAmount < 0) {
        setFormError('Importe no válido.')
        return
      }
    }

    createUserReminder({
      title: trimmed,
      notes,
      dueAt,
      amount: parsedAmount,
      accountId: accountId || null,
      repeat,
      notify,
    })
    setUserReminders(readUserReminders())
    resetForm()
    setFormOpen(false)
    setStatusFilter('pending')
  }

  function refreshUsers() {
    setUserReminders(readUserReminders())
  }

  function renderUserMeta(item: UserReminder) {
    const bits: string[] = [formatDueAtDisplay(item.dueAt)]
    if (item.amount != null) bits.push(formatMoney(item.amount, currency))
    if (item.accountId && accountNames.get(item.accountId)) {
      bits.push(accountNames.get(item.accountId)!)
    }
    if (item.repeat !== 'none') bits.push(REPEAT_LABELS[item.repeat])
    if (item.notify) bits.push('Aviso en app')
    if (isUserReminderSnoozed(item)) bits.push('Pospuesto')
    return bits.join(' · ')
  }

  return (
    <main className="page">
      <header className="page-header page-header-row">
        <div>
          <h1>Recordatorios</h1>
          <p className="page-header-lead">
            Tus avisos y vencimientos · {pendingCount} pendiente
            {pendingCount === 1 ? '' : 's'}
          </p>
        </div>
        <div className="header-actions">
          <Button size="sm" variant="secondary" onClick={() => void handleEnableBrowser()}>
            Activar avisos
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setFormOpen((v) => !v)
              setFormError(null)
            }}
          >
            {formOpen ? 'Cerrar' : 'Nuevo'}
          </Button>
        </div>
      </header>

      <div className="stack-md">
        <ConfigBanner configured={plan.configured} error={plan.error} />
        <ErrorBanner message={permMessage} tone="info" />
        <ErrorBanner message={formError} />

        {formOpen ? (
          <Card className="reminder-form">
          <form className="stack-md" onSubmit={handleCreate}>
            <h2>Nuevo recordatorio</h2>
            <Input
              label="Título"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Pagar luz, revisar suscripción…"
              required
              autoComplete="off"
            />
            <Input
              label="Fecha y hora"
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              required
            />
            <div className="reminder-form-grid">
              <AmountInput
                label="Importe (opcional)"
                value={amount}
                onChange={setAmount}
                currency={currency}
              />
              <Select
                label="Cuenta (opcional)"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                options={accountOptions}
              />
            </div>
            <Select
              label="Repetir"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as UserReminderRepeat)}
              options={REPEAT_OPTIONS}
            />
            <Input
              label="Notas (opcional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalle breve"
              autoComplete="off"
            />
            <label className="reminder-check">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
              />
              <span>Mostrar en la campana cuando venza (aviso en la app)</span>
            </label>
            <div className="form-actions">
              <Button type="submit">Guardar</Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  resetForm()
                  setFormOpen(false)
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
          </Card>
        ) : null}

        <section className="stack-md">
          <div className="section-head">
            <h2>Mis recordatorios</h2>
            <div className="reminder-filter" role="group" aria-label="Filtrar por estado">
              {(
                [
                  ['pending', 'Pendientes'],
                  ['done', 'Hechos'],
                  ['all', 'Todos'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`chip${statusFilter === id ? ' chip-active' : ''}`}
                  aria-pressed={statusFilter === id}
                  onClick={() => setStatusFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredUser.length === 0 ? (
            <EmptyState
              title={statusFilter === 'done' ? 'Nada marcado como hecho' : 'Sin recordatorios propios'}
              description="Crea uno con fecha y hora. Puedes enlazar un importe o cuenta y repetirlo."
              action={
                !formOpen ? (
                  <Button size="sm" onClick={() => setFormOpen(true)}>
                    Crear recordatorio
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="money-list">
              {filteredUser.map((item) => (
                <div key={item.id} className="money-row money-row-static money-row-stack">
                  <span
                    className="money-dot"
                    style={{
                      background:
                        item.status === 'done'
                          ? 'var(--text-muted)'
                          : isUserReminderSnoozed(item)
                            ? 'var(--warning)'
                            : 'var(--accent)',
                    }}
                  />
                  <span className="money-row-main">
                    <span className="reminder-row-top">
                      <strong>{item.title}</strong>
                      <span className="reminder-status-pill">
                        {STATUS_LABELS[item.status]}
                      </span>
                    </span>
                    <span className="muted">{renderUserMeta(item)}</span>
                    {item.notes ? <span className="muted">{item.notes}</span> : null}
                    <span className="header-actions reminder-actions">
                      {item.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              markUserReminderDone(item.id)
                              refreshUsers()
                            }}
                          >
                            Hecho
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              snoozeUserReminder(item.id, '1h')
                              refreshUsers()
                            }}
                          >
                            +1 h
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              snoozeUserReminder(item.id, 'tonight')
                              refreshUsers()
                            }}
                          >
                            Esta noche
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              snoozeUserReminder(item.id, 'tomorrow')
                              refreshUsers()
                            }}
                          >
                            Mañana
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            restoreUserReminder(item.id)
                            refreshUsers()
                          }}
                        >
                          Restaurar
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          deleteUserReminder(item.id)
                          refreshUsers()
                        }}
                      >
                        Eliminar
                      </button>
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="stack-md">
          <div className="section-head">
            <h2>Avisos del sistema</h2>
          </div>

          {plan.loading ? (
            <p className="muted">Cargando…</p>
          ) : systemActive.length === 0 ? (
            <EmptyState
              title="Todo al día"
              description="No hay avisos de límites, vencimientos o inactividad."
              action={
                dismissed.size > 0 ? (
                  <Button size="sm" variant="secondary" onClick={handleClearDismissed}>
                    Restaurar descartados
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="money-list">
              {systemActive.map((item) => (
                <div key={item.id} className="money-row money-row-static money-row-stack">
                  <span
                    className="money-dot"
                    style={{
                      background:
                        item.severity === 'danger'
                          ? 'var(--danger)'
                          : item.severity === 'warn'
                            ? '#EAB308'
                            : 'var(--accent)',
                    }}
                  />
                  <span className="money-row-main">
                    <strong>{item.title}</strong>
                    <span className="muted">{item.body}</span>
                    <span className="header-actions" style={{ marginTop: '0.5rem' }}>
                      <Link to={item.href} className="text-link">
                        Abrir
                      </Link>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => handleDismiss(item)}
                      >
                        Descartar
                      </button>
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {dismissed.size > 0 && systemActive.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={handleClearDismissed}>
              Restaurar {dismissed.size} descartado{dismissed.size === 1 ? '' : 's'}
            </Button>
          ) : null}
        </section>
      </div>
    </main>
  )
}
