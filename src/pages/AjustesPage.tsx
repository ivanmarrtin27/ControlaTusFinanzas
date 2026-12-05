import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { BackupPanel } from '@/components/BackupPanel'
import { DeleteAccountPanel } from '@/components/DeleteAccountPanel'
import { DeveloperCredit } from '@/components/DeveloperCredit'
import { IosShortcutsPanel } from '@/components/IosShortcutsPanel'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { useAuth } from '@/contexts/AuthContext'
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  applyAccentWithHover,
  isAccentContrastRisky,
  isValidAccentHex,
  normalizeAccent,
} from '@/lib/accent'
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/currency'
import { supabase } from '@/lib/supabase'
import { readZoomLockEnabled, setZoomLockEnabled } from '@/lib/zoomLock'

function initialsFrom(name: string | null | undefined, email: string | null | undefined): string {
  const fromName = name?.trim()
  if (fromName) {
    const parts = fromName.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase()
    return fromName.slice(0, 2).toUpperCase()
  }
  const local = email?.split('@')[0]?.trim()
  if (local) return local.slice(0, 2).toUpperCase()
  return '?'
}

export function AjustesPage() {
  const { profile, user, signOut, configured, refreshProfile } = useAuth()
  const [accent, setAccent] = useState(normalizeAccent(profile?.accent_color))
  const [currency, setCurrency] = useState(profile?.currency ?? DEFAULT_CURRENCY)
  const [zoomLock, setZoomLock] = useState(() => readZoomLockEnabled())
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setAccent(normalizeAccent(profile?.accent_color))
    setCurrency(profile?.currency ?? DEFAULT_CURRENCY)
  }, [profile?.accent_color, profile?.currency])

  const contrastRisky = isValidAccentHex(accent) && isAccentContrastRisky(accent)
  const accentHex = normalizeAccent(accent)
  const monogram = useMemo(
    () => initialsFrom(profile?.display_name, user?.email),
    [profile?.display_name, user?.email],
  )
  const displayName = profile?.display_name?.trim() || user?.email?.split('@')[0] || 'Sin nombre'
  const emailLabel = user?.email ?? 'Sesión local / sin configurar'

  function previewAccent(next: string) {
    setAccent(next)
    if (isValidAccentHex(next)) applyAccentWithHover(next)
  }

  async function handleSavePreferences() {
    setError(null)
    setMessage(null)

    if (!isValidAccentHex(accent)) {
      setError('El color debe ser un hex válido de 6 dígitos (p. ej. #1DB954).')
      return
    }

    const normalized = normalizeAccent(accent)

    if (!configured || !user) {
      applyAccentWithHover(normalized)
      setMessage('Preferencias aplicadas en este dispositivo (sin Supabase).')
      return
    }

    setSaving(true)
    const { error: saveError } = await supabase
      .from('profiles')
      .update({
        accent_color: normalized,
        currency,
      })
      .eq('id', user.id)

    if (saveError) {
      setError(saveError.message)
    } else {
      applyAccentWithHover(normalized)
      await refreshProfile()
      setMessage('Preferencias guardadas.')
    }
    setSaving(false)
  }

  return (
    <main className="page page-ajustes">
      <header className="page-header">
        <h1>Ajustes</h1>
        <p className="page-header-lead">Perfil, acento, moneda, atajos iPhone y copia.</p>
      </header>

      <div className="ajustes-layout">
        <Card accent className="ajustes-account">
          <div className="ajustes-account-inner">
            <div
              className="ajustes-account-avatar"
              style={{ background: accentHex }}
              aria-hidden="true"
            >
              {monogram}
            </div>
            <div className="ajustes-account-meta">
              <p className="ajustes-account-kicker">Cuenta</p>
              <h2 className="ajustes-account-name">{displayName}</h2>
              <p className="ajustes-account-email muted">{emailLabel}</p>
            </div>
            <div className="ajustes-account-status">
              <span className={`chip${configured && user ? ' chip-active' : ''}`}>
                {configured && user ? 'Conectado' : 'Local'}
              </span>
            </div>
          </div>
        </Card>

        <section className="ajustes-section" aria-labelledby="ajustes-apariencia">
          <div className="ajustes-section-head">
            <h2 id="ajustes-apariencia" className="ajustes-section-label">
              Apariencia
            </h2>
            <p className="ajustes-section-lead muted">Color de acento y formato de importes.</p>
          </div>

          <div className="ajustes-section-grid ajustes-appearance-grid">
            <Card className="ajustes-accent-card">
              <h3 className="ajustes-card-title">Color de acento</h3>

              <div
                className="accent-preview accent-preview-hero"
                aria-live="polite"
                style={{ '--accent-preview': accentHex } as CSSProperties}
              >
                <span
                  className="accent-preview-swatch"
                  style={{ background: accentHex }}
                />
                <div className="accent-preview-meta">
                  <strong>Vista previa</strong>
                  <span className="mono muted">{accentHex}</span>
                </div>
                <button type="button" className="btn btn-primary btn-sm accent-preview-btn">
                  Botón
                </button>
                <span className="chip chip-active">Activo</span>
              </div>

              <div
                className="accent-presets"
                role="listbox"
                aria-label="Presets de color de acento"
              >
                {ACCENT_PRESETS.map((preset) => {
                  const selected = accentHex === normalizeAccent(preset.value)
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`accent-preset${selected ? ' accent-preset-active' : ''}`}
                      onClick={() => previewAccent(preset.value)}
                      title={preset.label}
                    >
                      <span
                        className="accent-preset-dot"
                        style={{ background: preset.value }}
                        aria-hidden="true"
                      />
                      <span className="accent-preset-label">{preset.label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="accent-custom-row">
                <label className="field-label" htmlFor="custom-accent">
                  Color personalizado
                </label>
                <div className="accent-custom-inputs">
                  <input
                    type="color"
                    className="accent-color-input"
                    value={isValidAccentHex(accent) ? accentHex : DEFAULT_ACCENT}
                    onChange={(e) => previewAccent(e.target.value.toUpperCase())}
                    aria-label="Elegir color con el selector"
                  />
                  <input
                    id="custom-accent"
                    className="input"
                    value={accent}
                    onChange={(e) => previewAccent(e.target.value)}
                    placeholder="#1DB954"
                    spellCheck={false}
                    autoComplete="off"
                  />
                </div>
              </div>

              {contrastRisky ? (
                <ErrorBanner
                  tone="info"
                  message="Este acento puede verse poco contrastado sobre el fondo oscuro o en texto de botones. Prueba un tono más claro o un preset."
                />
              ) : null}
            </Card>

            <Card className="ajustes-currency-card">
              <h3 className="ajustes-card-title">Moneda</h3>
              <label className="field-label" htmlFor="currency-select">
                Formato de importes (sin conversión FX)
              </label>
              <select
                id="currency-select"
                className="select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="field-hint ajustes-currency-hint">
                Solo cambia cómo se muestran los números. No convierte entre divisas.
              </p>
            </Card>
          </div>
        </section>

        <section className="ajustes-section" aria-labelledby="ajustes-dispositivo">
          <div className="ajustes-section-head">
            <h2 id="ajustes-dispositivo" className="ajustes-section-label">
              Dispositivo
            </h2>
            <p className="ajustes-section-lead muted">Atajos iPhone, PWA y gestos táctiles.</p>
          </div>

          <div className="ajustes-section-grid">
            <IosShortcutsPanel />
            <div className="ajustes-stack">
              <Card>
                <h3 className="ajustes-card-title">App instalable (PWA)</h3>
                <p className="field-hint" style={{ margin: 0 }}>
                  En el móvil: «Añadir a pantalla de inicio». Al mantener pulsado el icono puedes usar
                  los atajos de gasto e ingreso. Para el Centro de control, usa la sección de Atajos
                  iPhone.
                </p>
              </Card>

              <Card>
                <h3 className="ajustes-card-title">Pantalla táctil</h3>
                <label className="settings-toggle" htmlFor="zoom-lock-toggle">
                  <span>
                    <span className="settings-toggle-title">Bloquear zoom</span>
                    <span className="field-hint" style={{ display: 'block', marginTop: '0.25rem' }}>
                      Evita zoom con pellizco o doble toque en iPhone/PWA. Útil para no mover la
                      interfaz, pero puede limitar la accesibilidad.
                    </span>
                  </span>
                  <input
                    id="zoom-lock-toggle"
                    type="checkbox"
                    className="switch"
                    role="switch"
                    checked={zoomLock}
                    aria-checked={zoomLock}
                    onChange={(e) => {
                      const next = e.target.checked
                      setZoomLock(next)
                      setZoomLockEnabled(next)
                    }}
                  />
                </label>
              </Card>
            </div>
          </div>
        </section>

        <section className="ajustes-section" aria-labelledby="ajustes-datos">
          <div className="ajustes-section-head">
            <h2 id="ajustes-datos" className="ajustes-section-label">
              Datos y copia
            </h2>
            <p className="ajustes-section-lead muted">Exportar, privacidad y créditos.</p>
          </div>

          <div className="ajustes-section-grid">
            <BackupPanel />
            <div className="ajustes-stack">
              <Card>
                <h3 className="ajustes-card-title">Privacidad</h3>
                <Link to="/privacidad" className="text-link">
                  Cómo tratamos tus datos
                </Link>
              </Card>

              <Card>
                <h3 className="ajustes-card-title">Acerca de</h3>
                <p className="muted" style={{ fontSize: '0.85rem', margin: '0 0 0.65rem' }}>
                  ControlaTusFinanzas — registro personal de ingresos y gastos.
                </p>
                <DeveloperCredit />
              </Card>
            </div>
          </div>
        </section>

        <section className="ajustes-section ajustes-danger-zone" aria-labelledby="ajustes-peligro">
          <div className="ajustes-section-head">
            <h2 id="ajustes-peligro" className="ajustes-section-label">
              Zona de peligro
            </h2>
            <p className="ajustes-section-lead muted">Acciones irreversibles sobre tu cuenta.</p>
          </div>
          <div className="ajustes-danger-panel">
            <DeleteAccountPanel />
          </div>
        </section>

        <ErrorBanner message={error} />
        <ErrorBanner message={message} tone="success" />

        <div className="ajustes-actions">
          <Button block onClick={() => void handleSavePreferences()} disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar preferencias'}
          </Button>

          <Button
            variant="secondary"
            block
            onClick={() => void signOut()}
            disabled={!configured}
            aria-label="Cerrar sesión"
          >
            Cerrar sesión
          </Button>
        </div>
      </div>
    </main>
  )
}
