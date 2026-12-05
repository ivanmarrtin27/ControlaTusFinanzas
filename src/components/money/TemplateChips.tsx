import { formatMoney } from '@/lib/currency'
import { isMultiAccountTemplate } from '@/lib/templateSplits'
import type { TransactionTemplate } from '@/types/database'

interface TemplateChipsProps {
  templates: TransactionTemplate[]
  currency?: string
  onSelect: (template: TransactionTemplate) => void
  emptyHint?: boolean
  selectedId?: string | null
}

export function TemplateChips({
  templates,
  currency = 'EUR',
  onSelect,
  emptyHint = false,
  selectedId = null,
}: TemplateChipsProps) {
  if (templates.length === 0) {
    if (!emptyHint) return null
    return (
      <p className="muted" style={{ fontSize: '0.8rem', margin: 0 }}>
        Sin plantillas. Créalas en Más → Plantillas.
      </p>
    )
  }

  return (
    <div className="chip-row template-chips" role="group" aria-label="Plantillas rápidas">
      {templates.map((tpl) => {
        const multi = isMultiAccountTemplate(tpl)
        const active = selectedId === tpl.id
        return (
          <button
            key={tpl.id}
            type="button"
            className={`chip${active ? ' chip-active' : ''}`}
            onClick={() => onSelect(tpl)}
            title={
              multi
                ? `${tpl.name} · distribución entre cuentas · ${formatMoney(tpl.amount, currency)}`
                : `${tpl.name} · ${formatMoney(tpl.amount, currency)}`
            }
          >
            <span>{tpl.name}</span>
            {multi ? (
              <span className="template-chip-badge" aria-hidden>
                %
              </span>
            ) : null}
            <span className="mono template-chip-amount">
              {formatMoney(tpl.amount, currency)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
