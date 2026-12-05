import { forwardRef, type ChangeEvent, type InputHTMLAttributes } from 'react'
import { DateInput } from '@/components/ui/DateInput'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
  /** Keep label for a11y but hide it visually (compact toolbars). */
  hideLabel?: boolean
  /** Centered / capped-width date control (period pickers). */
  dateCompact?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    id,
    className = '',
    hideLabel = false,
    type,
    dateCompact = false,
    value,
    onChange,
    name,
    disabled,
    required,
    min,
    max,
    placeholder,
    ...rest
  },
  ref,
) {
  const inputId = id ?? name ?? label.toLowerCase().replace(/\s+/g, '-')
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

  if (type === 'date') {
    const dateValue = typeof value === 'string' ? value : value == null ? '' : String(value)
    return (
      <div className="field">
        <label className={`field-label${hideLabel ? ' sr-only' : ''}`} htmlFor={inputId}>
          {label}
        </label>
        <DateInput
          {...rest}
          ref={ref}
          id={inputId}
          name={name}
          className={className}
          compact={dateCompact}
          value={dateValue}
          disabled={disabled}
          required={required}
          min={min}
          max={max}
          placeholder={placeholder}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(next) => {
            if (!onChange) return
            const synthetic = {
              target: { value: next, name: name ?? '' },
              currentTarget: { value: next, name: name ?? '' },
            } as ChangeEvent<HTMLInputElement>
            onChange(synthetic)
          }}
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

  return (
    <div className="field">
      <label className={`field-label${hideLabel ? ' sr-only' : ''}`} htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        name={name}
        type={type}
        className={`input ${className}`.trim().replace(/\s+/g, ' ')}
        value={value}
        onChange={onChange}
        disabled={disabled}
        required={required}
        min={min}
        max={max}
        placeholder={placeholder}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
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
})
