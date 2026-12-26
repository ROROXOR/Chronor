import { ACHIEVEMENTS_CATALOG } from '../data/catalogs'
import type { ChronorState, EnergyMode, TaskTier } from '../types'
import { computeCashSummary } from './finance'

export interface LevelInfo {
  level: number
  title: string
  currentLevelXp: number
  nextLevelXp: number
  progressPct: number
}

const RANK_TITLES = [
  'Apprenti du Cadran',
  'Veilleur du Temps',
  'Artisan Horloger',
  'Stratège des Minutes',
  'Chasseur de Pépites',
  'Maître des Leviers',
  'Alchimiste d’Or',
  'Souverain du Chronor',
]

/**
 * Progressive XP curve: level 1 starts at 0 XP, each level requires 200 + (level-1)*120 XP.
 */
export function xpRequiredForLevel(level: number): number {
  return 200 + Math.max(0, level - 1) * 120
}

export function computeLevelInfo(totalXp: number): LevelInfo {
  let remaining = Math.max(0, Math.floor(totalXp))
  let level = 1
  while (remaining >= xpRequiredForLevel(level)) {
    remaining -= xpRequiredForLevel(level)
    level += 1
  }
  const nextLevelXp = xpRequiredForLevel(level)
  const titleIndex = Math.min(RANK_TITLES.length - 1, Math.floor((level - 1) / 2))
  return {
    level,
    title: RANK_TITLES[titleIndex],
    currentLevelXp: remaining,
    nextLevelXp,
    progressPct: Math.min(100, Math.round((remaining / nextLevelXp) * 100)),
  }
}

export function taskReward(tier: TaskTier): { ecus: number; xp: number } {
  switch (tier) {
    case 'royal':
      return { ecus: 90, xp: 110 }
    case 'key':
      return { ecus: 40, xp: 50 }
    case 'blitz':
      return { ecus: 15, xp: 20 }
  }
}

export function focusReward(minutes: number, energy: EnergyMode): { ecus: number; xp: number } {
  const safeMin = Math.max(1, Math.round(minutes))
  const multiplier = energy === 'turbo' ? 1.2 : energy === 'eco' ? 1.1 : 1
  const ecus = Math.max(10, Math.round(safeMin * 2.2 * multiplier))
  const xp = Math.max(15, Math.round(safeMin * 2.8 * multiplier))
  return { ecus, xp }
}

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function computeDayDiff(dateKeyA: string, dateKeyB: string): number {
  const a = new Date(`${dateKeyA}T12:00:00Z`).getTime()
  const b = new Date(`${dateKeyB}T12:00:00Z`).getTime()
  return Math.round((b - a) / (24 * 60 * 60 * 1000))
}

export function updateStreak(
  currentStreak: number,
  lastActiveDateKey: string | null,
  todayKey: string
): { streakDays: number; lastActiveDateKey: string } {
  if (!lastActiveDateKey) {
    return { streakDays: 1, lastActiveDateKey: todayKey }
  }
  const diff = computeDayDiff(lastActiveDateKey, todayKey)
  if (diff <= 0) {
    return { streakDays: Math.max(1, currentStreak), lastActiveDateKey }
  }
  if (diff === 1) {
    return { streakDays: currentStreak + 1, lastActiveDateKey: todayKey }
  }
  return { streakDays: 1, lastActiveDateKey: todayKey }
}

export function evaluateNewlyUnlockedAchievements(state: ChronorState): string[] {
  const already = new Set(state.rpg.unlockedAchievements)
  const unlocked: string[] = []

  const totalFocusMin = state.focusSessions.reduce((sum, s) => sum + s.minutes, 0)
  const royalDoneCount = state.tasks.filter((t) => t.tier === 'royal' && t.done).length
  const cashSummary = computeCashSummary(state.deals, state.leaks, 25)
  const cutLeaksCount = state.leaks.filter((l) => l.status === 'cut').length

  const checks: Record<string, boolean> = {
    'first-focus': state.focusSessions.length >= 1,
    'deep-craftsman': totalFocusMin >= 120,
    'royal-slayer': royalDoneCount >= 3,
    'first-flip': cashSummary.soldCount >= 1 && cashSummary.realizedProfitEur > 0,
    'cash-500': cashSummary.realizedProfitEur >= 300,
    'leak-hunter': cutLeaksCount >= 2,
    'impulse-master': state.impulseSavedTotalEur >= 100,
    'market-wolf': state.highScores.marketBestProfitEur >= 350,
    'chrono-sniper':
      state.highScores.chronoBestErrorMs !== null && state.highScores.chronoBestErrorMs <= 120,
    'chime-virtuoso': state.highScores.chimeBestRound >= 6,
    'guilt-free': state.vouchers.length >= 1,
    'evening-ritual': state.checkins.length >= 3,
  }

  for (const def of ACHIEVEMENTS_CATALOG) {
    if (!already.has(def.id) && checks[def.id]) {
      unlocked.push(def.id)
    }
  }
  return unlocked
}
