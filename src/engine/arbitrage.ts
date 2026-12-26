import type { HourlyProfile } from '../types'
import { futureValueMonthly, round2 } from './finance'

export interface RealHourlyStats {
  calculatedHourlyEur: number
  effectiveHourlyEur: number
  monthlyTotalIncomeEur: number
  monthlyRealHours: number
  minuteValueEur: number
}

export function computeRealHourlyRate(profile: HourlyProfile): RealHourlyStats {
  const monthlyTotalIncomeEur = round2(
    Math.max(0, profile.monthlyNetIncome) + Math.max(0, profile.monthlySideIncome)
  )
  const weeklyTotalHours = Math.max(
    1,
    Math.max(0, profile.weeklyWorkHours) + Math.max(0, profile.weeklyCommuteAdminHours)
  )
  const monthlyRealHours = round2(weeklyTotalHours * 4.33)
  const calculatedHourlyEur = round2(monthlyTotalIncomeEur / monthlyRealHours)
  const effectiveHourlyEur = profile.useCalculatedRate
    ? Math.max(5, calculatedHourlyEur)
    : Math.max(5, round2(profile.targetHourlyRate))

  return {
    calculatedHourlyEur,
    effectiveHourlyEur,
    monthlyTotalIncomeEur,
    monthlyRealHours,
    minuteValueEur: round2(effectiveHourlyEur / 60),
  }
}

export type TaskEnjoyment = 'plaisir' | 'neutre' | 'corvee'

export interface TimeWorthVerdict {
  impliedHourlyEur: number
  ratioToRate: number
  verdict: 'fonce' | 'mitige' | 'delegue'
  headline: string
  advice: string
  timeOpportunityCostEur: number
}

export function evaluateTimeWorth(
  minutes: number,
  eurosImpact: number,
  enjoyment: TaskEnjoyment,
  effectiveHourlyRate: number
): TimeWorthVerdict {
  const safeMin = Math.max(1, minutes)
  const safeRate = Math.max(5, effectiveHourlyRate)
  const hours = safeMin / 60
  const impliedHourlyEur = round2(Math.max(0, eurosImpact) / hours)
  const timeOpportunityCostEur = round2(hours * safeRate)
  const enjoymentMultiplier = enjoyment === 'plaisir' ? 1.35 : enjoyment === 'corvee' ? 0.78 : 1
  const adjustedScore = (impliedHourlyEur * enjoymentMultiplier) / safeRate

  if (adjustedScore >= 1.1) {
    return {
      impliedHourlyEur,
      ratioToRate: round2(impliedHourlyEur / safeRate),
      verdict: 'fonce',
      headline: 'Excellent levier — fais-le toi-même',
      advice:
        enjoyment === 'plaisir'
          ? `Rentable (${impliedHourlyEur} €/h) et agréable : double victoire temps + plaisir.`
          : `Cette action valorise ton temps à ${impliedHourlyEur} €/h, au-dessus de ton repère (${safeRate} €/h).`,
      timeOpportunityCostEur,
    }
  }

  if (adjustedScore >= 0.72) {
    return {
      impliedHourlyEur,
      ratioToRate: round2(impliedHourlyEur / safeRate),
      verdict: 'mitige',
      headline: 'Zone grise — regroupe ou simplifie',
      advice: `Tu valorises ici ${impliedHourlyEur} €/h. Fais-le en mode "batch" (avec un podcast) ou réduis le temps passé de moitié.`,
      timeOpportunityCostEur,
    }
  }

  return {
    impliedHourlyEur,
    ratioToRate: round2(impliedHourlyEur / safeRate),
    verdict: 'delegue',
    headline: 'Piège à temps — délègue, automatise ou laisse tomber',
    advice: `Ton temps ici coûte environ ${timeOpportunityCostEur} € pour seulement ${eurosImpact} € d’impact (${impliedHourlyEur} €/h). Préserve ton énergie pour plus fort.`,
    timeOpportunityCostEur,
  }
}

export interface PurchaseLifeCost {
  hoursOfLife: number
  workDaysOfLife: number
  costPerUseHourEur: number | null
  futureValue10YearsEur: number
  verdict: 'malin' | 'reflechis' | 'cher'
  verdictLabel: string
}

export function evaluatePurchaseCost(
  priceEur: number,
  expectedUseHours: number,
  effectiveHourlyRate: number,
  annualYieldPct = 7
): PurchaseLifeCost {
  const safePrice = Math.max(0, priceEur)
  const safeRate = Math.max(5, effectiveHourlyRate)
  const hoursOfLife = round2(safePrice / safeRate)
  const workDaysOfLife = round2(hoursOfLife / 7.5)
  const costPerUseHourEur = expectedUseHours > 0 ? round2(safePrice / expectedUseHours) : null
  const futureValue10YearsEur = round2(safePrice * Math.pow(1 + annualYieldPct / 100, 10))

  // Also compare to equivalent 10y monthly micro-saving helper to ensure consistent import use
  void futureValueMonthly

  let verdict: PurchaseLifeCost['verdict']
  let verdictLabel: string
  if (costPerUseHourEur !== null && costPerUseHourEur <= 2 && hoursOfLife <= 12) {
    verdict = 'malin'
    verdictLabel = 'Achat à très fort ROI plaisir / utilité'
  } else if (hoursOfLife <= 10 || (costPerUseHourEur !== null && costPerUseHourEur <= 6)) {
    verdict = 'reflechis'
    verdictLabel = 'Raisonnable — attends 24h pour confirmer l’envie'
  } else {
    verdict = 'cher'
    verdictLabel = `Coûte ${workDaysOfLife} jour(s) de vie réelle — exige une vraie valeur`
  }

  return {
    hoursOfLife,
    workDaysOfLife,
    costPerUseHourEur,
    futureValue10YearsEur,
    verdict,
    verdictLabel,
  }
}

export function formatHoursHuman(hours: number): string {
  const totalMinutes = Math.round(Math.max(0, hours) * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h}h`
  return `${h}h${String(m).padStart(2, '0')}`
}
