export type NavTab = 'today' | 'arbitrage' | 'cash' | 'arena' | 'progress'

export type ThemeMode = 'light' | 'dark'

export type EnergyMode = 'turbo' | 'cruise' | 'eco'

export type TaskTier = 'royal' | 'key' | 'blitz'

export type TaskCategory = 'temps' | 'cash' | 'perso' | 'fun'

export type PlatformId =
  | 'vinted'
  | 'leboncoin'
  | 'ebay'
  | 'cardmarket'
  | 'stockx'
  | 'malt'
  | 'urssaf_vente'
  | 'urssaf_service'
  | 'direct'

export type DealStage = 'radar' | 'stock' | 'listed' | 'sold'

export type SoundscapeId = 'silence' | 'rain' | 'brown' | 'focus'

export type AttributeKey = 'temps' | 'cash' | 'vitalite' | 'audace'

export type ActivityVibe = 'fun' | 'cash' | 'energie' | 'culture'

export interface TaskItem {
  id: string
  title: string
  tier: TaskTier
  category: TaskCategory
  estimatedMin: number
  potentialEur?: number
  done: boolean
  completedAt?: string
  dateKey: string // YYYY-MM-DD
}

export interface FocusSession {
  id: string
  dateKey: string
  minutes: number
  taskId?: string
  taskTitle?: string
  valueCreatedEur: number
  ecusEarned: number
  completedAt: string
}

export interface HourlyProfile {
  monthlyNetIncome: number
  weeklyWorkHours: number
  weeklyCommuteAdminHours: number
  monthlySideIncome: number
  targetHourlyRate: number // Optional override or desired benchmark
  useCalculatedRate: boolean
}

export interface CashDeal {
  id: string
  title: string
  category: string
  platform: PlatformId
  stage: DealStage
  buyPrice: number
  sellPrice: number
  shippingCost: number
  otherFees: number
  timeSpentMin: number
  notes: string
  createdAt: string
  soldAt?: string
}

export interface SubscriptionLeak {
  id: string
  name: string
  category: string
  monthlyCost: number
  frequencyLabel: string
  status: 'active' | 'cut'
  cutAt?: string
}

export interface SavingsGoal {
  id: string
  title: string
  targetEur: number
  savedEur: number
  horizonLabel: string
}

export interface RewardItem {
  id: string
  title: string
  description: string
  costEcus: number
  category: 'plaisir' | 'loisir' | 'achat' | 'repos'
  timesClaimed: number
}

export interface ClaimedVoucher {
  id: string
  rewardId: string
  title: string
  costEcus: number
  claimedAt: string
  redeemed: boolean
  redeemedAt?: string
}

export interface DailyCheckin {
  dateKey: string
  mood: 1 | 2 | 3 | 4 | 5
  energy: EnergyMode
  winNote: string
  focusMinutes: number
  tasksCompleted: number
  cashLoggedEur: number
  createdAt: string
}

export interface ActivityLogEntry {
  id: string
  timestamp: string
  type: 'task' | 'focus' | 'deal' | 'leak' | 'impulse' | 'game' | 'reward' | 'checkin' | 'wheel'
  title: string
  deltaEcus?: number
  deltaXp?: number
  deltaEur?: number
}

export interface GameHighScores {
  marketBestProfitEur: number
  marketGamesPlayed: number
  chronoBestErrorMs: number | null
  chronoBestReactionMs: number | null
  chronoGamesPlayed: number
  chimeBestRound: number
  chimeGamesPlayed: number
}

export interface CustomWheelActivity {
  id: string
  title: string
  minutes: 5 | 15 | 30
  vibe: ActivityVibe
  bonusText: string
}

export interface RpgState {
  ecus: number
  totalEcusEarned: number
  xp: number
  attributes: Record<AttributeKey, number>
  streakDays: number
  lastActiveDateKey: string | null
  unlockedAchievements: string[]
}

export interface ChronorSettings {
  userName: string
  theme: ThemeMode
  soundEnabled: boolean
  soundscape: SoundscapeId
  soundVolume: number
  defaultFocusMinutes: number
  isDemoData: boolean
}

export interface ChronorState {
  version: number
  settings: ChronorSettings
  energyToday: EnergyMode
  hourlyProfile: HourlyProfile
  tasks: TaskItem[]
  focusSessions: FocusSession[]
  deals: CashDeal[]
  leaks: SubscriptionLeak[]
  goals: SavingsGoal[]
  impulseSavedTotalEur: number
  rewards: RewardItem[]
  vouchers: ClaimedVoucher[]
  checkins: DailyCheckin[]
  activityLog: ActivityLogEntry[]
  highScores: GameHighScores
  customWheelActivities: CustomWheelActivity[]
  rpg: RpgState
}

export interface ToastNotice {
  id: string
  title: string
  detail?: string
  tone: 'gold' | 'emerald' | 'terracotta' | 'neutral'
}
