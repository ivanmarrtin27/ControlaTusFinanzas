import { useId, type InputHTMLAttributes } from 'react'
import { shiftDateInput, toDateInputValue } from '@/lib/dates'

type DateFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'id'
> & {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
  id?: string
}

const QUICK_OFFSETS = [
  { id: 'today', label: 'Hoy', daysFromToday: 0 },
  { id: 'yesterday', label: 'Ayer', daysFromToday: -1 },
] as const

export function DateField({
  label,
  value,
  onChange,
  hint,
  error,
  id,
  name,
  className = '',
  ...rest
}: DateFieldProps) {
  const autoId = useId()
  const inputId = id ?? name ?? autoId
  const today = toDateInputValue()

  return (
    <div className="field date-field">
      <label className="field-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="date-quick-chips" role="group" aria-label="Atajos de fecha">
        {QUICK_OFFSETS.map((preset) => {
          const presetValue = shiftDateInput(today, preset.daysFromToday)
          const active = value === presetValue
          return (
            <button
              key={preset.id}
              type="button"
              className={`chip${active ? ' chip-active' : ''}`}
              aria-pressed={active}
              onClick={() => onChange(presetValue)}
            >
              {preset.label}
            </button>
          )
        })}
      </div>
      <input
        id={inputId}
        name={name}
        type="date"
        className={`input input-date ${className}`.trim()}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        {...rest}
      />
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
}
