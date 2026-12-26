import {
  Battery,
  Check,
  Crown,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Waves,
  Zap,
} from 'lucide-react'
import { useState } from 'react'
import { FocusDial } from '../components/FocusDial'
import { HeatmapChart } from '../components/HeatmapChart'
import { getTodayDateKey, taskReward } from '../engine/rpg'
import type { ChronorStore } from '../state/useChronorStore'
import type { EnergyMode, NavTab, TaskCategory, TaskTier } from '../types'

interface TodayViewProps {
  store: ChronorStore
  onNavigate: (tab: NavTab) => void
}

const ENERGY_OPTIONS: Array<{
  id: EnergyMode
  label: string
  hint: string
  targetFocusMin: number
  icon: typeof Zap
}> = [
  { id: 'turbo', label: 'Mode Turbo', hint: 'Objectif 90 min Focus · Bonus +20 % Écus', targetFocusMin: 90, icon: Zap },
  { id: 'cruise', label: 'Croisière', hint: 'Objectif 50 min Focus · Rythme durable', targetFocusMin: 50, icon: Waves },
  { id: 'eco', label: 'Économie', hint: 'Objectif 25 min Focus · Protège ton énergie', targetFocusMin: 25, icon: Battery },
]

const TIER_META: Record<TaskTier, { label: string; cap: number; badge: string }> = {
  royal: { label: '1 · Quête Royale (Le levier n°1)', cap: 1, badge: '+90 Écus' },
  key: { label: '3 · Missions Clés', cap: 3, badge: '+40 Écus' },
  blitz: { label: '5 · Actions Express (< 15 min)', cap: 5, badge: '+15 Écus' },
}

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  temps: 'Temps',
  cash: 'Cash',
  perso: 'Perso',
  fun: 'Fun',
}

export function TodayView({ store, onNavigate }: TodayViewProps) {
  const { state, hourlyStats } = store
  const todayKey = getTodayDateKey()
  const todayTasks = state.tasks.filter((t) => t.dateKey === todayKey || !t.done)
  const todayFocusSessions = state.focusSessions.filter((s) => s.dateKey === todayKey)
  const todayFocusMin = todayFocusSessions.reduce((sum, s) => sum + s.minutes, 0)
  const todayValueEur = todayFocusSessions.reduce((sum, s) => sum + s.valueCreatedEur, 0)
  const doneCount = todayTasks.filter((t) => t.done).length
  const energyMeta = ENERGY_OPTIONS.find((e) => e.id === state.energyToday) ?? ENERGY_OPTIONS[1]

  // Quick-add form
  const [title, setTitle] = useState('')
  const [tier, setTier] = useState<TaskTier>('key')
  const [category, setCategory] = useState<TaskCategory>('temps')
  const [estimatedMin, setEstimatedMin] = useState(25)
  const [potentialEur, setPotentialEur] = useState('')

  // Evening check-in
  const existingCheckin = state.checkins.find((c) => c.dateKey === todayKey)
  const [mood, setMood] = useState<1 | 2 | 3 | 4 | 5>(existingCheckin?.mood ?? 4)
  const [winNote, setWinNote] = useState(existingCheckin?.winNote ?? '')

  const [dateFormatted] = useState(() =>
    new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date())
  )

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    store.addTask({
      title,
      tier,
      category,
      estimatedMin,
      potentialEur: potentialEur ? Number(potentialEur) : undefined,
    })
    setTitle('')
    setPotentialEur('')
  }

  return (
    <div className="stack" style={{ gap: 22 }}>
      {!store.user && (
        <div className="demo-strip" role="note">
          <span>
            <strong>Aperçu interactif</strong> — Connecte-toi avec Google pour enregistrer tes missions, flips et récompenses sur tous tes appareils.
          </span>
          <button
            type="button"
            id="today-signin-btn"
            className="btn btn-sm btn-primary"
            onClick={() => void store.signInWithGoogle()}
          >
            Se connecter avec Google
          </button>
        </div>
      )}

      <header className="page-header">
        <div>
          <div className="page-eyebrow">{dateFormatted}</div>
          <h1>Le Cadran du Jour</h1>
          <p className="page-lead">
            Une Quête Royale, quelques blocs de Focus sonore et zéro dispersion. Ton repère actuel :{' '}
            <strong className="mono" style={{ whiteSpace: 'nowrap' }}>
              {hourlyStats.effectiveHourlyEur}&nbsp;€/h
            </strong>
            .
          </p>
        </div>

        <div className="segmented" role="group" aria-label="Niveau d'énergie du jour">
          {ENERGY_OPTIONS.map((opt) => {
            const Icon = opt.icon
            return (
              <button
                key={opt.id}
                type="button"
                className={`segmented-btn ${state.energyToday === opt.id ? 'active' : ''}`}
                onClick={() => store.setEnergyMode(opt.id)}
                title={opt.hint}
              >
                <span className="row" style={{ gap: 5 }}>
                  <Icon size={14} />
                  {opt.label}
                </span>
              </button>
            )
          })}
        </div>
      </header>

      <div className="grid-4">
        <div className="stat-tile">
          <span className="stat-label">Focus aujourd’hui</span>
          <span className="stat-value brass">
            {todayFocusMin} <span style={{ fontSize: '0.88rem' }}>/ {energyMeta.targetFocusMin}m</span>
          </span>
          <span className="stat-hint">{energyMeta.label}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Valeur temps créée</span>
          <span className="stat-value emerald">{todayValueEur.toFixed(0)} €</span>
          <span className="stat-hint">Base {hourlyStats.effectiveHourlyEur} €/h</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Missions validées</span>
          <span className="stat-value">
            {doneCount}/{todayTasks.length}
          </span>
          <span className="stat-hint">Plan tactique 1-3-5</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Série en cours</span>
          <span className="stat-value">
            <span className="row" style={{ gap: 6 }}>
              <Flame size={19} style={{ color: 'var(--terracotta)' }} />
              {state.rpg.streakDays} j
            </span>
          </span>
          <span className="stat-hint">{state.rpg.ecus} Écus disponibles</span>
        </div>
      </div>

      <div className="grid-today">
        <FocusDial store={store} />

        <section className="panel" aria-label="Plan tactique 1-3-5">
          <div className="panel-header">
            <div>
              <h2>Plan Tactique 1-3-5</h2>
              <p className="panel-subtitle">
                Clique sur Lecture pour lier une mission au Focus Forge, ou coche-la pour encaisser tes Écus.
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('arena')}>
              <Sparkles size={14} />
              Pause 3 min
            </button>
          </div>

          <form onSubmit={handleAddTask} className="stack-sm" style={{ marginBottom: 20 }}>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="new-task-title"
                className="input"
                placeholder="Ajouter une Quête Royale, mission clé ou action rapide..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button type="submit" id="add-task-btn" className="btn btn-primary">
                <Plus size={16} />
                Ajouter
              </button>
            </div>
            <div className="row-wrap" style={{ gap: 8 }}>
              <select
                aria-label="Priorité 1-3-5"
                className="select"
                style={{ width: 'auto', minWidth: 148 }}
                value={tier}
                onChange={(e) => setTier(e.target.value as TaskTier)}
              >
                <option value="royal">1 · Quête Royale</option>
                <option value="key">3 · Mission Clé</option>
                <option value="blitz">5 · Action Express</option>
              </select>
              <select
                aria-label="Catégorie"
                className="select"
                style={{ width: 'auto', minWidth: 112 }}
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
              >
                <option value="temps">Temps</option>
                <option value="cash">Cash</option>
                <option value="perso">Perso</option>
                <option value="fun">Fun</option>
              </select>
              <input
                type="number"
                min={5}
                max={240}
                step={5}
                aria-label="Durée estimée en minutes"
                className="input mono"
                style={{ width: 96 }}
                value={estimatedMin}
                onChange={(e) => setEstimatedMin(Number(e.target.value))}
                title="Durée estimée (minutes)"
              />
              <input
                type="number"
                min={0}
                step={5}
                placeholder="Gain € (opt.)"
                aria-label="Impact financier estimé en euros"
                className="input mono"
                style={{ width: 148 }}
                value={potentialEur}
                onChange={(e) => setPotentialEur(e.target.value)}
              />
            </div>
          </form>

          {(['royal', 'key', 'blitz'] as TaskTier[]).map((tierKey) => {
            const items = todayTasks.filter((t) => t.tier === tierKey)
            const meta = TIER_META[tierKey]
            return (
              <div key={tierKey} className="tier-section">
                <div className="tier-heading">
                  <span className="row" style={{ gap: 6 }}>
                    {tierKey === 'royal' && <Crown size={14} style={{ color: 'var(--brass)' }} />}
                    {meta.label}
                  </span>
                  <span className="mono">{meta.badge}</span>
                </div>

                {items.length === 0 ? (
                  <div className="empty-state" style={{ padding: '14px 12px' }}>
                    Aucun élément ici — garde ton énergie pour l’essentiel.
                  </div>
                ) : (
                  items.map((task) => {
                    const rw = taskReward(task.tier)
                    return (
                      <div
                        key={task.id}
                        className={`task-row ${task.tier === 'royal' ? 'royal' : ''} ${task.done ? 'done' : ''}`}
                      >
                        <div className="task-main">
                          <button
                            type="button"
                            className={`task-check ${task.done ? 'checked' : ''}`}
                            aria-label={task.done ? `Rouvrir ${task.title}` : `Valider ${task.title}`}
                            onClick={() => store.toggleTaskDone(task.id)}
                          >
                            {task.done && <Check size={14} strokeWidth={3} />}
                          </button>
                          <div style={{ minWidth: 0 }}>
                            <div className="task-title">{task.title}</div>
                            <div className="task-meta">
                              <span className={`tag ${task.category === 'cash' ? 'emerald' : ''}`}>
                                {CATEGORY_LABELS[task.category]}
                              </span>
                              <span className="mono">{task.estimatedMin} min</span>
                              {task.potentialEur && (
                                <span className="tag emerald mono">+{task.potentialEur} €</span>
                              )}
                              <span className="mono" style={{ color: 'var(--brass-ink)' }}>
                                +{rw.ecus} Écus
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="task-actions">
                          {!task.done && (
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              title="Lancer Focus Forge sur cette mission"
                              onClick={() => store.startFocus(Math.min(60, Math.max(10, task.estimatedMin)), task.id, task.title)}
                            >
                              <Play size={14} />
                              Focus
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            aria-label={`Supprimer ${task.title}`}
                            onClick={() => store.deleteTask(task.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )
          })}
        </section>
      </div>

      <div className="grid-2">
        <section className="panel" aria-label="Bilan rapide du soir">
          <div className="panel-header">
            <div>
              <h2>Rituel du Soir (60 secondes)</h2>
              <p className="panel-subtitle">
                Note une victoire concrète avant de fermer la journée (+35 Écus).
              </p>
            </div>
            {existingCheckin && <span className="tag emerald">Fait aujourd’hui</span>}
          </div>

          <div className="stack">
            <div className="field">
              <label>Ressenti de la journée</label>
              <div className="row-wrap">
                {([1, 2, 3, 4, 5] as const).map((score) => (
                  <button
                    key={score}
                    type="button"
                    className={`btn btn-sm ${mood === score ? 'btn-brass' : ''}`}
                    onClick={() => setMood(score)}
                  >
                    {score === 1
                      ? '1 · Dur'
                      : score === 2
                        ? '2 · Moyen'
                        : score === 3
                          ? '3 · Solide'
                          : score === 4
                            ? '4 · Très bon'
                            : '5 · En or'}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="evening-win-input">Ma plus belle fierté ou avancée du jour</label>
              <input
                id="evening-win-input"
                className="input"
                placeholder="Ex: J'ai bouclé ma Quête Royale avant midi et vendu mon lot sur Vinted..."
                value={winNote}
                onChange={(e) => setWinNote(e.target.value)}
              />
            </div>

            <div className="row-between">
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Alimente automatiquement ta heatmap et ton journal.
              </span>
              <button
                type="button"
                id="save-checkin-btn"
                className="btn btn-primary"
                onClick={() => store.saveEveningCheckin(mood, winNote)}
              >
                Consigner le bilan
              </button>
            </div>
          </div>
        </section>

        <section className="panel" aria-label="Heatmap d'activité">
          <div className="panel-header">
            <div>
              <h2>Constance & Élan</h2>
              <p className="panel-subtitle">
                Chaque carré doré représente une journée où tu as fait avancer ton temps ou ton cash.
              </p>
            </div>
          </div>
          <HeatmapChart checkins={state.checkins} focusSessions={state.focusSessions} />
        </section>
      </div>
    </div>
  )
}
