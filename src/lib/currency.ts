export const DEFAULT_CURRENCY = 'EUR'

export const CURRENCY_OPTIONS = [
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'USD', label: 'Dólar estadounidense ($)' },
  { code: 'GBP', label: 'Libra esterlina (£)' },
  { code: 'MXN', label: 'Peso mexicano ($)' },
  { code: 'ARS', label: 'Peso argentino ($)' },
  { code: 'COP', label: 'Peso colombiano ($)' },
  { code: 'CLP', label: 'Peso chileno ($)' },
  { code: 'CHF', label: 'Franco suizo (CHF)' },
] as const

export type CurrencyCode = (typeof CURRENCY_OPTIONS)[number]['code'] | string

export function formatMoney(
  amount: number,
  currency: string = DEFAULT_CURRENCY,
  locale = 'es-ES',
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

export function currencySymbol(currency: string = DEFAULT_CURRENCY): string {
  try {
    const parts = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? (currency === 'EUR' ? '€' : currency)
  } catch {
    return currency === 'EUR' ? '€' : currency
  }
}

/** Formato ES sin símbolo: `1.234,56`. */
export function formatAmountEs(amount: number, fractionDigits = 2): string {
  if (!Number.isFinite(amount)) return ''
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount)
}

/** Valor listo para un input de importe (desde número). */
export function numberToAmountInput(amount: number, fractionDigits = 2): string {
  if (!Number.isFinite(amount)) return ''
  return formatAmountEs(amount, fractionDigits)
}

/**
 * Limpia lo que el usuario escribe: sin ceros a la izquierda (`01` → `1`),
 * un solo separador decimal, sin símbolo de moneda.
 */
export function sanitizeAmountTyping(raw: string, allowNegative = false): string {
  let s = raw.replace(/\s/g, '').replace(/€/g, '').replace(/EUR/gi, '')
  const neg = allowNegative && s.startsWith('-')
  s = s.replace(/[^\d.,]/g, '')

  let out = ''
  let seenSep = false
  for (const ch of s) {
    if (ch >= '0' && ch <= '9') {
      out += ch
      continue
    }
    if ((ch === ',' || ch === '.') && !seenSep) {
      out += ch
      seenSep = true
    }
  }

  const sepMatch = out.match(/^(\d*)([.,]\d*)?$/)
  if (sepMatch) {
    let intPart = sepMatch[1] ?? ''
    const frac = sepMatch[2] ?? ''
    if (intPart.length > 1) {
      intPart = intPart.replace(/^0+/, '')
      if (intPart === '') intPart = '0'
    }
    out = `${intPart}${frac}`
  }

  return neg ? `-${out}` : out
}

/** Al salir del campo: miles ES y decimales fijos. */
export function formatAmountInputOnBlur(raw: string, fractionDigits = 2): string {
  const n = parseUserAmount(raw)
  if (n == null) return raw.trim() === '' || raw.trim() === '-' ? '' : sanitizeAmountTyping(raw)
  return formatAmountEs(n, fractionDigits)
}

/**
 * Parsea importes escritos por el usuario (ES/US):
 * `12,50` · `12.50` · `1.234,56` · `1,234.56` · `10 €`
 * Devuelve null si no es un número válido.
 */
export function parseUserAmount(raw: string): number | null {
  let s = raw.trim()
  if (!s) return null

  s = s.replace(/\s/g, '').replace(/€/g, '').replace(/EUR/gi, '')
  if (!s || s === '-' || s === '+' || s === ',' || s === '.') return null

  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.')
    } else {
      s = s.replace(/,/g, '')
    }
  } else if (hasComma) {
    const parts = s.split(',')
    if (parts.length === 2 && (parts[1]?.length ?? 0) <= 2) {
      s = `${parts[0]?.replace(/\./g, '') ?? ''}.${parts[1]}`
    } else {
      // miles con coma (1,234) o decimal largo
      s = s.replace(/,/g, '')
    }
  } else if (hasDot) {
    const parts = s.split('.')
    // Varios puntos → miles (1.234.567) o 1.234.56
    if (parts.length > 2) {
      const last = parts[parts.length - 1] ?? ''
      if (last.length <= 2) {
        s = `${parts.slice(0, -1).join('')}.${last}`
      } else {
        s = parts.join('')
      }
    } else if (parts.length === 2 && (parts[1]?.length ?? 0) === 3 && (parts[0]?.length ?? 0) <= 3) {
      // Ambiguo 1.234 → miles ES
      s = parts.join('')
    }
  }

  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return n
}
