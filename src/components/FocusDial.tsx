import { CheckCircle2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react'
import type { ChronorStore } from '../state/useChronorStore'
import type { SoundscapeId } from '../types'

interface FocusDialProps {
  store: ChronorStore
}

const PRESETS = [
  { label: '15m Blitz', min: 15 },
  { label: '25m Deep', min: 25 },
  { label: '50m Flow', min: 50 },
]

const SOUNDSCAPES: Array<{ id: SoundscapeId; label: string }> = [
  { id: 'silence', label: 'Silence' },
  { id: 'rain', label: 'Pluie' },
  { id: 'brown', label: 'Bruit brun' },
  { id: 'focus', label: 'Onde 174Hz' },
]

export function FocusDial({ store }: FocusDialProps) {
  const { focus, hourlyStats, state } = store
  const totalSec = Math.max(1, focus.durationMin * 60)
  const elapsedSec = Math.max(0, totalSec - focus.secondsLeft)
  const progress = elapsedSec / totalSec

  const mins = Math.floor(focus.secondsLeft / 60)
  const secs = focus.secondsLeft % 60
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

  const liveValueEur = (elapsedSec / 3600) * hourlyStats.effectiveHourlyEur
  const projectedValueEur = (focus.durationMin / 60) * hourlyStats.effectiveHourlyEur

  const radius = 98
  const circumference = 2 * Math.PI * radius
  const strokeOffset = circumference * (1 - progress)

  // 12 precision horological tick marks around the dial
  const ticks = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx * 30 * Math.PI) / 180
    const rOuter = 112
    const rInner = idx % 3 === 0 ? 104 : 107
    return {
      x1: 120 + rInner * Math.cos(angle),
      y1: 120 + rInner * Math.sin(angle),
      x2: 120 + rOuter * Math.cos(angle),
      y2: 120 + rOuter * Math.sin(angle),
      major: idx % 3 === 0,
    }
  })

  return (
    <section className="panel focus-panel" aria-label="Focus Forge">
      <div className="row-between" style={{ width: '100%' }}>
        <div style={{ textAlign: 'left' }}>
          <h2>Focus Forge</h2>
          <p className="panel-subtitle">Chaque minute produit de la valeur</p>
        </div>
        <span className="tag gold mono">~{projectedValueEur.toFixed(0)} € / bloc</span>
      </div>

      <div className="dial-wrap">
        <svg className="dial-svg" viewBox="0 0 240 240" aria-hidden="true">
          {ticks.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? 'var(--border-strong)' : 'var(--border)'}
              strokeWidth={t.major ? 2 : 1.2}
              strokeLinecap="round"
            />
          ))}
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth="8"
          />
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke={focus.running ? 'var(--brass)' : 'var(--border-strong)'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            style={{ transition: 'stroke-dashoffset 320ms linear, stroke 200ms ease' }}
          />
        </svg>

        <div className="dial-center">
          <div className="dial-time" id="focus-timer-display">
            {formattedClock}
          </div>
          <div className="dial-value-live">
            +{liveValueEur.toFixed(2)} € générés
          </div>
          <div className="dial-caption" title={focus.linkedTaskTitle ?? 'Session libre'}>
            {focus.linkedTaskTitle ?? 'Session libre'}
          </div>
        </div>
      </div>

      <div className="focus-presets">
        {PRESETS.map((p) => (
          <button
            key={p.min}
            type="button"
            className={`btn btn-sm ${focus.durationMin === p.min ? 'btn-brass' : ''}`}
            onClick={() => store.resetFocus(p.min)}
            disabled={focus.running}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="row" style={{ width: '100%' }}>
        {!focus.running ? (
          <button
            type="button"
            id="focus-start-btn"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => store.startFocus()}
          >
            <Play size={16} />
            {elapsedSec > 0 ? 'Reprendre' : 'Démarrer le Focus'}
          </button>
        ) : (
          <button
            type="button"
            id="focus-pause-btn"
            className="btn btn-brass"
            style={{ flex: 1 }}
            onClick={store.pauseFocus}
          >
            <Pause size={16} />
            Pause
          </button>
        )}

        {elapsedSec >= 60 && (
          <button
            type="button"
            id="focus-finish-early-btn"
            className="btn btn-emerald"
            title="Valider et encaisser ce bloc maintenant"
            onClick={store.finishFocusEarly}
          >
            <CheckCircle2 size={16} />
            Valider
          </button>
        )}

        <button
          type="button"
          id="focus-reset-btn"
          className="btn btn-icon"
          title="Réinitialiser le cadran"
          aria-label="Réinitialiser le cadran"
          onClick={() => store.resetFocus()}
        >
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="soundscape-box">
        <div className="row-between">
          <span className="row" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
            <Volume2 size={14} />
            Ambiance sonore (Web Audio)
          </span>
          <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            {Math.round(state.settings.soundVolume * 100)} %
          </span>
        </div>
        <div className="soundscape-pills">
          {SOUNDSCAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`sound-pill ${state.settings.soundscape === s.id ? 'active' : ''}`}
              onClick={() => store.setSoundscape(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {state.settings.soundscape !== 'silence' && (
          <input
            type="range"
            min="0.05"
            max="0.55"
            step="0.02"
            aria-label="Volume de l'ambiance sonore"
            className="range-input"
            value={state.settings.soundVolume}
            onChange={(e) => store.setSoundVolume(Number(e.target.value))}
          />
        )}
      </div>
    </section>
  )
}
