import {
  CheckCircle2,
  Compass,
  Music,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BUILTIN_WHEEL_ACTIVITIES, type WheelActivity } from '../data/catalogs'
import { audioEngine } from '../engine/audio'
import {
  computeMarketPortfolioValue,
  createInitialMarketGame,
  executeMarketTrade,
  getMarketRank,
  stepMarketTick,
  type MarketGameState,
} from '../engine/marketGame'
import type { ChronorStore } from '../state/useChronorStore'
import type { ActivityVibe } from '../types'

interface ArenaViewProps {
  store: ChronorStore
}

type ArenaMode = 'market' | 'chrono' | 'chime' | 'wheel'

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, max - min)
  const w = 180
  const h = 42
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w
      const y = h - 4 - ((v - min) / span) * (h - 8)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  const rising = values[values.length - 1] >= values[0]
  return (
    <svg className="sparkline-svg" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={rising ? 'var(--emerald)' : 'var(--terracotta)'}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  )
}

export function ArenaView({ store }: ArenaViewProps) {
  const { state } = store
  const [mode, setMode] = useState<ArenaMode>('market')

  // -------------------- 1. MARCHÉ EXPRESS --------------------
  const [market, setMarket] = useState<MarketGameState>(() => createInitialMarketGame(1000))
  const marketRecordedRef = useRef(false)

  useEffect(() => {
    if (market.status !== 'running') return
    const timer = window.setInterval(() => {
      setMarket((prev) => stepMarketTick(prev))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [market.status])

  useEffect(() => {
    if (market.status === 'finished' && !marketRecordedRef.current) {
      marketRecordedRef.current = true
      const pf = computeMarketPortfolioValue(market)
      const rank = getMarketRank(pf.profitEur)
      store.recordMarketGameResult(pf.profitEur, rank.label, rank.bonusEcus)
    }
  }, [market, store])

  const startMarketGame = () => {
    marketRecordedRef.current = false
    setMarket({ ...createInitialMarketGame(1000), status: 'running' })
  }

  const portfolio = useMemo(() => computeMarketPortfolioValue(market), [market])
  const marketRank = useMemo(() => getMarketRank(portfolio.profitEur), [portfolio.profitEur])

  // -------------------- 2. CHRONO-PRÉCISION --------------------
  const [chronoVariant, setChronoVariant] = useState<'blind' | 'reflex'>('blind')
  const [blindTargetSec, setBlindTargetSec] = useState<3 | 5>(3)
  const [blindPhase, setBlindPhase] = useState<'idle' | 'running' | 'result'>('idle')
  const [blindElapsedMs, setBlindElapsedMs] = useState(0)
  const [blindErrorMs, setBlindErrorMs] = useState<number | null>(null)
  const blindStartRef = useRef<number>(0)

  useEffect(() => {
    if (blindPhase !== 'running') return
    let raf = 0
    const tick = () => {
      setBlindElapsedMs(performance.now() - blindStartRef.current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [blindPhase])

  const handleBlindTap = () => {
    if (blindPhase === 'idle' || blindPhase === 'result') {
      blindStartRef.current = performance.now()
      setBlindElapsedMs(0)
      setBlindErrorMs(null)
      setBlindPhase('running')
      audioEngine.playTick(state.settings.soundEnabled)
      return
    }
    const elapsed = Math.round(performance.now() - blindStartRef.current)
    const err = Math.abs(elapsed - blindTargetSec * 1000)
    setBlindElapsedMs(elapsed)
    setBlindErrorMs(err)
    setBlindPhase('result')
    store.recordChronoResult(err, null)
  }

  // Reflex variant
  const [reflexPhase, setReflexPhase] = useState<'idle' | 'waiting' | 'go' | 'early' | 'result'>('idle')
  const [reflexMs, setReflexMs] = useState<number | null>(null)
  const reflexTimerRef = useRef<number | null>(null)
  const reflexGoAtRef = useRef<number>(0)

  useEffect(() => {
    return () => {
      if (reflexTimerRef.current) window.clearTimeout(reflexTimerRef.current)
    }
  }, [])

  const handleReflexTap = () => {
    if (reflexPhase === 'idle' || reflexPhase === 'result' || reflexPhase === 'early') {
      setReflexMs(null)
      setReflexPhase('waiting')
      const delay = 1500 + Math.round(Math.random() * 2600)
      reflexTimerRef.current = window.setTimeout(() => {
        reflexGoAtRef.current = performance.now()
        setReflexPhase('go')
        audioEngine.playTick(state.settings.soundEnabled)
      }, delay)
      return
    }
    if (reflexPhase === 'waiting') {
      if (reflexTimerRef.current) window.clearTimeout(reflexTimerRef.current)
      setReflexPhase('early')
      audioEngine.playErrorTone(state.settings.soundEnabled)
      return
    }
    if (reflexPhase === 'go') {
      const rt = Math.round(performance.now() - reflexGoAtRef.current)
      setReflexMs(rt)
      setReflexPhase('result')
      store.recordChronoResult(null, rt)
    }
  }

  // -------------------- 3. CARILLON D'OR --------------------
  const CHIME_PADS = [
    { id: 0, note: 'Sol', label: 'Laiton' },
    { id: 1, note: 'La', label: 'Émeraude' },
    { id: 2, note: 'Do', label: 'Cuivre' },
    { id: 3, note: 'Mi', label: 'Obsidienne' },
  ]
  const [chimeSeq, setChimeSeq] = useState<number[]>([])
  const [chimeStep, setChimeStep] = useState(0)
  const [chimeStatus, setChimeStatus] = useState<'idle' | 'showing' | 'input' | 'over'>('idle')
  const [litPad, setLitPad] = useState<number | null>(null)
  const [chimeRound, setChimeRound] = useState(0)

  const playSequence = useCallback(
    (seq: number[]) => {
      setChimeStatus('showing')
      seq.forEach((padIdx, idx) => {
        window.setTimeout(() => {
          setLitPad(padIdx)
          audioEngine.playChimePad(padIdx, state.settings.soundEnabled)
          window.setTimeout(() => setLitPad(null), 340)
        }, 520 * (idx + 1))
      })
      window.setTimeout(() => {
        setChimeStep(0)
        setChimeStatus('input')
      }, 520 * (seq.length + 1) + 120)
    },
    [state.settings.soundEnabled]
  )

  const startChimeGame = () => {
    const first = [Math.floor(Math.random() * 4)]
    setChimeSeq(first)
    setChimeRound(1)
    setChimeStep(0)
    playSequence(first)
  }

  const handleChimePadPress = (padIdx: number) => {
    if (chimeStatus !== 'input') return
    setLitPad(padIdx)
    audioEngine.playChimePad(padIdx, state.settings.soundEnabled)
    window.setTimeout(() => setLitPad(null), 220)

    if (padIdx !== chimeSeq[chimeStep]) {
      setChimeStatus('over')
      audioEngine.playErrorTone(state.settings.soundEnabled)
      const cleared = Math.max(1, chimeRound - 1)
      store.recordChimeResult(cleared)
      return
    }

    if (chimeStep + 1 === chimeSeq.length) {
      const nextSeq = [...chimeSeq, Math.floor(Math.random() * 4)]
      setChimeSeq(nextSeq)
      setChimeRound(nextSeq.length)
      playSequence(nextSeq)
    } else {
      setChimeStep((prev) => prev + 1)
    }
  }

  // -------------------- 4. ROUE DE SÉRENDIPITÉ --------------------
  const [wheelMinutes, setWheelMinutes] = useState<0 | 5 | 15 | 30>(0)
  const [wheelVibe, setWheelVibe] = useState<'all' | ActivityVibe>('all')
  const [wheelSpinning, setWheelSpinning] = useState(false)
  const [pickedActivity, setPickedActivity] = useState<WheelActivity | null>(BUILTIN_WHEEL_ACTIVITIES[2])

  const [newActTitle, setNewActTitle] = useState('')
  const [newActMin, setNewActMin] = useState<5 | 15 | 30>(15)
  const [newActVibe, setNewActVibe] = useState<ActivityVibe>('fun')

  const allWheelActivities = useMemo(
    () => [...state.customWheelActivities, ...BUILTIN_WHEEL_ACTIVITIES],
    [state.customWheelActivities]
  )

  const eligibleActivities = useMemo(
    () =>
      allWheelActivities.filter(
        (a) => (wheelMinutes === 0 || a.minutes === wheelMinutes) && (wheelVibe === 'all' || a.vibe === wheelVibe)
      ),
    [allWheelActivities, wheelMinutes, wheelVibe]
  )

  const spinWheel = () => {
    const pool = eligibleActivities.length > 0 ? eligibleActivities : allWheelActivities
    if (pool.length === 0) return
    setWheelSpinning(true)
    let hops = 0
    const spinInterval = window.setInterval(() => {
      const sample = pool[Math.floor(Math.random() * pool.length)]
      setPickedActivity(sample)
      audioEngine.playTick(state.settings.soundEnabled)
      hops += 1
      if (hops >= 8) {
        window.clearInterval(spinInterval)
        setWheelSpinning(false)
      }
    }, 85)
  }

  const handleAddWheelIdea = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newActTitle.trim()) return
    store.addCustomWheelActivity(newActTitle, newActMin, newActVibe, 'Ton idée perso Chronor.')
    setNewActTitle('')
  }

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Pauses Intelligentes & Plaisir</div>
          <h1>L’Arène Chronor</h1>
          <p className="page-lead">
            Des pauses de 60 à 180 secondes pour aiguiser ton instinct, relâcher la pression et gagner des Écus.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Activités de L'Arène">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'market'}
            className={`segmented-btn ${mode === 'market' ? 'active' : ''}`}
            onClick={() => setMode('market')}
          >
            <span className="row" style={{ gap: 5 }}>
              <TrendingUp size={14} /> Marché Express
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'chrono'}
            className={`segmented-btn ${mode === 'chrono' ? 'active' : ''}`}
            onClick={() => setMode('chrono')}
          >
            <span className="row" style={{ gap: 5 }}>
              <Timer size={14} /> Chrono-Précision
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'chime'}
            className={`segmented-btn ${mode === 'chime' ? 'active' : ''}`}
            onClick={() => setMode('chime')}
          >
            <span className="row" style={{ gap: 5 }}>
              <Music size={14} /> Carillon d’Or
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'wheel'}
            className={`segmented-btn ${mode === 'wheel' ? 'active' : ''}`}
            onClick={() => setMode('wheel')}
          >
            <span className="row" style={{ gap: 5 }}>
              <Compass size={14} /> Roue Anti-Ennui
            </span>
          </button>
        </div>
      </header>

      <div className="grid-4">
        <div className="stat-tile">
          <span className="stat-label">Record Marché Express</span>
          <span className="stat-value emerald">+{state.highScores.marketBestProfitEur} €</span>
          <span className="stat-hint">{state.highScores.marketGamesPlayed} partie(s)</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Précision Aveugle</span>
          <span className="stat-value brass">
            {state.highScores.chronoBestErrorMs !== null ? `±${state.highScores.chronoBestErrorMs} ms` : '—'}
          </span>
          <span className="stat-hint">Objectif &lt; 120 ms</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Meilleur Réflexe</span>
          <span className="stat-value">
            {state.highScores.chronoBestReactionMs !== null ? `${state.highScores.chronoBestReactionMs} ms` : '—'}
          </span>
          <span className="stat-hint">Vitesse visuelle</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Record Carillon d’Or</span>
          <span className="stat-value">Manche {state.highScores.chimeBestRound}</span>
          <span className="stat-hint">Mémoire musicale</span>
        </div>
      </div>

      {/* GAME 1: MARCHÉ EXPRESS */}
      {mode === 'market' && (
        <section className="panel stack" aria-label="Mini-jeu Marché Express">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Marché Express — 60 secondes pour faire fructifier 1 000 €</h2>
              <p className="panel-subtitle">
                Lis les flashs d’actualité, achète sur les creux et encaisse avant la cloche finale.
              </p>
            </div>
            <div className="row">
              <span className="metric-chip gold mono">
                <Timer size={14} /> {market.secondsLeft}s
              </span>
              <button
                type="button"
                id="market-start-btn"
                className="btn btn-primary"
                onClick={startMarketGame}
              >
                {market.status === 'running' ? <RotateCcw size={15} /> : <Play size={15} />}
                {market.status === 'idle' ? 'Lancer la séance' : 'Nouvelle séance'}
              </button>
            </div>
          </div>

          <div className="grid-3">
            <div className="stat-tile">
              <span className="stat-label">Cash liquide</span>
              <span className="stat-value">{portfolio.totalEquity >= 0 ? `${market.cash.toFixed(0)} €` : '0 €'}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">Valeur portefeuille</span>
              <span className="stat-value brass">{portfolio.totalEquity.toFixed(0)} €</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">Résultat séance</span>
              <span className={`stat-value ${portfolio.profitEur >= 0 ? 'emerald' : 'terracotta'}`}>
                {portfolio.profitEur >= 0 ? '+' : ''}
                {portfolio.profitEur.toFixed(0)} € ({portfolio.profitPct}%)
              </span>
            </div>
          </div>

          {market.lastNews && (
            <div className={`news-ticker ${market.lastNews.impactPct >= 0 ? 'bull' : 'bear'}`}>
              <span>
                <strong>FLASH MARCHÉ :</strong> {market.lastNews.headline}
              </span>
              <span className="mono" style={{ fontWeight: 700 }}>
                {market.lastNews.impactPct >= 0 ? '+' : ''}
                {Math.round(market.lastNews.impactPct * 100)} %
              </span>
            </div>
          )}

          {market.status === 'finished' && (
            <div className="verdict-box fonce" style={{ marginTop: 0 }}>
              <div className="row-between">
                <span className="verdict-title">Cloche finale ! Rang : {marketRank.label}</span>
                <span className="tag gold mono">+{marketRank.bonusEcus} Écus gagnés</span>
              </div>
              <p style={{ fontSize: '0.88rem' }}>
                Tu termines avec <strong className="mono">{portfolio.totalEquity.toFixed(0)} €</strong> en{' '}
                {market.tradesCount} ordre(s). Relance pour viser Alchimiste Légendaire (+600 €) !
              </p>
            </div>
          )}

          <div className="asset-grid">
            {market.assets.map((asset) => {
              const prevPrice = asset.history[asset.history.length - 2] ?? asset.basePrice
              const deltaPct = Math.round(((asset.price - prevPrice) / Math.max(1, prevPrice)) * 100)
              const canBuy = market.status === 'running' && market.cash >= asset.price
              const canSell = market.status === 'running' && asset.owned > 0
              return (
                <div key={asset.id} className="asset-card">
                  <div className="row-between">
                    <div>
                      <div className="row" style={{ gap: 6 }}>
                        <strong>{asset.name}</strong>
                        <span className="tag mono">{asset.ticker}</span>
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        En stock : <strong className="mono">{asset.owned}</strong>
                        {asset.owned > 0 && ` (PRU ${asset.avgBuyPrice} €)`}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="asset-price">{asset.price.toFixed(0)} €</div>
                      <span
                        className="mono"
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: deltaPct >= 0 ? 'var(--emerald)' : 'var(--terracotta)',
                        }}
                      >
                        {deltaPct >= 0 ? '+' : ''}
                        {deltaPct} %
                      </span>
                    </div>
                  </div>

                  <MiniSparkline values={asset.history} />

                  <div className="trade-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-emerald"
                      disabled={!canBuy}
                      onClick={() => setMarket((m) => executeMarketTrade(m, asset.id, 'buy', 1))}
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!canBuy}
                      onClick={() => setMarket((m) => executeMarketTrade(m, asset.id, 'buy', 'max'))}
                    >
                      Max
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!canSell}
                      onClick={() => setMarket((m) => executeMarketTrade(m, asset.id, 'sell', 1))}
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-brass"
                      disabled={!canSell}
                      onClick={() => setMarket((m) => executeMarketTrade(m, asset.id, 'sell', 'max'))}
                    >
                      Tout
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* GAME 2: CHRONO-PRÉCISION */}
      {mode === 'chrono' && (
        <section className="panel stack" aria-label="Mini-jeu Chrono-Précision">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Chrono-Précision & Réflexe Horloger</h2>
              <p className="panel-subtitle">
                Calibre ton horloge interne à la milliseconde près ou teste ton temps de réaction pur.
              </p>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${chronoVariant === 'blind' ? 'active' : ''}`}
                onClick={() => setChronoVariant('blind')}
              >
                Horloge Aveugle
              </button>
              <button
                type="button"
                className={`segmented-btn ${chronoVariant === 'reflex' ? 'active' : ''}`}
                onClick={() => setChronoVariant('reflex')}
              >
                Éclair Réflexe
              </button>
            </div>
          </div>

          {chronoVariant === 'blind' ? (
            <div className="chrono-stage">
              <div className="row">
                <button
                  type="button"
                  className={`btn btn-sm ${blindTargetSec === 3 ? 'btn-brass' : ''}`}
                  onClick={() => {
                    setBlindTargetSec(3)
                    setBlindPhase('idle')
                  }}
                >
                  Cible 3,000 s
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${blindTargetSec === 5 ? 'btn-brass' : ''}`}
                  onClick={() => {
                    setBlindTargetSec(5)
                    setBlindPhase('idle')
                  }}
                >
                  Cible 5,000 s
                </button>
              </div>

              <button
                type="button"
                id="chrono-blind-pad"
                className={`chrono-pad ${blindPhase === 'running' ? 'armed' : ''}`}
                onClick={handleBlindTap}
              >
                <span className="mono" style={{ fontSize: '1.85rem', fontWeight: 700 }}>
                  {blindPhase === 'idle'
                    ? `${blindTargetSec}.000 s`
                    : blindPhase === 'running'
                      ? blindElapsedMs < 750
                        ? `${(blindElapsedMs / 1000).toFixed(2)} s`
                        : '• • •'
                      : `${(blindElapsedMs / 1000).toFixed(3)} s`}
                </span>
                <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                  {blindPhase === 'running' ? 'Clique à exactement ' + blindTargetSec + 's !' : 'Cliquer pour démarrer'}
                </span>
              </button>

              {blindPhase === 'result' && blindErrorMs !== null && (
                <div className="row-wrap" style={{ justifyContent: 'center' }}>
                  <span className={`tag mono ${blindErrorMs <= 120 ? 'emerald' : 'gold'}`}>
                    Écart : ±{blindErrorMs} ms
                  </span>
                  <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                    {blindErrorMs <= 60
                      ? 'Précision suisse absolue !'
                      : blindErrorMs <= 140
                        ? 'Superbe sens du rythme !'
                        : 'Presque ! Retente pour descendre sous 120 ms.'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="chrono-stage">
              <button
                type="button"
                id="chrono-reflex-pad"
                className={`chrono-pad ${
                  reflexPhase === 'go'
                    ? 'go'
                    : reflexPhase === 'early'
                      ? 'early'
                      : reflexPhase === 'waiting'
                        ? 'armed'
                        : ''
                }`}
                onClick={handleReflexTap}
              >
                <Zap size={28} />
                <span className="mono" style={{ fontSize: '1.35rem', fontWeight: 700 }}>
                  {reflexPhase === 'idle' && 'Prêt ?'}
                  {reflexPhase === 'waiting' && 'Attends le vert…'}
                  {reflexPhase === 'go' && 'MAINTENANT !'}
                  {reflexPhase === 'early' && 'Trop tôt !'}
                  {reflexPhase === 'result' && `${reflexMs} ms`}
                </span>
                <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                  {reflexPhase === 'go' ? 'CLIQUE !' : 'Cliquer pour lancer'}
                </span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* GAME 3: CARILLON D'OR */}
      {mode === 'chime' && (
        <section className="panel stack" aria-label="Mini-jeu Carillon d'Or">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Carillon d’Or — Mémoire Musicale</h2>
              <p className="panel-subtitle">
                Écoute et reproduis la séquence des 4 timbres d’horlogerie pour stimuler ta mémoire de travail.
              </p>
            </div>
            <div className="row">
              <span className="tag gold mono">Manche {chimeRound}</span>
              <button type="button" id="chime-start-btn" className="btn btn-primary" onClick={startChimeGame}>
                <Play size={15} />
                {chimeStatus === 'idle' ? 'Démarrer' : 'Rejouer'}
              </button>
            </div>
          </div>

          <div className="chime-grid">
            {CHIME_PADS.map((pad) => (
              <button
                key={pad.id}
                type="button"
                className={`chime-pad ${litPad === pad.id ? `lit-${pad.id}` : ''}`}
                disabled={chimeStatus !== 'input'}
                onClick={() => handleChimePadPress(pad.id)}
              >
                <span>{pad.label}</span>
                <span className="mono" style={{ fontSize: '0.78rem', opacity: 0.72 }}>
                  Note {pad.note}
                </span>
              </button>
            ))}
          </div>

          <p style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {chimeStatus === 'idle' && 'Clique sur « Démarrer » pour écouter la première note.'}
            {chimeStatus === 'showing' && 'Observe et écoute attentivement le carillon…'}
            {chimeStatus === 'input' && `À toi ! Reproduis la séquence (${chimeStep}/${chimeSeq.length}).`}
            {chimeStatus === 'over' && `Séquence brisée à la manche ${chimeRound}. Tes Écus ont été crédités !`}
          </p>
        </section>
      )}

      {/* GAME 4: ROUE ANTI-ENNUI */}
      {mode === 'wheel' && (
        <div className="grid-2">
          <section className="panel stack" aria-label="Roue de Sérendipité">
            <div className="panel-header" style={{ marginBottom: 4 }}>
              <div>
                <h2>« J’ai un créneau libre, je fais quoi ? »</h2>
                <p className="panel-subtitle">
                  Évite le scroll infini : tire une micro-action calibrée à ton temps et ton humeur (+25 Écus).
                </p>
              </div>
            </div>

            <div className="row-wrap">
              <div className="segmented">
                {([0, 5, 15, 30] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`segmented-btn ${wheelMinutes === m ? 'active' : ''}`}
                    onClick={() => setWheelMinutes(m)}
                  >
                    {m === 0 ? 'Toute durée' : `${m} min`}
                  </button>
                ))}
              </div>
              <div className="segmented">
                {(
                  [
                    { id: 'all', label: 'Surprise' },
                    { id: 'fun', label: 'Fun' },
                    { id: 'cash', label: 'Cash' },
                    { id: 'energie', label: 'Énergie' },
                    { id: 'culture', label: 'Culture' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`segmented-btn ${wheelVibe === v.id ? 'active' : ''}`}
                    onClick={() => setWheelVibe(v.id)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            {pickedActivity && (
              <div className={`wheel-result-card ${wheelSpinning ? 'spinning' : ''}`}>
                <div className="row-wrap">
                  <span className="tag gold mono">{pickedActivity.minutes} min</span>
                  <span className="tag emerald">{pickedActivity.vibe}</span>
                </div>
                <h3 style={{ fontSize: '1.16rem' }}>{pickedActivity.title}</h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                  {pickedActivity.bonusText}
                </p>
              </div>
            )}

            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <button type="button" id="spin-wheel-btn" className="btn btn-primary" onClick={spinWheel}>
                <Shuffle size={16} />
                Tirer une carte ({eligibleActivities.length} dispo)
              </button>
              {pickedActivity && (
                <button
                  type="button"
                  className="btn btn-emerald"
                  onClick={() => store.completeWheelActivity(pickedActivity.title)}
                >
                  <CheckCircle2 size={16} />
                  C’est fait ! (+25 Écus)
                </button>
              )}
            </div>
          </section>

          <section className="panel stack" aria-label="Ajouter une activité personnelle">
            <div className="panel-header" style={{ marginBottom: 4 }}>
              <div>
                <h2>Enrichir ta Roue Personnelle</h2>
                <p className="panel-subtitle">
                  Ajoute tes propres envies de 5, 15 ou 30 minutes pour les retrouver au bon moment.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddWheelIdea} className="stack">
              <div className="field">
                <label htmlFor="wheel-custom-title">Idée d’activité</label>
                <input
                  id="wheel-custom-title"
                  className="input"
                  placeholder="Ex: Jouer 15 min de guitare, chiner 1 bonne affaire..."
                  value={newActTitle}
                  onChange={(e) => setNewActTitle(e.target.value)}
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Durée</label>
                  <select
                    className="select"
                    value={newActMin}
                    onChange={(e) => setNewActMin(Number(e.target.value) as 5 | 15 | 30)}
                  >
                    <option value={5}>5 min</option>
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                  </select>
                </div>
                <div className="field">
                  <label>Ambiance</label>
                  <select
                    className="select"
                    value={newActVibe}
                    onChange={(e) => setNewActVibe(e.target.value as ActivityVibe)}
                  >
                    <option value="fun">Fun</option>
                    <option value="cash">Cash</option>
                    <option value="energie">Énergie</option>
                    <option value="culture">Culture</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn btn-brass">
                <Plus size={16} />
                Ajouter à ma Roue
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
