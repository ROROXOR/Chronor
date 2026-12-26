import { useState } from 'react'
import { getTodayDateKey } from '../engine/rpg'
import type { DailyCheckin, FocusSession } from '../types'

interface HeatmapChartProps {
  checkins: DailyCheckin[]
  focusSessions: FocusSession[]
}

export function HeatmapChart({ checkins, focusSessions }: HeatmapChartProps) {
  const [anchorDate] = useState(() => new Date())
  const scoreByDate = new Map<string, { score: number; label: string }>()

  for (const c of checkins) {
    const prev = scoreByDate.get(c.dateKey) ?? { score: 0, label: '' }
    const pts = Math.max(1, c.tasksCompleted) + Math.round(c.focusMinutes / 25) + (c.mood >= 4 ? 1 : 0)
    scoreByDate.set(c.dateKey, {
      score: prev.score + pts,
      label: `${c.focusMinutes}m focus · ${c.tasksCompleted} tâches · humeur ${c.mood}/5`,
    })
  }

  for (const s of focusSessions) {
    const prev = scoreByDate.get(s.dateKey) ?? { score: 0, label: '' }
    scoreByDate.set(s.dateKey, {
      score: prev.score + Math.max(1, Math.round(s.minutes / 20)),
      label: prev.label || `${s.minutes} min de Focus Forge`,
    })
  }

  // Build 12 weeks (84 days) ending today
  const days: Array<{ key: string; level: number; tooltip: string }> = []
  for (let i = 83; i >= 0; i--) {
    const d = new Date(anchorDate)
    d.setDate(anchorDate.getDate() - i)
    const key = getTodayDateKey(d)
    const info = scoreByDate.get(key)
    const score = info?.score ?? 0
    const level = score === 0 ? 0 : score <= 2 ? 1 : score <= 4 ? 2 : score <= 7 ? 3 : 4
    days.push({
      key,
      level,
      tooltip: info ? `${key} — ${info.label}` : `${key} — aucune activité enregistrée`,
    })
  }

  const weeks = Array.from({ length: 12 }, (_, w) => days.slice(w * 7, w * 7 + 7))
  const activeDays = days.filter((d) => d.level > 0).length

  return (
    <div className="stack-sm">
      <div className="row-between">
        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
          Élan des 12 dernières semaines
        </span>
        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--brass-ink)' }}>
          {activeDays} jours actifs
        </span>
      </div>

      <div className="heatmap-grid" role="img" aria-label={`Heatmap d'activité : ${activeDays} jours actifs sur 84`}>
        {weeks.map((week, wIdx) => (
          <div key={wIdx} className="heatmap-col">
            {week.map((day) => (
              <div
                key={day.key}
                className={`heat-cell ${day.level > 0 ? `l${day.level}` : ''}`}
                title={day.tooltip}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="row-between" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
        <span>Il y a 12 semaines</span>
        <span className="row" style={{ gap: 4 }}>
          <span>Calme</span>
          <span className="heat-cell" style={{ width: 10, height: 10 }} />
          <span className="heat-cell l1" style={{ width: 10, height: 10 }} />
          <span className="heat-cell l2" style={{ width: 10, height: 10 }} />
          <span className="heat-cell l3" style={{ width: 10, height: 10 }} />
          <span className="heat-cell l4" style={{ width: 10, height: 10 }} />
          <span>Intense</span>
        </span>
        <span>Aujourd’hui</span>
      </div>
    </div>
  )
}
