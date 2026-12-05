import type {
  AccountType,
  CategoryKind,
  DebtDirection,
  DebtStatus,
  GoalStatus,
  RecurringFrequency,
  TransactionType,
} from '@/types/database'

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Bancaria',
  cash: 'Efectivo',
  card: 'Tarjeta',
  savings: 'Ahorro',
  other: 'Otra',
}

export const ACCOUNT_TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: 'bank', label: ACCOUNT_TYPE_LABELS.bank },
  { value: 'cash', label: ACCOUNT_TYPE_LABELS.cash },
  { value: 'card', label: ACCOUNT_TYPE_LABELS.card },
  { value: 'savings', label: ACCOUNT_TYPE_LABELS.savings },
  { value: 'other', label: ACCOUNT_TYPE_LABELS.other },
]

/** Label for selects: "Cuenta Ahorro · Ahorro". */
export function accountOptionLabel(account: {
  name: string
  type: AccountType
}): string {
  const typeLabel = ACCOUNT_TYPE_LABELS[account.type] ?? account.type
  return `${account.name} · ${typeLabel}`
}

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
}

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  yearly: 'Anual',
}

export const RECURRING_FREQUENCY_OPTIONS: {
  value: RecurringFrequency
  label: string
}[] = [
  { value: 'weekly', label: RECURRING_FREQUENCY_LABELS.weekly },
  { value: 'biweekly', label: RECURRING_FREQUENCY_LABELS.biweekly },
  { value: 'monthly', label: RECURRING_FREQUENCY_LABELS.monthly },
  { value: 'yearly', label: RECURRING_FREQUENCY_LABELS.yearly },
]

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'Activo',
  paused: 'Pausado',
  completed: 'Conseguido',
}

export const DEBT_DIRECTION_LABELS: Record<DebtDirection, string> = {
  owe: 'Debo',
  owed: 'Me deben',
}

export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  pending: 'Pendiente',
  settled: 'Saldada',
}

/** Paleta viva profesional alineada con Green Deck (contraste sobre fondo oscuro). */
export const ACCOUNT_COLOR_PRESETS = [
  '#1DB954', // verde marca
  '#22D3EE', // cian vivo
  '#38BDF8', // azul cielo
  '#818CF8', // índigo suave
  '#F472B6', // rosa
  '#FB7185', // coral
  '#FBBF24', // ámbar
  '#F97316', // naranja
  '#34D399', // esmeralda
  '#A3E635', // lima
  '#E11D48', // rojo gasto
  '#94A3B8', // pizarra
] as const
