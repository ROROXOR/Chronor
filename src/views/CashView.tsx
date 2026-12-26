import {
  ArrowRight,
  Award,
  Download,
  Lightbulb,
  Plus,
  Scissors,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ProjectionChart } from '../components/ProjectionChart'
import { CASH_IDEAS_CATALOG, PLATFORM_RULES } from '../data/catalogs'
import {
  buildCompoundProjection,
  computeCashSummary,
  computeDealMetrics,
  computeLeakImpact,
  dealsToCsv,
} from '../engine/finance'
import type { ChronorStore } from '../state/useChronorStore'
import type { DealStage, PlatformId } from '../types'

interface CashViewProps {
  store: ChronorStore
}

type CashSubTab = 'flips' | 'leaks' | 'goals' | 'ideas'

const STAGE_LABELS: Record<DealStage, string> = {
  radar: 'Radar',
  stock: 'En stock / cours',
  listed: 'En vente',
  sold: 'Encaissé',
}

export function CashView({ store }: CashViewProps) {
  const { state, hourlyStats } = store
  const [subTab, setSubTab] = useState<CashSubTab>('flips')

  // Deal creator form
  const [dealTitle, setDealTitle] = useState('')
  const [dealCategory, setDealCategory] = useState('Collectibles')
  const [platform, setPlatform] = useState<PlatformId>('vinted')
  const [stage, setStage] = useState<DealStage>('listed')
  const [buyPrice, setBuyPrice] = useState(60)
  const [sellPrice, setSellPrice] = useState(115)
  const [shippingCost, setShippingCost] = useState(0)
  const [otherFees, setOtherFees] = useState(0)
  const [timeSpentMin, setTimeSpentMin] = useState(30)

  // Leak form
  const [leakName, setLeakName] = useState('')
  const [leakCategory, setLeakCategory] = useState('Abonnement')
  const [leakCost, setLeakCost] = useState(14.99)

  // Goal form
  const [goalTitle, setGoalTitle] = useState('')
  const [goalTarget, setGoalTarget] = useState(1000)
  const [goalHorizon, setGoalHorizon] = useState('12 mois')

  // Projection sliders
  const [projStart, setProjStart] = useState(500)
  const [projMonthly, setProjMonthly] = useState(200)
  const [projYield, setProjYield] = useState(7)
  const [projYears, setProjYears] = useState(10)

  // Ideas filter
  const [ideaFilter, setIdeaFilter] = useState<string>('Toutes')

  const summary = useMemo(
    () => computeCashSummary(state.deals, state.leaks, hourlyStats.effectiveHourlyEur),
    [hourlyStats.effectiveHourlyEur, state.deals, state.leaks]
  )

  const livePreview = useMemo(
    () =>
      computeDealMetrics(
        { platform, buyPrice, sellPrice, shippingCost, otherFees, timeSpentMin },
        hourlyStats.effectiveHourlyEur
      ),
    [buyPrice, hourlyStats.effectiveHourlyEur, otherFees, platform, sellPrice, shippingCost, timeSpentMin]
  )

  const projectionPoints = useMemo(
    () => buildCompoundProjection(projStart, projMonthly, projYield, projYears),
    [projMonthly, projStart, projYears, projYield]
  )

  const handleExportCsv = () => {
    const csv = dealsToCsv(state.deals, hourlyStats.effectiveHourlyEur)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chronor-deals-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleAddDeal = (e: React.FormEvent) => {
    e.preventDefault()
    if (!dealTitle.trim()) return
    store.addDeal({
      title: dealTitle.trim(),
      category: dealCategory,
      platform,
      stage,
      buyPrice,
      sellPrice,
      shippingCost,
      otherFees,
      timeSpentMin,
      notes: '',
    })
    setDealTitle('')
  }

  const handleAddLeak = (e: React.FormEvent) => {
    e.preventDefault()
    if (!leakName.trim() || leakCost <= 0) return
    store.addLeak({
      name: leakName.trim(),
      category: leakCategory,
      monthlyCost: leakCost,
      frequencyLabel: 'Mensuel',
    })
    setLeakName('')
  }

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault()
    if (!goalTitle.trim() || goalTarget <= 0) return
    store.addGoal({
      title: goalTitle.trim(),
      targetEur: goalTarget,
      savedEur: 0,
      horizonLabel: goalHorizon,
    })
    setGoalTitle('')
  }

  const filteredIdeas =
    ideaFilter === 'Toutes'
      ? CASH_IDEAS_CATALOG
      : CASH_IDEAS_CATALOG.filter((i) => i.category === ideaFilter)

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Gagner & Optimiser</div>
          <h1>L’Atelier Cash</h1>
          <p className="page-lead">
            Mesure tes vraies marges nettes après commissions, coupe tes dépenses fantômes et projette tes gains composés.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Sections de l'Atelier Cash">
          {(
            [
              { id: 'flips', label: 'Flips & Side-Hustles' },
              { id: 'leaks', label: 'Fuites & Abos' },
              { id: 'goals', label: 'Objectifs & Projection' },
              { id: 'ideas', label: 'Idées Cash' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              className={`segmented-btn ${subTab === tab.id ? 'active' : ''}`}
              onClick={() => setSubTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid-4">
        <div className="stat-tile">
          <span className="stat-label">Bénéfice net encaissé</span>
          <span className="stat-value emerald">+{summary.realizedProfitEur.toLocaleString('fr-FR')} €</span>
          <span className="stat-hint">{summary.soldCount} deal(s) clôturé(s)</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Pipeline en cours</span>
          <span className="stat-value brass">+{summary.pipelinePotentialProfitEur.toLocaleString('fr-FR')} €</span>
          <span className="stat-hint">Marge potentielle nette</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Rendement horaire Flips</span>
          <span className="stat-value">
            {summary.averageSoldHourlyEur > 0 ? `${summary.averageSoldHourlyEur} €/h` : '—'}
          </span>
          <span className="stat-hint">Repère : {hourlyStats.effectiveHourlyEur} €/h</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Fuites sauvées / an</span>
          <span className="stat-value emerald">+{summary.savedLeaksAnnualEur.toLocaleString('fr-FR')} €</span>
          <span className="stat-hint">{summary.activeLeaksMonthlyEur} €/mois encore actifs</span>
        </div>
      </div>

      {/* TAB 1: FLIPS & SIDE-HUSTLES */}
      {subTab === 'flips' && (
        <div className="stack" style={{ gap: 20 }}>
          <section className="panel" aria-label="Calculateur et ajout d'opportunité">
            <div className="panel-header">
              <div>
                <h2>Studio Marge & ROI Horaire</h2>
                <p className="panel-subtitle">
                  Simule une vente, un flip ou une mission freelance avec les vraies commissions françaises.
                </p>
              </div>
              {livePreview.isGoldenDeal && (
                <span className="tag emerald">
                  <Award size={14} /> Pépite (&gt; {hourlyStats.effectiveHourlyEur} €/h)
                </span>
              )}
            </div>

            <form onSubmit={handleAddDeal} className="stack">
              <div className="grid-3">
                <div className="field">
                  <label htmlFor="deal-title">Nom de l’opportunité / objet</label>
                  <input
                    id="deal-title"
                    className="input"
                    placeholder="Ex: Lot cartes Pokémon, Sneakers, Mission site..."
                    value={dealTitle}
                    onChange={(e) => setDealTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deal-platform">Plateforme / Régime</label>
                  <select
                    id="deal-platform"
                    className="select"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as PlatformId)}
                  >
                    {Object.values(PLATFORM_RULES).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.ratePct}%{r.fixedEur > 0 ? ` + ${r.fixedEur}€` : ''})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="deal-stage">Étape du pipeline</label>
                  <select
                    id="deal-stage"
                    className="select"
                    value={stage}
                    onChange={(e) => setStage(e.target.value as DealStage)}
                  >
                    <option value="radar">Radar (repéré)</option>
                    <option value="stock">En stock / en cours</option>
                    <option value="listed">En vente</option>
                    <option value="sold">Encaissé (+Écus & XP)</option>
                  </select>
                </div>
              </div>

              <div className="grid-4">
                <div className="field">
                  <label htmlFor="deal-buy">Prix d’achat (€)</label>
                  <input
                    id="deal-buy"
                    type="number"
                    min={0}
                    step={1}
                    className="input mono"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deal-sell">Prix de vente (€)</label>
                  <input
                    id="deal-sell"
                    type="number"
                    min={0}
                    step={1}
                    className="input mono"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deal-ship">Port & frais annexes (€)</label>
                  <input
                    id="deal-ship"
                    type="number"
                    min={0}
                    step={0.5}
                    className="input mono"
                    value={shippingCost + otherFees}
                    onChange={(e) => {
                      setShippingCost(Number(e.target.value))
                      setOtherFees(0)
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deal-time">Temps passé total (min)</label>
                  <input
                    id="deal-time"
                    type="number"
                    min={5}
                    step={5}
                    className="input mono"
                    value={timeSpentMin}
                    onChange={(e) => setTimeSpentMin(Number(e.target.value))}
                  />
                </div>
              </div>

              <div
                className="row-between"
                style={{
                  flexWrap: 'wrap',
                  padding: '13px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="row-wrap" style={{ gap: 18 }}>
                  <div>
                    <span className="stat-label" style={{ display: 'block' }}>Commission</span>
                    <strong className="mono">{livePreview.platformFee} €</strong>
                  </div>
                  <div>
                    <span className="stat-label" style={{ display: 'block' }}>Profit net</span>
                    <strong
                      className="mono"
                      style={{ color: livePreview.netProfit >= 0 ? 'var(--emerald)' : 'var(--terracotta)' }}
                    >
                      {livePreview.netProfit >= 0 ? '+' : ''}
                      {livePreview.netProfit} €
                    </strong>
                  </div>
                  <div>
                    <span className="stat-label" style={{ display: 'block' }}>Marge / ROI</span>
                    <strong className="mono">
                      {livePreview.marginPct}% / {livePreview.roiPct}%
                    </strong>
                  </div>
                  <div>
                    <span className="stat-label" style={{ display: 'block' }}>Taux horaire réel</span>
                    <strong
                      className="mono"
                      style={{ color: livePreview.isGoldenDeal ? 'var(--emerald)' : 'var(--brass-ink)' }}
                    >
                      {livePreview.hourlyRateEur} €/h
                    </strong>
                  </div>
                </div>

                <div className="row">
                  <select
                    aria-label="Catégorie deal"
                    className="select"
                    style={{ width: 'auto' }}
                    value={dealCategory}
                    onChange={(e) => setDealCategory(e.target.value)}
                  >
                    <option value="Collectibles">Collectibles</option>
                    <option value="Sneakers">Sneakers</option>
                    <option value="Tech & Gaming">Tech & Gaming</option>
                    <option value="Side-Hustle">Side-Hustle</option>
                    <option value="Maison & Mode">Maison & Mode</option>
                  </select>
                  <button type="submit" id="add-deal-btn" className="btn btn-primary">
                    <Plus size={16} />
                    Enregistrer
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="panel" aria-label="Registre des deals et side-hustles">
            <div className="panel-header">
              <div>
                <h2>Registre des Opportunités ({state.deals.length})</h2>
                <p className="panel-subtitle">
                  Passe un deal sur « Encaissé » pour créditer automatiquement ton premier objectif + tes Écus.
                </p>
              </div>
              <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
                <Download size={14} />
                Exporter CSV
              </button>
            </div>

            {state.deals.length === 0 ? (
              <div className="empty-state">
                Aucun deal enregistré pour le moment. Utilise le Studio ci-dessus pour calculer ta première marge.
              </div>
            ) : (
              <div className="table-scroll">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Opportunité</th>
                      <th>Plateforme</th>
                      <th>Achat / Vente</th>
                      <th>Profit Net</th>
                      <th>€/h Réel</th>
                      <th>Statut</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {state.deals.map((deal) => {
                      const m = computeDealMetrics(deal, hourlyStats.effectiveHourlyEur)
                      return (
                        <tr key={deal.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{deal.title}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                              {deal.category} · {deal.timeSpentMin} min
                            </div>
                          </td>
                          <td>
                            <span className="tag">{PLATFORM_RULES[deal.platform].label}</span>
                          </td>
                          <td className="mono">
                            {deal.buyPrice} € → {deal.sellPrice} €
                          </td>
                          <td
                            className="mono"
                            style={{
                              fontWeight: 700,
                              color: m.netProfit >= 0 ? 'var(--emerald)' : 'var(--terracotta)',
                            }}
                          >
                            {m.netProfit >= 0 ? '+' : ''}
                            {m.netProfit} €
                            <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--ink-muted)' }}>
                              ROI {m.roiPct}%
                            </div>
                          </td>
                          <td>
                            <span className={`tag mono ${m.isGoldenDeal ? 'emerald' : 'gold'}`}>
                              {m.hourlyRateEur} €/h
                            </span>
                          </td>
                          <td>
                            <select
                              aria-label={`Statut de ${deal.title}`}
                              className="select"
                              style={{ padding: '5px 8px', fontSize: '0.8rem', minWidth: 130 }}
                              value={deal.stage}
                              onChange={(e) => store.updateDealStage(deal.id, e.target.value as DealStage)}
                            >
                              {(Object.keys(STAGE_LABELS) as DealStage[]).map((st) => (
                                <option key={st} value={st}>
                                  {STAGE_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost btn-icon"
                              aria-label={`Supprimer ${deal.title}`}
                              onClick={() => store.deleteDeal(deal.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: LEAKS & SUBSCRIPTIONS */}
      {subTab === 'leaks' && (
        <section className="panel" aria-label="Chasseur de fuites et abonnements">
          <div className="panel-header">
            <div>
              <h2>Chasseur de Fuites & Abonnements</h2>
              <p className="panel-subtitle">
                Chaque abonnement inutile coupé est un salaire net garanti à vie (+60 Écus immédiats).
              </p>
            </div>
          </div>

          <form onSubmit={handleAddLeak} className="row-wrap" style={{ marginBottom: 18 }}>
            <input
              className="input"
              style={{ flex: '2 1 220px' }}
              placeholder="Nom de l'abonnement ou fuite récurrente (ex: Streaming, Box, Livraisons)..."
              value={leakName}
              onChange={(e) => setLeakName(e.target.value)}
            />
            <input
              className="input"
              style={{ flex: '1 1 130px' }}
              placeholder="Catégorie"
              value={leakCategory}
              onChange={(e) => setLeakCategory(e.target.value)}
            />
            <input
              type="number"
              min={1}
              step={0.5}
              className="input mono"
              style={{ width: 120 }}
              value={leakCost}
              onChange={(e) => setLeakCost(Number(e.target.value))}
              aria-label="Coût mensuel en euros"
            />
            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              Surveiller
            </button>
          </form>

          {state.leaks.length === 0 ? (
            <div className="empty-state">Aucune fuite répertoriée. Ajoute un abonnement pour mesurer son coût sur 10 ans.</div>
          ) : (
            <div className="stack-sm">
              {state.leaks.map((leak) => {
                const impact = computeLeakImpact(leak.monthlyCost, hourlyStats.effectiveHourlyEur, 7)
                const isCut = leak.status === 'cut'
                return (
                  <div
                    key={leak.id}
                    className="task-row"
                    style={{ opacity: isCut ? 0.78 : 1 }}
                  >
                    <div style={{ flex: 1 }}>
                      <div className="row-wrap" style={{ gap: 8 }}>
                        <strong style={{ textDecoration: isCut ? 'line-through' : 'none' }}>{leak.name}</strong>
                        <span className="tag">{leak.category}</span>
                        {isCut && <span className="tag emerald">Coupé · +{impact.annualCost} €/an sauvés</span>}
                      </div>
                      <div className="task-meta">
                        <span className="mono">{leak.monthlyCost.toFixed(2)} €/mois</span>
                        <span>·</span>
                        <span className="mono">{impact.annualCost} €/an</span>
                        <span>·</span>
                        <span className="mono">{impact.lifeHoursPerYear}h de vie/an</span>
                        <span>·</span>
                        <span className="mono" style={{ color: 'var(--emerald)' }}>
                          {impact.invested10YearsEur.toLocaleString('fr-FR')} € sur 10 ans (7 %)
                        </span>
                      </div>
                    </div>

                    <div className="row">
                      <button
                        type="button"
                        className={`btn btn-sm ${isCut ? '' : 'btn-emerald'}`}
                        onClick={() => store.toggleLeakStatus(leak.id)}
                      >
                        <Scissors size={14} />
                        {isCut ? 'Réactiver' : 'Couper (+60 Écus)'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost btn-icon"
                        aria-label={`Supprimer ${leak.name}`}
                        onClick={() => store.deleteLeak(leak.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: GOALS & COMPOUND PROJECTION */}
      {subTab === 'goals' && (
        <div className="grid-2">
          <section className="panel" aria-label="Objectifs financés">
            <div className="panel-header">
              <div>
                <h2>Objectifs Financés</h2>
                <p className="panel-subtitle">
                  Tes flips encaissés et achats impulsifs évités alimentent automatiquement ton premier objectif.
                </p>
              </div>
              <Target size={19} style={{ color: 'var(--brass)' }} />
            </div>

            <div className="stack" style={{ marginBottom: 18 }}>
              {state.goals.map((g) => {
                const pct = Math.min(100, Math.round((g.savedEur / Math.max(1, g.targetEur)) * 100))
                return (
                  <div
                    key={g.id}
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div className="row-between" style={{ marginBottom: 6 }}>
                      <strong>{g.title}</strong>
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="meter-track" style={{ marginBottom: 8 }}>
                      <div className="meter-fill emerald" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                        {g.savedEur.toLocaleString('fr-FR')} € / {g.targetEur.toLocaleString('fr-FR')} € ({g.horizonLabel})
                      </span>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => store.contributeGoal(g.id, 25)}
                        >
                          +25 €
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => store.contributeGoal(g.id, 100)}
                        >
                          +100 €
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost btn-icon"
                          aria-label={`Supprimer objectif ${g.title}`}
                          onClick={() => store.deleteGoal(g.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <form onSubmit={handleAddGoal} className="stack-sm">
              <div className="field">
                <label htmlFor="goal-title">Nouvel objectif</label>
                <input
                  id="goal-title"
                  className="input"
                  placeholder="Ex: Fonds liberté, MacBook cash, Week-end Lisbonne..."
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                />
              </div>
              <div className="row">
                <input
                  type="number"
                  min={50}
                  step={50}
                  className="input mono"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  aria-label="Montant cible en euros"
                />
                <input
                  className="input"
                  value={goalHorizon}
                  onChange={(e) => setGoalHorizon(e.target.value)}
                  aria-label="Horizon"
                />
                <button type="submit" className="btn btn-primary">
                  Ajouter
                </button>
              </div>
            </form>
          </section>

          <section className="panel" aria-label="Simulateur d'intérêts composés">
            <div className="panel-header">
              <div>
                <h2>Effet Boule de Neige</h2>
                <p className="panel-subtitle">
                  Simule ce que deviennent tes side-hustles + abonnements coupés investis dans le temps.
                </p>
              </div>
              <TrendingUp size={19} style={{ color: 'var(--emerald)' }} />
            </div>

            <ProjectionChart points={projectionPoints} />

            <div className="divider" />

            <div className="grid-2" style={{ gap: 14 }}>
              <div className="field">
                <label>Capital de départ : <span className="mono">{projStart} €</span></label>
                <input
                  type="range"
                  min={0}
                  max={10000}
                  step={100}
                  className="range-input"
                  value={projStart}
                  onChange={(e) => setProjStart(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Apport mensuel (Flips + Fuites) : <span className="mono">{projMonthly} €/m</span></label>
                <input
                  type="range"
                  min={25}
                  max={1500}
                  step={25}
                  className="range-input"
                  value={projMonthly}
                  onChange={(e) => setProjMonthly(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Rendement annuel estimé : <span className="mono">{projYield} %</span></label>
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={0.5}
                  className="range-input"
                  value={projYield}
                  onChange={(e) => setProjYield(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Horizon : <span className="mono">{projYears} ans</span></label>
                <input
                  type="range"
                  min={2}
                  max={20}
                  step={1}
                  className="range-input"
                  value={projYears}
                  onChange={(e) => setProjYears(Number(e.target.value))}
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: ACTIONABLE CASH IDEAS */}
      {subTab === 'ideas' && (
        <section className="panel" aria-label="Catalogue d'idées cash actionnables">
          <div className="panel-header">
            <div>
              <h2>Catalogue d’Actions Cash Concrètes</h2>
              <p className="panel-subtitle">
                Des leviers réalistes adaptés à la France — envoie n’importe quelle idée vers ton Cadran du Jour en 1 clic.
              </p>
            </div>
            <div className="row-wrap" style={{ gap: 6 }}>
              {['Toutes', 'Revente', 'Optimisation', 'Side-Hustle', 'Cashback'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`btn btn-sm ${ideaFilter === cat ? 'btn-brass' : ''}`}
                  onClick={() => setIdeaFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2">
            {filteredIdeas.map((idea) => {
              const estHourly = Math.round((idea.potentialEur / idea.minutes) * 60)
              return (
                <article
                  key={idea.id}
                  style={{
                    padding: 18,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div className="stack-sm">
                    <div className="row-between">
                      <span className="tag gold">{idea.category}</span>
                      <span className="tag emerald mono">~{idea.potentialEur} € ({estHourly} €/h)</span>
                    </div>
                    <h3>{idea.title}</h3>
                    <ol style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                      {idea.steps.map((step, i) => (
                        <li key={i} style={{ marginBottom: 4 }}>
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="row-between">
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {idea.minutes} min · {idea.difficulty}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        store.addTask({
                          title: idea.title,
                          tier: idea.minutes <= 20 ? 'blitz' : 'key',
                          category: 'cash',
                          estimatedMin: idea.minutes,
                          potentialEur: idea.potentialEur,
                        })
                      }
                    >
                      <Lightbulb size={14} />
                      Planifier aujourd’hui
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
