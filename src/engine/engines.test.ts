import { describe, expect, it } from 'vitest'
import { createCleanState, createDemoState } from '../data/seed'
import {
  computeRealHourlyRate,
  evaluatePurchaseCost,
  evaluateTimeWorth,
  formatHoursHuman,
} from './arbitrage'
import {
  buildCompoundProjection,
  computeCashSummary,
  computeDealMetrics,
  computeLeakImpact,
  dealsToCsv,
  futureValueMonthly,
} from './finance'
import {
  computeMarketPortfolioValue,
  createInitialMarketGame,
  executeMarketTrade,
  getMarketRank,
  stepMarketTick,
  type MarketGameState,
} from './marketGame'
import {
  computeLevelInfo,
  evaluateNewlyUnlockedAchievements,
  focusReward,
  taskReward,
  updateStreak,
} from './rpg'
import { parseStateBackup, serializeStateBackup } from './storage'

describe('Finance engine', () => {
  it('computes net profit, fees, ROI and real hourly rate for eBay & Vinted', () => {
    const vinted = computeDealMetrics(
      {
        platform: 'vinted',
        buyPrice: 50,
        sellPrice: 110,
        shippingCost: 0,
        otherFees: 2,
        timeSpentMin: 30,
      },
      30
    )
    expect(vinted.platformFee).toBe(0)
    expect(vinted.netProfit).toBe(58)
    expect(vinted.hourlyRateEur).toBe(116)
    expect(vinted.isGoldenDeal).toBe(true)

    const ebay = computeDealMetrics(
      {
        platform: 'ebay',
        buyPrice: 80,
        sellPrice: 120,
        shippingCost: 6,
        otherFees: 0,
        timeSpentMin: 60,
      },
      30
    )
    // 10% of 120 + 0.35 = 12.35
    expect(ebay.platformFee).toBe(12.35)
    expect(ebay.netProfit).toBe(21.65)
    expect(ebay.isGoldenDeal).toBe(false)
  })

  it('computes subscription leak annual & 10-year compounded impact', () => {
    const impact = computeLeakImpact(20, 25, 7)
    expect(impact.annualCost).toBe(240)
    expect(impact.lifeHoursPerYear).toBe(9.6)
    expect(impact.invested10YearsEur).toBeGreaterThan(3400)
    expect(futureValueMonthly(100, 0, 5)).toBe(6000)
  })

  it('builds compound growth projection series accurately', () => {
    const series = buildCompoundProjection(1000, 150, 7, 10)
    expect(series).toHaveLength(11)
    expect(series[0].compoundedEur).toBe(1000)
    expect(series[10].contributedEur).toBe(19000)
    expect(series[10].compoundedEur).toBeGreaterThan(27000)
    expect(series[10].gainsEur).toBeCloseTo(series[10].compoundedEur - series[10].contributedEur, 2)
  })

  it('summarizes cash ledger and exports valid semicolon CSV', () => {
    const demo = createDemoState()
    const summary = computeCashSummary(demo.deals, demo.leaks, 30)
    expect(summary.soldCount).toBe(3)
    expect(summary.realizedProfitEur).toBeGreaterThan(250)
    expect(summary.savedLeaksAnnualEur).toBeGreaterThan(250)

    const csv = dealsToCsv(demo.deals, 30)
    expect(csv.split('\n')).toHaveLength(demo.deals.length + 1)
    expect(csv).toContain('Coffret Pokémon 151')
  })
})

describe('Arbitrage engine', () => {
  it('computes effective hourly rate from profile or target override', () => {
    const calculated = computeRealHourlyRate({
      monthlyNetIncome: 2600,
      weeklyWorkHours: 36,
      weeklyCommuteAdminHours: 4,
      monthlySideIncome: 400,
      targetHourlyRate: 45,
      useCalculatedRate: true,
    })
    // 3000 / (40 * 4.33) ≈ 17.32
    expect(calculated.calculatedHourlyEur).toBeCloseTo(17.32, 1)
    expect(calculated.effectiveHourlyEur).toBeCloseTo(17.32, 1)

    const overridden = computeRealHourlyRate({
      monthlyNetIncome: 2600,
      weeklyWorkHours: 36,
      weeklyCommuteAdminHours: 4,
      monthlySideIncome: 400,
      targetHourlyRate: 45,
      useCalculatedRate: false,
    })
    expect(overridden.effectiveHourlyEur).toBe(45)
  })

  it('gives sharp time-worth verdicts and purchase life-cost evaluations', () => {
    const great = evaluateTimeWorth(30, 45, 'neutre', 30)
    expect(great.verdict).toBe('fonce')
    expect(great.impliedHourlyEur).toBe(90)

    const trap = evaluateTimeWorth(90, 12, 'corvee', 30)
    expect(trap.verdict).toBe('delegue')

    const purchase = evaluatePurchaseCost(300, 100, 30, 7)
    expect(purchase.hoursOfLife).toBe(10)
    expect(purchase.costPerUseHourEur).toBe(3)
    expect(purchase.futureValue10YearsEur).toBeGreaterThan(580)
    expect(formatHoursHuman(2.5)).toBe('2h30')
  })
})

describe('RPG & Achievement engine', () => {
  it('calculates progressive levels, streaks, and rewards', () => {
    expect(computeLevelInfo(0).level).toBe(1)
    expect(computeLevelInfo(200).level).toBe(2)
    expect(computeLevelInfo(520).level).toBe(3)
    expect(taskReward('royal').ecus).toBeGreaterThan(taskReward('key').ecus)
    expect(focusReward(25, 'turbo').ecus).toBeGreaterThan(focusReward(25, 'cruise').ecus)

    expect(updateStreak(3, '2026-12-25', '2026-12-26').streakDays).toBe(4)
    expect(updateStreak(3, '2026-12-26', '2026-12-26').streakDays).toBe(3)
    expect(updateStreak(5, '2026-12-20', '2026-12-26').streakDays).toBe(1)
  })

  it('unlocks new achievements accurately when thresholds are crossed', () => {
    const state = createCleanState()
    state.highScores.marketBestProfitEur = 420
    state.highScores.chronoBestErrorMs = 85
    const newlyUnlocked = evaluateNewlyUnlockedAchievements(state)
    expect(newlyUnlocked).toContain('market-wolf')
    expect(newlyUnlocked).toContain('chrono-sniper')
  })
})

describe('Marché Express trading mini-game engine', () => {
  it('executes buy/sell trades, ticks deterministically, and finishes at 0s', () => {
    let game: MarketGameState = { ...createInitialMarketGame(1000), status: 'running' }
    game = executeMarketTrade(game, 'vinyl', 'buy', 2)
    expect(game.cash).toBeLessThan(1000)
    expect(game.assets.find((a) => a.id === 'vinyl')?.owned).toBe(2)

    // Deterministic step with fixed RNG
    const stepped = stepMarketTick(game, () => 0.72)
    expect(stepped.secondsLeft).toBe(59)
    expect(stepped.tickCount).toBe(1)

    const sold = executeMarketTrade(stepped, 'vinyl', 'sell', 'max')
    expect(sold.assets.find((a) => a.id === 'vinyl')?.owned).toBe(0)
    const portfolio = computeMarketPortfolioValue(sold)
    expect(portfolio.holdingsValue).toBe(0)
    expect(getMarketRank(400).label).toBe('Loup de la Brocante')
  })
})

describe('Storage backup engine', () => {
  it('round-trips JSON backup and rejects malformed payloads', () => {
    const demo = createDemoState()
    const raw = serializeStateBackup(demo)
    const restored = parseStateBackup(raw)
    expect(restored).not.toBeNull()
    expect(restored?.deals.length).toBe(demo.deals.length)
    expect(parseStateBackup('{"invalid": true}')).toBeNull()
    expect(parseStateBackup('not-json')).toBeNull()
  })
})
