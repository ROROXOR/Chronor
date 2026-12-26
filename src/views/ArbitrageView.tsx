import { Clock, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  evaluatePurchaseCost,
  evaluateTimeWorth,
  formatHoursHuman,
  type TaskEnjoyment,
} from '../engine/arbitrage'
import type { ChronorStore } from '../state/useChronorStore'

interface ArbitrageViewProps {
  store: ChronorStore
}

const TIME_SCENARIOS = [
  { label: 'Annonce Vinted (20m → 45 €)', min: 20, eur: 45, joy: 'neutre' as TaskEnjoyment },
  { label: 'Détour promo (45m → 8 €)', min: 45, eur: 8, joy: 'corvee' as TaskEnjoyment },
  { label: 'Renégocier box (20m → 150 €)', min: 20, eur: 150, joy: 'neutre' as TaskEnjoyment },
  { label: 'Cuisiner maison (35m → 22 €)', min: 35, eur: 22, joy: 'plaisir' as TaskEnjoyment },
]

export function ArbitrageView({ store }: ArbitrageViewProps) {
  const { state, hourlyStats } = store
  const profile = state.hourlyProfile

  // Test 1: Worth my time?
  const [taskMinutes, setTaskMinutes] = useState(40)
  const [taskEuros, setTaskEuros] = useState(35)
  const [enjoyment, setEnjoyment] = useState<TaskEnjoyment>('neutre')

  // Test 2: Purchase life cost
  const [itemLabel, setItemLabel] = useState('Gadget / Sneaker coup de tête')
  const [purchasePrice, setPurchasePrice] = useState(180)
  const [expectedUseHours, setExpectedUseHours] = useState(30)

  const worthVerdict = useMemo(
    () => evaluateTimeWorth(taskMinutes, taskEuros, enjoyment, hourlyStats.effectiveHourlyEur),
    [enjoyment, hourlyStats.effectiveHourlyEur, taskEuros, taskMinutes]
  )

  const purchaseEval = useMemo(
    () => evaluatePurchaseCost(purchasePrice, expectedUseHours, hourlyStats.effectiveHourlyEur, 7),
    [expectedUseHours, hourlyStats.effectiveHourlyEur, purchasePrice]
  )

  const gaugePct = Math.min(100, Math.round((worthVerdict.impliedHourlyEur / (hourlyStats.effectiveHourlyEur * 2)) * 100))

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Boussole de Décision</div>
          <h1>Arbitre Temps ↔ Argent</h1>
          <p className="page-lead">
            Convertis n’importe quelle corvée ou envie d’achat en vraies heures de vie pour décider en 10 secondes.
          </p>
        </div>
        <div className="metric-chip gold mono">
          <Clock size={15} />
          1 heure = {hourlyStats.effectiveHourlyEur} € · 1 min = {hourlyStats.minuteValueEur.toFixed(2)} €
        </div>
      </header>

      <section className="panel" aria-label="Calibration du taux horaire réel">
        <div className="panel-header">
          <div>
            <h2>1. Calibrer ta vraie valeur horaire</h2>
            <p className="panel-subtitle">
              Inclut tes trajets et temps cachés, ou définis ton taux cible personnel pour toute l’application.
            </p>
          </div>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${profile.useCalculatedRate ? 'active' : ''}`}
              onClick={() => store.updateHourlyProfile({ useCalculatedRate: true })}
            >
              Calculé ({hourlyStats.calculatedHourlyEur} €/h)
            </button>
            <button
              type="button"
              className={`segmented-btn ${!profile.useCalculatedRate ? 'active' : ''}`}
              onClick={() => store.updateHourlyProfile({ useCalculatedRate: false })}
            >
              Cible ({profile.targetHourlyRate} €/h)
            </button>
          </div>
        </div>

        <div className="grid-4">
          <div className="field">
            <label htmlFor="prof-net">Revenu net mensuel (€)</label>
            <input
              id="prof-net"
              type="number"
              min={0}
              step={100}
              className="input mono"
              value={profile.monthlyNetIncome}
              onChange={(e) => store.updateHourlyProfile({ monthlyNetIncome: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="prof-side">Revenus annexes / mois (€)</label>
            <input
              id="prof-side"
              type="number"
              min={0}
              step={25}
              className="input mono"
              value={profile.monthlySideIncome}
              onChange={(e) => store.updateHourlyProfile({ monthlySideIncome: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="prof-hours">Heures travail + trajets / sem</label>
            <input
              id="prof-hours"
              type="number"
              min={1}
              max={90}
              className="input mono"
              value={profile.weeklyWorkHours + profile.weeklyCommuteAdminHours}
              onChange={(e) =>
                store.updateHourlyProfile({
                  weeklyWorkHours: Math.max(1, Number(e.target.value) - profile.weeklyCommuteAdminHours),
                })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="prof-target">Taux horaire cible (€/h)</label>
            <input
              id="prof-target"
              type="number"
              min={5}
              max={300}
              step={5}
              className="input mono"
              value={profile.targetHourlyRate}
              onChange={(e) =>
                store.updateHourlyProfile({ targetHourlyRate: Number(e.target.value), useCalculatedRate: false })
              }
            />
          </div>
        </div>
      </section>

      <div className="grid-2">
        {/* TEST 1: Worth my time? */}
        <section className="panel" aria-label="Test Est-ce que ça vaut mon temps">
          <div className="panel-header">
            <div>
              <h2>2. « Est-ce que ça vaut mon temps ? »</h2>
              <p className="panel-subtitle">Compare le gain réel d’une action à ton taux horaire.</p>
            </div>
          </div>

          <div className="row-wrap" style={{ marginBottom: 14, gap: 6 }}>
            {TIME_SCENARIOS.map((sc) => (
              <button
                key={sc.label}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setTaskMinutes(sc.min)
                  setTaskEuros(sc.eur)
                  setEnjoyment(sc.joy)
                }}
              >
                {sc.label}
              </button>
            ))}
          </div>

          <div className="stack">
            <div className="grid-2">
              <div className="field">
                <label htmlFor="arb-minutes">Temps requis (minutes)</label>
                <input
                  id="arb-minutes"
                  type="number"
                  min={1}
                  max={600}
                  className="input mono"
                  value={taskMinutes}
                  onChange={(e) => setTaskMinutes(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="arb-euros">Économie ou gain (€)</label>
                <input
                  id="arb-euros"
                  type="number"
                  min={0}
                  step={5}
                  className="input mono"
                  value={taskEuros}
                  onChange={(e) => setTaskEuros(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="field">
              <label>Plaisir à faire cette action</label>
              <div className="segmented" style={{ width: 'fit-content' }}>
                {(
                  [
                    { id: 'plaisir', label: 'J’aime bien' },
                    { id: 'neutre', label: 'Neutre' },
                    { id: 'corvee', label: 'Corvée' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`segmented-btn ${enjoyment === item.id ? 'active' : ''}`}
                    onClick={() => setEnjoyment(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={`verdict-box ${worthVerdict.verdict}`} id="time-worth-verdict">
            <div className="row-between">
              <span className="verdict-title">{worthVerdict.headline}</span>
              <span className="mono" style={{ fontWeight: 700, fontSize: '1.15rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {worthVerdict.impliedHourlyEur}&nbsp;€/h
              </span>
            </div>
            <div className="meter-track" style={{ background: 'rgba(0,0,0,0.08)' }}>
              <div
                className={`meter-fill ${
                  worthVerdict.verdict === 'fonce'
                    ? 'emerald'
                    : worthVerdict.verdict === 'delegue'
                      ? 'terracotta'
                      : ''
                }`}
                style={{ width: `${gaugePct}%` }}
              />
            </div>
            <p style={{ fontSize: '0.88rem' }}>{worthVerdict.advice}</p>
            <div className="row-between" style={{ fontSize: '0.78rem', opacity: 0.85 }}>
              <span>Coût d’opportunité : {worthVerdict.timeOpportunityCostEur} €</span>
              <span>Ratio : {worthVerdict.ratioToRate}× ton taux horaire</span>
            </div>
          </div>
        </section>

        {/* TEST 2: Life-hours cost of a purchase */}
        <section className="panel" aria-label="Test Coût en heures de vie">
          <div className="panel-header">
            <div>
              <h2>3. Coût réel en Heures de Vie</h2>
              <p className="panel-subtitle">
                L’antidote radical aux achats impulsifs. Résister crédite ton Coffre + des Écus.
              </p>
            </div>
          </div>

          <div className="stack">
            <div className="field">
              <label htmlFor="buy-label">Objet ou dépense envisagée</label>
              <input
                id="buy-label"
                className="input"
                value={itemLabel}
                onChange={(e) => setItemLabel(e.target.value)}
              />
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="buy-price">Prix affiché (€)</label>
                <input
                  id="buy-price"
                  type="number"
                  min={1}
                  step={10}
                  className="input mono"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="buy-hours">Heures de plaisir / usage estimées</label>
                <input
                  id="buy-hours"
                  type="number"
                  min={1}
                  step={5}
                  className="input mono"
                  value={expectedUseHours}
                  onChange={(e) => setExpectedUseHours(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          <div className={`verdict-box ${purchaseEval.verdict}`} id="purchase-verdict">
            <div className="row-between">
              <span className="verdict-title">
                {formatHoursHuman(purchaseEval.hoursOfLife)} de ta vie
              </span>
              <span className="mono" style={{ fontWeight: 700 }}>
                ≈ {purchaseEval.workDaysOfLife} j ouvrés
              </span>
            </div>
            <p style={{ fontSize: '0.88rem' }}>{purchaseEval.verdictLabel}</p>

            <div className="grid-2" style={{ gap: 10 }}>
              <div className="stat-tile" style={{ padding: '10px 12px' }}>
                <span className="stat-label">Coût par heure d’usage</span>
                <span className="stat-value" style={{ fontSize: '1.1rem' }}>
                  {purchaseEval.costPerUseHourEur !== null ? `${purchaseEval.costPerUseHourEur} €/h` : '—'}
                </span>
              </div>
              <div className="stat-tile" style={{ padding: '10px 12px' }}>
                <span className="stat-label">
                  <span className="row" style={{ gap: 4 }}>
                    <TrendingUp size={12} /> Investi 10 ans (7 %)
                  </span>
                </span>
                <span className="stat-value emerald" style={{ fontSize: '1.1rem' }}>
                  {purchaseEval.futureValue10YearsEur} €
                </span>
              </div>
            </div>

            <div className="row-between" style={{ marginTop: 4 }}>
              <span style={{ fontSize: '0.78rem' }}>
                Total déjà sauvé : <strong className="mono">{state.impulseSavedTotalEur} €</strong>
              </span>
              <button
                type="button"
                id="resist-impulse-btn"
                className="btn btn-emerald btn-sm"
                onClick={() => store.recordImpulseResist(itemLabel, purchasePrice)}
              >
                <ShieldCheck size={15} />
                J’ai résisté ! (+{purchasePrice} € sauvés)
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 10 }}>
            <Sparkles size={18} style={{ color: 'var(--brass)' }} />
            <div>
              <h3>Règle d’or Chronor</h3>
              <p className="panel-subtitle">
                Économise férocement sur ce qui ne t’apporte ni temps ni joie — dépense sans remords dans ta Boutique sur ce qui te fait vibrer.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
