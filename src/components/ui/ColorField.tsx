import { ACCOUNT_COLOR_PRESETS } from '@/lib/labels'

interface ColorFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const normalized = value.trim().toUpperCase()

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="color-swatches" role="group" aria-label={label}>
        {ACCOUNT_COLOR_PRESETS.map((color) => {
          const active = normalized === color
          return (
            <button
              key={color}
              type="button"
              className={`color-swatch${active ? ' active' : ''}`}
              style={{ background: color }}
              aria-label={`Color ${color}`}
              aria-pressed={active}
              onClick={() => onChange(color)}
            />
          )
        })}
        <label
          className={`color-swatch color-swatch-custom${
            !ACCOUNT_COLOR_PRESETS.includes(normalized as (typeof ACCOUNT_COLOR_PRESETS)[number])
              ? ' active'
              : ''
          }`}
          title="Color personalizado"
        >
          <input
            type="color"
            value={normalized || '#1DB954'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label="Elegir color personalizado"
          />
        </label>
      </div>
    </div>
  )
}
