import { formatMoney } from '@/lib/currency'
import { toDateInputValue } from '@/lib/dates'
import type { Reminder } from '@/lib/reminders'

export type UserReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly'
export type UserReminderStatus = 'pending' | 'done'

export type UserReminder = {
  id: string
  title: string
  notes: string
  /** Local datetime as `YYYY-MM-DDTHH:mm` (datetime-local). */
  dueAt: string
  amount: number | null
  accountId: string | null
  repeat: UserReminderRepeat
  status: UserReminderStatus
  /** When true, surfaces in bell badge / in-app list when due. */
  notify: boolean
  /** ISO timestamp until which a pending reminder stays hidden from due list. */
  snoozedUntil: string | null
  createdAt: string
  completedAt: string | null
}

export type UserReminderDraft = {
  title: string
  notes?: string
  dueAt: string
  amount?: number | null
  accountId?: string | null
  repeat?: UserReminderRepeat
  notify?: boolean
}

const STORAGE_KEY = 'ctf_user_reminders'
export const USER_REMINDERS_CHANGED = 'ctf:user-reminders-changed'

export const REPEAT_LABELS: Record<UserReminderRepeat, string> = {
  none: 'Sin repetición',
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
}

export const STATUS_LABELS: Record<UserReminderStatus, string> = {
  pending: 'Pendiente',
  done: 'Hecho',
}

function emitChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(USER_REMINDERS_CHANGED))
}

function isValidReminder(value: unknown): value is UserReminder {
  if (!value || typeof value !== 'object') return false
  const r = value as Partial<UserReminder>
  return (
    typeof r.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.dueAt === 'string' &&
    (r.status === 'pending' || r.status === 'done') &&
    (r.repeat === 'none' || r.repeat === 'daily' || r.repeat === 'weekly' || r.repeat === 'monthly')
  )
}

export function readUserReminders(): UserReminder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidReminder).map((r) => ({
      id: r.id,
      title: r.title.trim() || 'Recordatorio',
      notes: typeof r.notes === 'string' ? r.notes : '',
      dueAt: r.dueAt,
      amount: typeof r.amount === 'number' && Number.isFinite(r.amount) ? r.amount : null,
      accountId: typeof r.accountId === 'string' ? r.accountId : null,
      repeat: r.repeat,
      status: r.status,
      notify: r.notify !== false,
      snoozedUntil: typeof r.snoozedUntil === 'string' ? r.snoozedUntil : null,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
    }))
  } catch {
    return []
  }
}

function writeUserReminders(items: UserReminder[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  emitChanged()
}

export function defaultDueAt(hoursAhead = 2): string {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + hoursAhead)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day}T${hh}:${mm}`
}

export function parseDueAt(dueAt: string): Date {
  const d = new Date(dueAt)
  if (!Number.isNaN(d.getTime())) return d
  const [datePart, timePart = '09:00'] = dueAt.split('T')
  const [y, m, day] = (datePart ?? '').split('-').map(Number)
  const [hh, mm] = timePart.split(':').map(Number)
  return new Date(y || 1970, (m || 1) - 1, day || 1, hh || 0, mm || 0, 0, 0)
}

export function formatDueAtDisplay(dueAt: string, locale = 'es-ES'): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parseDueAt(dueAt))
  } catch {
    return dueAt.replace('T', ' ')
  }
}

function nextDueAfter(dueAt: string, repeat: UserReminderRepeat): string {
  const d = parseDueAt(dueAt)
  if (repeat === 'daily') d.setDate(d.getDate() + 1)
  else if (repeat === 'weekly') d.setDate(d.getDate() + 7)
  else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1)
  else return dueAt
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day}T${hh}:${mm}`
}

export function createUserReminder(draft: UserReminderDraft): UserReminder {
  const item: UserReminder = {
    id: `ur-${crypto.randomUUID()}`,
    title: draft.title.trim() || 'Recordatorio',
    notes: (draft.notes ?? '').trim(),
    dueAt: draft.dueAt || defaultDueAt(),
    amount: draft.amount ?? null,
    accountId: draft.accountId ?? null,
    repeat: draft.repeat ?? 'none',
    status: 'pending',
    notify: draft.notify !== false,
    snoozedUntil: null,
    createdAt: new Date().toISOString(),
    completedAt: null,
  }
  const all = readUserReminders()
  writeUserReminders([item, ...all])
  return item
}

export function updateUserReminder(
  id: string,
  patch: Partial<Omit<UserReminder, 'id' | 'createdAt'>>,
): UserReminder | null {
  const all = readUserReminders()
  const idx = all.findIndex((r) => r.id === id)
  if (idx < 0) return null
  const current = all[idx]!
  const next = { ...current, ...patch, id: current.id, createdAt: current.createdAt }
  all[idx] = next
  writeUserReminders(all)
  return next
}

export function deleteUserReminder(id: string): void {
  writeUserReminders(readUserReminders().filter((r) => r.id !== id))
}

export function markUserReminderDone(id: string): UserReminder | null {
  const all = readUserReminders()
  const item = all.find((r) => r.id === id)
  if (!item) return null

  if (item.repeat !== 'none') {
    return updateUserReminder(id, {
      status: 'pending',
      completedAt: null,
      snoozedUntil: null,
      dueAt: nextDueAfter(item.dueAt, item.repeat),
    })
  }

  return updateUserReminder(id, {
    status: 'done',
    completedAt: new Date().toISOString(),
    snoozedUntil: null,
  })
}

export function restoreUserReminder(id: string): UserReminder | null {
  return updateUserReminder(id, {
    status: 'pending',
    completedAt: null,
    snoozedUntil: null,
  })
}

export type SnoozePreset = '1h' | 'tonight' | 'tomorrow'

export function snoozeUserReminder(id: string, preset: SnoozePreset = '1h'): UserReminder | null {
  const until = new Date()
  if (preset === '1h') {
    until.setHours(until.getHours() + 1)
  } else if (preset === 'tonight') {
    until.setHours(21, 0, 0, 0)
    if (until.getTime() <= Date.now()) until.setDate(until.getDate() + 1)
  } else {
    until.setDate(until.getDate() + 1)
    until.setHours(9, 0, 0, 0)
  }
  return updateUserReminder(id, {
    status: 'pending',
    snoozedUntil: until.toISOString(),
  })
}

export function isUserReminderSnoozed(item: UserReminder, now = new Date()): boolean {
  if (!item.snoozedUntil) return false
  const until = new Date(item.snoozedUntil)
  return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime()
}

export function isUserReminderDue(item: UserReminder, now = new Date()): boolean {
  if (item.status !== 'pending' || !item.notify) return false
  if (isUserReminderSnoozed(item, now)) return false
  return parseDueAt(item.dueAt).getTime() <= now.getTime()
}

export function sortUserReminders(items: UserReminder[]): UserReminder[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1
    return parseDueAt(a.dueAt).getTime() - parseDueAt(b.dueAt).getTime()
  })
}

export function listDueUserRemindersAsAlerts(
  items: UserReminder[] = readUserReminders(),
  opts?: { currency?: string; accountNames?: Map<string, string>; now?: Date },
): Reminder[] {
  const now = opts?.now ?? new Date()
  const currency = opts?.currency ?? 'EUR'
  const accountNames = opts?.accountNames

  return sortUserReminders(items)
    .filter((item) => isUserReminderDue(item, now))
    .map((item) => {
      const parts: string[] = [formatDueAtDisplay(item.dueAt)]
      if (item.amount != null) parts.push(formatMoney(item.amount, currency))
      if (item.accountId && accountNames?.get(item.accountId)) {
        parts.push(accountNames.get(item.accountId)!)
      } else if (item.notes) {
        parts.push(item.notes)
      }
      if (item.repeat !== 'none') parts.push(REPEAT_LABELS[item.repeat])

      const overdue =
        parseDueAt(item.dueAt).getTime() < now.getTime() - 60 * 60 * 1000

      return {
        id: item.id,
        kind: 'custom' as const,
        title: item.title,
        body: parts.join(' · '),
        href: '/recordatorios',
        severity: overdue ? ('warn' as const) : ('info' as const),
      }
    })
}

/** Convenience for forms that only need a date part. */
export function dueDatePart(dueAt: string): string {
  return dueAt.slice(0, 10) || toDateInputValue()
}

export function dueTimePart(dueAt: string): string {
  const t = dueAt.includes('T') ? dueAt.split('T')[1] : '09:00'
  return (t ?? '09:00').slice(0, 5)
}
