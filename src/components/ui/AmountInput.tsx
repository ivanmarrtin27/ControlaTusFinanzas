import { forwardRef, type InputHTMLAttributes } from 'react'
import {
  currencySymbol,
  formatAmountInputOnBlur,
  sanitizeAmountTyping,
} from '@/lib/currency'

type AmountInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'inputMode'
> & {
  label: string
  value: string
  onChange: (value: string) => void
  currency?: string
  hint?: string
  error?: string
  hideLabel?: boolean
  allowNegative?: boolean
  fractionDigits?: number
}

export const AmountInput = forwardRef<HTMLInputElement, AmountInputProps>(function AmountInput(
  {
    label,
    value,
    onChange,
    currency = 'EUR',
    hint,
    error,
    id,
    className = '',
    hideLabel = false,
    allowNegative = false,
    fractionDigits = 2,
    onBlur,
    ...rest
  },
  ref,
) {
  const inputId = id ?? rest.name ?? label.toLowerCase().replace(/\s+/g, '-')
  const symbol = currencySymbol(currency)

  return (
    <div className="field">
      <label className={`field-label${hideLabel ? ' sr-only' : ''}`} htmlFor={inputId}>
        {label}
      </label>
      <div className={`amount-input-wrap${error ? ' amount-input-wrap-invalid' : ''}`}>
        <span className="amount-input-prefix" aria-hidden="true">
          {symbol}
        </span>
        <input
          ref={ref}
          id={inputId}
          type="text"
          inputMode="decimal"
          className={`input amount-input ${className}`.trim()}
          value={value}
          autoComplete="off"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          onChange={(e) => onChange(sanitizeAmountTyping(e.target.value, allowNegative))}
          onBlur={(e) => {
            const next = formatAmountInputOnBlur(e.target.value, fractionDigits)
            if (next !== value) onChange(next)
            onBlur?.(e)
          }}
          {...rest}
        />
      </div>
      {hint && !error ? (
        <span id={`${inputId}-hint`} className="field-hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${inputId}-error`} className="field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  )
})
