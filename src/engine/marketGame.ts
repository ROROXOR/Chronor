import { round2 } from './finance'

export interface MarketAsset {
  id: string
  name: string
  ticker: string
  tag: string
  basePrice: number
  price: number
  history: number[]
  volatility: number
  owned: number
  avgBuyPrice: number
}

export interface MarketNewsEvent {
  headline: string
  targetAssetId: string
  impactPct: number
  tick: number
}

export interface MarketGameState {
  cash: number
  initialCash: number
  secondsLeft: number
  tickCount: number
  assets: MarketAsset[]
  lastNews: MarketNewsEvent | null
  tradesCount: number
  status: 'idle' | 'running' | 'finished'
}

const NEWS_DECK: Array<{ assetId: string; headline: string; impactPct: number }> = [
  { assetId: 'sneaker', headline: 'Drop limité épuisé en 14 secondes — demande en feu !', impactPct: 0.24 },
  { assetId: 'sneaker', headline: 'Restock surprise annoncé en boutique européenne.', impactPct: -0.19 },
  { assetId: 'tcg', headline: 'Un créateur majeur tire une carte mythique en live !', impactPct: 0.28 },
  { assetId: 'tcg', headline: 'Vague de réimpression confirmée pour le trimestre.', impactPct: -0.22 },
  { assetId: 'vinyl', headline: 'Bande originale japonaise introuvable élue culte.', impactPct: 0.21 },
  { assetId: 'vinyl', headline: 'Nouveau pressage standard annoncé chez les disquaires.', impactPct: -0.17 },
  { assetId: 'arttoy', headline: 'Collaboration designer virale sur les réseaux !', impactPct: 0.31 },
  { assetId: 'arttoy', headline: 'La hype retombe après la fin de l’expo pop-up.', impactPct: -0.24 },
]

export function createInitialMarketGame(initialCash = 1000): MarketGameState {
  const assets: MarketAsset[] = [
    {
      id: 'sneaker',
      name: 'Sneaker Collab OG',
      ticker: 'SNK',
      tag: 'Streetwear',
      basePrice: 185,
      price: 185,
      history: [178, 181, 183, 185],
      volatility: 0.085,
      owned: 0,
      avgBuyPrice: 0,
    },
    {
      id: 'tcg',
      name: 'Display Cartes Rare',
      ticker: 'TCG',
      tag: 'Collectible',
      basePrice: 140,
      price: 140,
      history: [144, 142, 139, 140],
      volatility: 0.105,
      owned: 0,
      avgBuyPrice: 0,
    },
    {
      id: 'vinyl',
      name: 'Vinyle Pressage JP',
      ticker: 'VNL',
      tag: 'Musique',
      basePrice: 68,
      price: 68,
      history: [66, 67, 69, 68],
      volatility: 0.075,
      owned: 0,
      avgBuyPrice: 0,
    },
    {
      id: 'arttoy',
      name: 'Figurine Blind Box',
      ticker: 'TOY',
      tag: 'Art Toy',
      basePrice: 46,
      price: 46,
      history: [43, 45, 44, 46],
      volatility: 0.125,
      owned: 0,
      avgBuyPrice: 0,
    },
  ]

  return {
    cash: initialCash,
    initialCash,
    secondsLeft: 60,
    tickCount: 0,
    assets,
    lastNews: null,
    tradesCount: 0,
    status: 'idle',
  }
}

export function computeMarketPortfolioValue(state: MarketGameState): {
  holdingsValue: number
  totalEquity: number
  profitEur: number
  profitPct: number
} {
  const holdingsValue = round2(
    state.assets.reduce((sum, a) => sum + a.owned * a.price, 0)
  )
  const totalEquity = round2(state.cash + holdingsValue)
  const profitEur = round2(totalEquity - state.initialCash)
  const profitPct = state.initialCash > 0 ? round2((profitEur / state.initialCash) * 100) : 0
  return { holdingsValue, totalEquity, profitEur, profitPct }
}

export function stepMarketTick(
  state: MarketGameState,
  rng: () => number = Math.random
): MarketGameState {
  if (state.status !== 'running') return state

  const nextSeconds = Math.max(0, state.secondsLeft - 1)
  const nextTick = state.tickCount + 1

  let newsEvent: MarketNewsEvent | null = state.lastNews
  let activeShockAsset: string | null = null
  let activeShockPct = 0

  // Trigger a breaking news headline every 7-9 seconds
  if (nextTick % 8 === 3) {
    const picked = NEWS_DECK[Math.floor(rng() * NEWS_DECK.length)]
    newsEvent = {
      headline: picked.headline,
      targetAssetId: picked.assetId,
      impactPct: picked.impactPct,
      tick: nextTick,
    }
    activeShockAsset = picked.assetId
    activeShockPct = picked.impactPct
  }

  const nextAssets = state.assets.map((asset) => {
    // Random walk with mild mean reversion + occasional news shock
    const noise = (rng() * 2 - 1) * asset.volatility
    const meanReversion = ((asset.basePrice - asset.price) / asset.basePrice) * 0.08
    const shock = asset.id === activeShockAsset ? activeShockPct : 0
    const multiplier = Math.max(0.55, 1 + noise + meanReversion + shock)
    const minPrice = Math.max(10, round2(asset.basePrice * 0.42))
    const maxPrice = round2(asset.basePrice * 2.4)
    const nextPrice = Math.min(maxPrice, Math.max(minPrice, round2(asset.price * multiplier)))
    const nextHistory = [...asset.history.slice(-23), nextPrice]

    return {
      ...asset,
      price: nextPrice,
      history: nextHistory,
    }
  })

  return {
    ...state,
    secondsLeft: nextSeconds,
    tickCount: nextTick,
    assets: nextAssets,
    lastNews: newsEvent,
    status: nextSeconds === 0 ? 'finished' : 'running',
  }
}

export function executeMarketTrade(
  state: MarketGameState,
  assetId: string,
  side: 'buy' | 'sell',
  quantity: number | 'max'
): MarketGameState {
  if (state.status !== 'running') return state
  const target = state.assets.find((a) => a.id === assetId)
  if (!target) return state

  if (side === 'buy') {
    const maxAffordable = Math.floor(state.cash / target.price)
    const qty = quantity === 'max' ? maxAffordable : Math.min(maxAffordable, Math.max(0, quantity))
    if (qty <= 0) return state
    const cost = round2(qty * target.price)
    const nextOwned = target.owned + qty
    const nextAvg = round2((target.owned * target.avgBuyPrice + cost) / nextOwned)
    return {
      ...state,
      cash: round2(state.cash - cost),
      tradesCount: state.tradesCount + 1,
      assets: state.assets.map((a) =>
        a.id === assetId ? { ...a, owned: nextOwned, avgBuyPrice: nextAvg } : a
      ),
    }
  }

  const qty = quantity === 'max' ? target.owned : Math.min(target.owned, Math.max(0, quantity))
  if (qty <= 0) return state
  const proceeds = round2(qty * target.price)
  const remaining = target.owned - qty
  return {
    ...state,
    cash: round2(state.cash + proceeds),
    tradesCount: state.tradesCount + 1,
    assets: state.assets.map((a) =>
      a.id === assetId
        ? { ...a, owned: remaining, avgBuyPrice: remaining === 0 ? 0 : a.avgBuyPrice }
        : a
    ),
  }
}

export function getMarketRank(profitEur: number): { label: string; bonusEcus: number } {
  if (profitEur >= 600) return { label: 'Alchimiste Légendaire', bonusEcus: 75 }
  if (profitEur >= 350) return { label: 'Loup de la Brocante', bonusEcus: 55 }
  if (profitEur >= 150) return { label: 'Négociant Avisé', bonusEcus: 35 }
  if (profitEur > 0) return { label: 'Chineur Rentable', bonusEcus: 20 }
  return { label: 'Apprenti du Marché', bonusEcus: 10 }
}
