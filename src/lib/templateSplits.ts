import type { TransactionTemplate } from '@/types/database'

/** Un tramo de distribución porcentual en una plantilla. */
export type TemplateAccountSplit = {
  account_id: string
  percentage: number
}

export type DistributedLeg = TemplateAccountSplit & {
  amount: number
}

const SUM_TOLERANCE = 0.05

/** Parsea JSON crudo de Supabase a splits válidos (percentage > 0). */
export function parseAccountSplits(raw: unknown): TemplateAccountSplit[] {
  if (!Array.isArray(raw)) return []
  const out: TemplateAccountSplit[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const accountId = typeof row.account_id === 'string' ? row.account_id.trim() : ''
    const percentage = Number(row.percentage)
    if (!accountId || !Number.isFinite(percentage) || percentage <= 0) continue
    out.push({ account_id: accountId, percentage })
  }
  return out
}

/**
 * Resuelve splits efectivos de una plantilla.
 * Prioridad: account_splits → account_id al 100% → vacío.
 */
export function normalizeTemplateSplits(tpl: Pick<TransactionTemplate, 'account_id' | 'account_splits'>): TemplateAccountSplit[] {
  const fromJson = parseAccountSplits(tpl.account_splits)
  if (fromJson.length > 0) return fromJson
  if (tpl.account_id) return [{ account_id: tpl.account_id, percentage: 100 }]
  return []
}

export function splitsSum(splits: TemplateAccountSplit[]): number {
  return splits.reduce((acc, s) => acc + s.percentage, 0)
}

export function splitsSumIsValid(splits: TemplateAccountSplit[]): boolean {
  if (splits.length === 0) return true
  return Math.abs(splitsSum(splits) - 100) <= SUM_TOLERANCE
}

/** Serializa para guardar: null si vacío o un solo tramo 100% (queda en account_id). */
export function serializeAccountSplits(splits: TemplateAccountSplit[]): TemplateAccountSplit[] | null {
  const cleaned = splits.filter((s) => s.account_id && s.percentage > 0)
  if (cleaned.length === 0) return null
  if (cleaned.length === 1 && Math.abs(cleaned[0]!.percentage - 100) <= SUM_TOLERANCE) {
    return null
  }
  return cleaned.map((s) => ({
    account_id: s.account_id,
    percentage: Math.round(s.percentage * 100) / 100,
  }))
}

/**
 * Reparte `total` en céntimos según porcentajes.
 * La última pata absorbe el resto (evita descuadres por redondeo).
 * Omite cuentas inexistentes si se pasa `validAccountIds`.
 */
export function distributeAmount(
  total: number,
  splits: TemplateAccountSplit[],
  validAccountIds?: Set<string> | ReadonlySet<string>,
): DistributedLeg[] {
  if (!(total > 0) || splits.length === 0) return []

  const usable = splits.filter((s) => {
    if (!(s.percentage > 0) || !s.account_id) return false
    if (validAccountIds && !validAccountIds.has(s.account_id)) return false
    return true
  })
  if (usable.length === 0) return []

  const totalPct = usable.reduce((a, s) => a + s.percentage, 0)
  if (!(totalPct > 0)) return []

  const totalCents = Math.round(total * 100)
  const legs: DistributedLeg[] = []
  let allocated = 0

  for (let i = 0; i < usable.length; i++) {
    const split = usable[i]!
    const isLast = i === usable.length - 1
    let cents: number
    if (isLast) {
      cents = totalCents - allocated
    } else {
      cents = Math.round((totalCents * split.percentage) / totalPct)
      allocated += cents
    }
    if (cents <= 0 && !isLast) continue
    legs.push({
      account_id: split.account_id,
      percentage: split.percentage,
      amount: cents / 100,
    })
  }

  return legs.filter((l) => l.amount > 0)
}

export function isMultiAccountTemplate(
  tpl: Pick<TransactionTemplate, 'account_id' | 'account_splits'>,
): boolean {
  return normalizeTemplateSplits(tpl).length > 1
}
