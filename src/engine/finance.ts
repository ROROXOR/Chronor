import { PLATFORM_RULES } from '../data/catalogs'
import type { CashDeal, SubscriptionLeak } from '../types'

export interface DealMetrics {
  grossRevenue: number
  platformFee: number
  totalCost: number
  netProfit: number
  marginPct: number
  roiPct: number
  hourlyRateEur: number
  isGoldenDeal: boolean
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function computeDealMetrics(deal: Pick<
  CashDeal,
  'platform' | 'buyPrice' | 'sellPrice' | 'shippingCost' | 'otherFees' | 'timeSpentMin'
>, benchmarkHourlyRate = 25): DealMetrics {
  const rule = PLATFORM_RULES[deal.platform]
  const grossRevenue = Math.max(0, deal.sellPrice)
  const platformFee = grossRevenue > 0 ? round2((grossRevenue * rule.ratePct) / 100 + rule.fixedEur) : 0
  const totalCost = round2(
    Math.max(0, deal.buyPrice) + Math.max(0, deal.shippingCost) + Math.max(0, deal.otherFees) + platformFee
  )
  const netProfit = round2(grossRevenue - totalCost)
  const marginPct = grossRevenue > 0 ? round2((netProfit / grossRevenue) * 100) : 0
  const capitalInvested = Math.max(0, deal.buyPrice) + Math.max(0, deal.shippingCost) + Math.max(0, deal.otherFees)
  const roiPct = capitalInvested > 0 ? round2((netProfit / capitalInvested) * 100) : netProfit > 0 ? 100 : 0
  const hours = Math.max(0.05, deal.timeSpentMin / 60)
  const hourlyRateEur = round2(netProfit / hours)
  const isGoldenDeal = netProfit > 0 && hourlyRateEur >= benchmarkHourlyRate

  return {
    grossRevenue,
    platformFee,
    totalCost,
    netProfit,
    marginPct,
    roiPct,
    hourlyRateEur,
    isGoldenDeal,
  }
}

export interface LeakImpact {
  annualCost: number
  lifeHoursPerYear: number
  invested5YearsEur: number
  invested10YearsEur: number
}

/**
 * Future value of a monthly contribution compounded monthly at annualRatePct.
 */
export function futureValueMonthly(monthlyContribution: number, annualRatePct: number, years: number): number {
  const n = Math.max(0, Math.round(years * 12))
  if (n === 0 || monthlyContribution <= 0) return 0
  const r = annualRatePct / 100 / 12
  if (r <= 0) return round2(monthlyContribution * n)
  return round2(monthlyContribution * ((Math.pow(1 + r, n) - 1) / r))
}

export function computeLeakImpact(monthlyCost: number, hourlyRateEur: number, annualYieldPct = 7): LeakImpact {
  const safeCost = Math.max(0, monthlyCost)
  const safeRate = Math.max(1, hourlyRateEur)
  return {
    annualCost: round2(safeCost * 12),
    lifeHoursPerYear: round2((safeCost * 12) / safeRate),
    invested5YearsEur: futureValueMonthly(safeCost, annualYieldPct, 5),
    invested10YearsEur: futureValueMonthly(safeCost, annualYieldPct, 10),
  }
}

export interface ProjectionPoint {
  year: number
  contributedEur: number
  compoundedEur: number
  gainsEur: number
}

export function buildCompoundProjection(
  startingCapitalEur: number,
  monthlyContributionEur: number,
  annualYieldPct: number,
  years: number
): ProjectionPoint[] {
  const points: ProjectionPoint[] = []
  const r = annualYieldPct / 100 / 12
  const safeStart = Math.max(0, startingCapitalEur)
  const safeMonthly = Math.max(0, monthlyContributionEur)

  for (let year = 0; year <= years; year++) {
    const months = year * 12
    const contributedEur = round2(safeStart + safeMonthly * months)
    let compoundedEur: number
    if (months === 0) {
      compoundedEur = round2(safeStart)
    } else if (r <= 0) {
      compoundedEur = contributedEur
    } else {
      const growthFactor = Math.pow(1 + r, months)
      const fvStart = safeStart * growthFactor
      const fvContrib = safeMonthly * ((growthFactor - 1) / r)
      compoundedEur = round2(fvStart + fvContrib)
    }
    points.push({
      year,
      contributedEur,
      compoundedEur,
      gainsEur: round2(Math.max(0, compoundedEur - contributedEur)),
    })
  }
  return points
}

export interface CashSummary {
  realizedProfitEur: number
  pipelinePotentialProfitEur: number
  averageSoldHourlyEur: number
  activeLeaksMonthlyEur: number
  savedLeaksAnnualEur: number
  soldCount: number
}

export function computeCashSummary(
  deals: CashDeal[],
  leaks: SubscriptionLeak[],
  hourlyRateEur: number
): CashSummary {
  let realizedProfitEur = 0
  let pipelinePotentialProfitEur = 0
  let totalSoldMinutes = 0
  let soldCount = 0

  for (const deal of deals) {
    const m = computeDealMetrics(deal, hourlyRateEur)
    if (deal.stage === 'sold') {
      realizedProfitEur += m.netProfit
      totalSoldMinutes += Math.max(5, deal.timeSpentMin)
      soldCount += 1
    } else if (m.netProfit > 0) {
      pipelinePotentialProfitEur += m.netProfit
    }
  }

  const averageSoldHourlyEur =
    totalSoldMinutes > 0 ? round2(realizedProfitEur / (totalSoldMinutes / 60)) : 0

  const activeLeaksMonthlyEur = round2(
    leaks.filter((l) => l.status === 'active').reduce((sum, l) => sum + l.monthlyCost, 0)
  )
  const savedLeaksAnnualEur = round2(
    leaks.filter((l) => l.status === 'cut').reduce((sum, l) => sum + l.monthlyCost * 12, 0)
  )

  return {
    realizedProfitEur: round2(realizedProfitEur),
    pipelinePotentialProfitEur: round2(pipelinePotentialProfitEur),
    averageSoldHourlyEur,
    activeLeaksMonthlyEur,
    savedLeaksAnnualEur,
    soldCount,
  }
}

export function dealsToCsv(deals: CashDeal[], hourlyRateEur: number): string {
  const headers = [
    'Titre',
    'Catégorie',
    'Plateforme',
    'Statut',
    'Achat (€)',
    'Vente (€)',
    'Port (€)',
    'Autres frais (€)',
    'Commission (€)',
    'Profit Net (€)',
    'Marge (%)',
    'ROI (%)',
    'Temps (min)',
    'Taux Horaire (€/h)',
  ]
  const escape = (val: string | number) => `"${String(val).replaceAll('"', '""')}"`
  const rows = deals.map((d) => {
    const m = computeDealMetrics(d, hourlyRateEur)
    return [
      d.title,
      d.category,
      PLATFORM_RULES[d.platform].label,
      d.stage,
      d.buyPrice,
      d.sellPrice,
      d.shippingCost,
      d.otherFees,
      m.platformFee,
      m.netProfit,
      m.marginPct,
      m.roiPct,
      d.timeSpentMin,
      m.hourlyRateEur,
    ]
      .map(escape)
      .join(';')
  })
  return [headers.map(escape).join(';'), ...rows].join('\n')
}
