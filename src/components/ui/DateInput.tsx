import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { IconCalendar } from '@/components/layout/icons'
import { formatDateInputDisplay } from '@/lib/dates'

type DateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'size'
> & {
  value: string
  onChange: (value: string) => void
  /** Compact centered control (period pickers). */
  compact?: boolean
}

/**
 * Custom date control: readable ES label + native picker via transparent overlay.
 * Avoids iOS Safari `input[type=date]` layout quirks (stretched value, oversized chrome).
 */
export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  {
    value,
    onChange,
    className = '',
    id,
    name,
    disabled,
    required,
    compact = false,
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
    'aria-label': ariaLabel,
    placeholder,
    ...rest
  },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? name ?? autoId
  const empty = !value
  const label = empty
    ? (placeholder?.trim() || 'Elegir fecha')
    : formatDateInputDisplay(value)
  const invalid = ariaInvalid === true || ariaInvalid === 'true'

  return (
    <div
      className={`date-input${compact ? ' date-input--compact' : ''}${className ? ` ${className}` : ''}`}
    >
      <div
        className={`date-input-face${empty ? ' is-empty' : ''}${invalid ? ' is-invalid' : ''}${
          disabled ? ' is-disabled' : ''
        }`}
        aria-hidden="true"
      >
        <span className="date-input-value">{label}</span>
        <IconCalendar className="date-input-icon" />
      </div>
      <input
        {...rest}
        ref={ref}
        id={inputId}
        name={name}
        type="date"
        className="date-input-native"
        value={value}
        disabled={disabled}
        required={required}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel ?? (empty ? 'Elegir fecha' : label)}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
})
