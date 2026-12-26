import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ACHIEVEMENTS_CATALOG } from '../data/catalogs'
import { createCleanState, createDemoState } from '../data/seed'
import { computeRealHourlyRate } from '../engine/arbitrage'
import { audioEngine } from '../engine/audio'
import { computeDealMetrics, round2 } from '../engine/finance'
import {
  computeLevelInfo,
  evaluateNewlyUnlockedAchievements,
  focusReward,
  getTodayDateKey,
  taskReward,
  updateStreak,
} from '../engine/rpg'
import { loadState, parseStateBackup, saveState } from '../engine/storage'
import type {
  ActivityLogEntry,
  ActivityVibe,
  AttributeKey,
  CashDeal,
  ChronorState,
  DealStage,
  EnergyMode,
  HourlyProfile,
  RewardItem,
  SavingsGoal,
  SoundscapeId,
  SubscriptionLeak,
  TaskCategory,
  TaskTier,
  ToastNotice,
} from '../types'

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export interface LiveFocusState {
  durationMin: number
  secondsLeft: number
  running: boolean
  linkedTaskId: string | null
  linkedTaskTitle: string | null
}

export function useChronorStore() {
  const [state, setState] = useState<ChronorState>(() => loadState())
  const [toasts, setToasts] = useState<ToastNotice[]>([])

  const [focus, setFocus] = useState<LiveFocusState>(() => ({
    durationMin: state.settings.defaultFocusMinutes,
    secondsLeft: state.settings.defaultFocusMinutes * 60,
    running: false,
    linkedTaskId: null,
    linkedTaskTitle: null,
  }))

  const hourlyStats = useMemo(() => computeRealHourlyRate(state.hourlyProfile), [state.hourlyProfile])
  const levelInfo = useMemo(() => computeLevelInfo(state.rpg.xp), [state.rpg.xp])

  const pushToast = useCallback((title: string, detail?: string, tone: ToastNotice['tone'] = 'gold') => {
    const id = uid('toast')
    setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  // Persist to localStorage + sync theme attribute
  useEffect(() => {
    saveState(state)
    document.documentElement.dataset.theme = state.settings.theme
  }, [state])

  // Keep ambient soundscape synced when focus timer runs or soundscape changes
  useEffect(() => {
    if (focus.running && state.settings.soundEnabled && state.settings.soundscape !== 'silence') {
      audioEngine.startSoundscape(state.settings.soundscape, state.settings.soundVolume)
    } else if (!focus.running && state.settings.soundscape === 'silence') {
      audioEngine.stopSoundscape()
    }
  }, [focus.running, state.settings.soundEnabled, state.settings.soundscape, state.settings.soundVolume])

  const applyWithAchievements = useCallback(
    (
      updater: (prev: ChronorState) => ChronorState,
      rewardMeta?: {
        ecus?: number
        xp?: number
        attr?: AttributeKey
        attrDelta?: number
        logEntry?: Omit<ActivityLogEntry, 'id' | 'timestamp'>
      }
    ) => {
      const unlockedNotifications: Array<{ title: string; rewardEcus: number }> = []

      setState((prev) => {
        let next = updater(prev)
        const today = getTodayDateKey()
        const streak = updateStreak(next.rpg.streakDays, next.rpg.lastActiveDateKey, today)

        let ecus = next.rpg.ecus
        let totalEcusEarned = next.rpg.totalEcusEarned
        let xp = next.rpg.xp
        const attributes = { ...next.rpg.attributes }

        if (rewardMeta) {
          if (rewardMeta.ecus && rewardMeta.ecus > 0) {
            ecus += rewardMeta.ecus
            totalEcusEarned += rewardMeta.ecus
          }
          if (rewardMeta.xp && rewardMeta.xp > 0) {
            xp += rewardMeta.xp
          }
          if (rewardMeta.attr && rewardMeta.attrDelta) {
            attributes[rewardMeta.attr] = Math.min(100, attributes[rewardMeta.attr] + rewardMeta.attrDelta)
          }
        }

        const log = rewardMeta?.logEntry
          ? [
              {
                ...rewardMeta.logEntry,
                id: uid('log'),
                timestamp: new Date().toISOString(),
              },
              ...next.activityLog.slice(0, 79),
            ]
          : next.activityLog

        next = {
          ...next,
          activityLog: log,
          rpg: {
            ...next.rpg,
            ecus,
            totalEcusEarned,
            xp,
            attributes,
            streakDays: streak.streakDays,
            lastActiveDateKey: streak.lastActiveDateKey,
          },
        }

        const newlyUnlocked = evaluateNewlyUnlockedAchievements(next)
        if (newlyUnlocked.length > 0) {
          let bonusEcus = 0
          for (const id of newlyUnlocked) {
            const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id)
            if (def) {
              bonusEcus += def.rewardEcus
              unlockedNotifications.push({ title: def.title, rewardEcus: def.rewardEcus })
            }
          }
          next = {
            ...next,
            rpg: {
              ...next.rpg,
              ecus: next.rpg.ecus + bonusEcus,
              totalEcusEarned: next.rpg.totalEcusEarned + bonusEcus,
              xp: next.rpg.xp + newlyUnlocked.length * 45,
              unlockedAchievements: [...next.rpg.unlockedAchievements, ...newlyUnlocked],
            },
          }
        }

        return next
      })

      for (const note of unlockedNotifications) {
        pushToast(`Succès débloqué : ${note.title}`, `+${note.rewardEcus} Écus & +45 XP`, 'gold')
      }
    },
    [pushToast]
  )

  // Complete a Focus session (either naturally reaching 0 or manual early complete >= 1 min)
  const completeFocusSession = useCallback(
    (minutesCompleted: number, linkedTaskId: string | null, linkedTaskTitle: string | null) => {
      const safeMin = Math.max(1, Math.round(minutesCompleted))
      const valueCreatedEur = round2((safeMin / 60) * hourlyStats.effectiveHourlyEur)
      const { ecus, xp } = focusReward(safeMin, state.energyToday)
      const today = getTodayDateKey()

      audioEngine.stopSoundscape()
      audioEngine.playFocusComplete(state.settings.soundEnabled)

      applyWithAchievements(
        (prev) => ({
          ...prev,
          focusSessions: [
            {
              id: uid('fs'),
              dateKey: today,
              minutes: safeMin,
              taskId: linkedTaskId ?? undefined,
              taskTitle: linkedTaskTitle ?? undefined,
              valueCreatedEur,
              ecusEarned: ecus,
              completedAt: new Date().toISOString(),
            },
            ...prev.focusSessions,
          ],
        }),
        {
          ecus,
          xp,
          attr: 'temps',
          attrDelta: Math.max(2, Math.round(safeMin / 10)),
          logEntry: {
            type: 'focus',
            title: linkedTaskTitle
              ? `Focus Forge (${safeMin} min) — ${linkedTaskTitle}`
              : `Session Focus Forge (${safeMin} min)`,
            deltaEcus: ecus,
            deltaXp: xp,
            deltaEur: valueCreatedEur,
          },
        }
      )

      pushToast(
        `Session Focus terminée (${safeMin} min)`,
        `+${ecus} Écus · +${xp} XP · ~${valueCreatedEur.toFixed(0)} € de valeur créée`,
        'emerald'
      )
    },
    [applyWithAchievements, hourlyStats.effectiveHourlyEur, pushToast, state.energyToday, state.settings.soundEnabled]
  )

  const completeFocusRef = useRef(completeFocusSession)
  useEffect(() => {
    completeFocusRef.current = completeFocusSession
  }, [completeFocusSession])

  // Live interval ticker for global Focus timer
  useEffect(() => {
    if (!focus.running) return
    const timer = window.setInterval(() => {
      setFocus((prev) => {
        if (!prev.running) return prev
        if (prev.secondsLeft <= 1) {
          window.setTimeout(() => {
            completeFocusRef.current(prev.durationMin, prev.linkedTaskId, prev.linkedTaskTitle)
          }, 0)
          return {
            ...prev,
            running: false,
            secondsLeft: prev.durationMin * 60,
          }
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 }
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [focus.running])

  // Focus controls
  const startFocus = useCallback(
    (durationMin?: number, taskId?: string | null, taskTitle?: string | null) => {
      setFocus((prev) => {
        const nextDuration = durationMin ?? prev.durationMin
        const resetClock = durationMin !== undefined || prev.secondsLeft <= 0
        return {
          durationMin: nextDuration,
          secondsLeft: resetClock ? nextDuration * 60 : prev.secondsLeft,
          running: true,
          linkedTaskId: taskId !== undefined ? taskId : prev.linkedTaskId,
          linkedTaskTitle: taskTitle !== undefined ? taskTitle : prev.linkedTaskTitle,
        }
      })
      if (state.settings.soundEnabled && state.settings.soundscape !== 'silence') {
        audioEngine.startSoundscape(state.settings.soundscape, state.settings.soundVolume)
      }
    },
    [state.settings.soundEnabled, state.settings.soundVolume, state.settings.soundscape]
  )

  const pauseFocus = useCallback(() => {
    setFocus((prev) => ({ ...prev, running: false }))
    audioEngine.stopSoundscape()
  }, [])

  const resetFocus = useCallback((durationMin?: number) => {
    setFocus((prev) => {
      const mins = durationMin ?? prev.durationMin
      return {
        ...prev,
        durationMin: mins,
        secondsLeft: mins * 60,
        running: false,
      }
    })
    audioEngine.stopSoundscape()
  }, [])

  const finishFocusEarly = useCallback(() => {
    const elapsedSec = focus.durationMin * 60 - focus.secondsLeft
    const elapsedMin = Math.max(1, Math.round(elapsedSec / 60))
    const { linkedTaskId, linkedTaskTitle, durationMin } = focus
    setFocus((prev) => ({
      ...prev,
      running: false,
      secondsLeft: durationMin * 60,
    }))
    completeFocusSession(elapsedMin, linkedTaskId, linkedTaskTitle)
  }, [completeFocusSession, focus])

  // Settings & Theme
  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'light' ? 'dark' : 'light',
      },
    }))
  }, [])

  const toggleSound = useCallback(() => {
    setState((prev) => {
      const nextEnabled = !prev.settings.soundEnabled
      if (!nextEnabled) audioEngine.stopSoundscape()
      return {
        ...prev,
        settings: { ...prev.settings, soundEnabled: nextEnabled },
      }
    })
  }, [])

  const setSoundscape = useCallback(
    (soundscape: SoundscapeId) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, soundscape },
      }))
      if (soundscape === 'silence') {
        audioEngine.stopSoundscape()
      } else if (state.settings.soundEnabled) {
        audioEngine.startSoundscape(soundscape, state.settings.soundVolume)
      }
    },
    [state.settings.soundEnabled, state.settings.soundVolume]
  )

  const setSoundVolume = useCallback((volume: number) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, soundVolume: volume },
    }))
    audioEngine.setSoundscapeVolume(volume)
  }, [])

  const setEnergyMode = useCallback((energyToday: EnergyMode) => {
    setState((prev) => ({ ...prev, energyToday }))
  }, [])

  const updateUserName = useCallback((userName: string) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, userName: userName.trim() || 'Explorateur' },
    }))
  }, [])

  // Tasks (1-3-5)
  const addTask = useCallback(
    (input: {
      title: string
      tier: TaskTier
      category: TaskCategory
      estimatedMin: number
      potentialEur?: number
    }) => {
      const title = input.title.trim()
      if (!title) return
      const today = getTodayDateKey()
      setState((prev) => ({
        ...prev,
        tasks: [
          {
            id: uid('task'),
            title,
            tier: input.tier,
            category: input.category,
            estimatedMin: Math.max(5, input.estimatedMin),
            potentialEur: input.potentialEur && input.potentialEur > 0 ? input.potentialEur : undefined,
            done: false,
            dateKey: today,
          },
          ...prev.tasks,
        ],
      }))
      pushToast('Mission ajoutée au Cadran', title, 'neutral')
    },
    [pushToast]
  )

  const toggleTaskDone = useCallback(
    (taskId: string) => {
      const target = state.tasks.find((t) => t.id === taskId)
      if (!target) return
      const becomingDone = !target.done

      if (becomingDone) {
        const reward = taskReward(target.tier)
        audioEngine.playRewardChime(state.settings.soundEnabled)
        applyWithAchievements(
          (prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, done: true, completedAt: new Date().toISOString() } : t
            ),
          }),
          {
            ecus: reward.ecus,
            xp: reward.xp,
            attr: target.category === 'cash' ? 'cash' : target.category === 'fun' ? 'audace' : 'temps',
            attrDelta: target.tier === 'royal' ? 5 : target.tier === 'key' ? 3 : 1,
            logEntry: {
              type: 'task',
              title: `Mission validée : ${target.title}`,
              deltaEcus: reward.ecus,
              deltaXp: reward.xp,
              deltaEur: target.potentialEur,
            },
          }
        )
        pushToast(`Bravo ! +${reward.ecus} Écus · +${reward.xp} XP`, target.title, 'gold')
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId ? { ...t, done: false, completedAt: undefined } : t
          ),
        }))
      }
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled, state.tasks]
  )

  const deleteTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }))
  }, [])

  // Evening check-in
  const saveEveningCheckin = useCallback(
    (mood: 1 | 2 | 3 | 4 | 5, winNote: string) => {
      const today = getTodayDateKey()
      const focusMinutes = state.focusSessions
        .filter((s) => s.dateKey === today)
        .reduce((sum, s) => sum + s.minutes, 0)
      const tasksCompleted = state.tasks.filter((t) => t.dateKey === today && t.done).length
      const alreadyDoneToday = state.checkins.some((c) => c.dateKey === today)

      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => {
          const entry = {
            dateKey: today,
            mood,
            energy: prev.energyToday,
            winNote: winNote.trim() || 'Journée consignée dans le Cadran.',
            focusMinutes,
            tasksCompleted,
            cashLoggedEur: 0,
            createdAt: new Date().toISOString(),
          }
          const filtered = prev.checkins.filter((c) => c.dateKey !== today)
          return {
            ...prev,
            checkins: [entry, ...filtered],
          }
        },
        alreadyDoneToday
          ? undefined
          : {
              ecus: 35,
              xp: 45,
              attr: 'vitalite',
              attrDelta: 4,
              logEntry: {
                type: 'checkin',
                title: `Bilan du soir : ${winNote.trim() || 'Moment de recul'}`,
                deltaEcus: 35,
                deltaXp: 45,
              },
            }
      )

      pushToast(
        alreadyDoneToday ? 'Bilan du soir mis à jour' : 'Bilan du soir validé (+35 Écus)',
        'Ton élan quotidien est enregistré sur ta heatmap.',
        'gold'
      )
    },
    [applyWithAchievements, pushToast, state.checkins, state.focusSessions, state.settings.soundEnabled, state.tasks]
  )

  // Arbitrage
  const updateHourlyProfile = useCallback((patch: Partial<HourlyProfile>) => {
    setState((prev) => ({
      ...prev,
      hourlyProfile: { ...prev.hourlyProfile, ...patch },
    }))
  }, [])

  const recordImpulseResist = useCallback(
    (itemLabel: string, amountEur: number) => {
      const safeEur = round2(Math.max(1, amountEur))
      const ecus = Math.min(120, Math.max(20, Math.round(safeEur * 0.45)))
      const xp = Math.min(100, Math.max(25, Math.round(safeEur * 0.4)))
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => ({
          ...prev,
          impulseSavedTotalEur: round2(prev.impulseSavedTotalEur + safeEur),
          goals: prev.goals.map((g, i) =>
            i === 0 ? { ...g, savedEur: round2(g.savedEur + safeEur) } : g
          ),
        }),
        {
          ecus,
          xp,
          attr: 'cash',
          attrDelta: 4,
          logEntry: {
            type: 'impulse',
            title: `Achat impulsif évité : ${itemLabel || 'Envie passagère'}`,
            deltaEcus: ecus,
            deltaXp: xp,
            deltaEur: safeEur,
          },
        }
      )
      pushToast(`+${safeEur} € gardés dans ton Coffre !`, `Récompense sang-froid : +${ecus} Écus`, 'emerald')
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled]
  )

  // Cash Deals
  const addDeal = useCallback(
    (input: Omit<CashDeal, 'id' | 'createdAt' | 'soldAt'>) => {
      const today = getTodayDateKey()
      const metrics = computeDealMetrics(input, hourlyStats.effectiveHourlyEur)
      const isSold = input.stage === 'sold'

      if (isSold && metrics.netProfit > 0) {
        audioEngine.playRewardChime(state.settings.soundEnabled)
      }

      applyWithAchievements(
        (prev) => ({
          ...prev,
          deals: [
            {
              ...input,
              id: uid('deal'),
              createdAt: today,
              soldAt: isSold ? today : undefined,
            },
            ...prev.deals,
          ],
          goals:
            isSold && metrics.netProfit > 0
              ? prev.goals.map((g, idx) =>
                  idx === 0 ? { ...g, savedEur: round2(g.savedEur + metrics.netProfit) } : g
                )
              : prev.goals,
        }),
        isSold
          ? {
              ecus: Math.max(30, Math.min(160, Math.round(Math.max(0, metrics.netProfit) * 0.9))),
              xp: 90,
              attr: 'cash',
              attrDelta: 6,
              logEntry: {
                type: 'deal',
                title: `Deal encaissé : ${input.title}`,
                deltaEur: metrics.netProfit,
                deltaXp: 90,
              },
            }
          : undefined
      )

      pushToast(
        isSold ? `Deal encaissé : +${metrics.netProfit} € nets` : 'Opportunité ajoutée au pipeline',
        `${input.title} · ${metrics.hourlyRateEur} €/h réel`,
        isSold ? 'emerald' : 'neutral'
      )
    },
    [applyWithAchievements, hourlyStats.effectiveHourlyEur, pushToast, state.settings.soundEnabled]
  )

  const updateDealStage = useCallback(
    (dealId: string, stage: DealStage) => {
      const existing = state.deals.find((d) => d.id === dealId)
      if (!existing || existing.stage === stage) return
      const metrics = computeDealMetrics(existing, hourlyStats.effectiveHourlyEur)
      const becomingSold = stage === 'sold' && existing.stage !== 'sold'

      if (becomingSold) {
        audioEngine.playRewardChime(state.settings.soundEnabled)
      }

      applyWithAchievements(
        (prev) => ({
          ...prev,
          deals: prev.deals.map((d) =>
            d.id === dealId
              ? { ...d, stage, soldAt: stage === 'sold' ? getTodayDateKey() : undefined }
              : d
          ),
          goals:
            becomingSold && metrics.netProfit > 0
              ? prev.goals.map((g, idx) =>
                  idx === 0 ? { ...g, savedEur: round2(g.savedEur + metrics.netProfit) } : g
                )
              : prev.goals,
        }),
        becomingSold
          ? {
              ecus: Math.max(30, Math.min(160, Math.round(Math.max(0, metrics.netProfit) * 0.9))),
              xp: 95,
              attr: 'cash',
              attrDelta: 6,
              logEntry: {
                type: 'deal',
                title: `Deal encaissé : ${existing.title}`,
                deltaEur: metrics.netProfit,
                deltaXp: 95,
              },
            }
          : undefined
      )

      if (becomingSold) {
        pushToast(`Vente encaissée ! +${metrics.netProfit} € nets`, `${metrics.hourlyRateEur} €/h réel`, 'emerald')
      }
    },
    [applyWithAchievements, hourlyStats.effectiveHourlyEur, pushToast, state.deals, state.settings.soundEnabled]
  )

  const deleteDeal = useCallback((dealId: string) => {
    setState((prev) => ({
      ...prev,
      deals: prev.deals.filter((d) => d.id !== dealId),
    }))
  }, [])

  // Subscription Leaks
  const addLeak = useCallback((input: Omit<SubscriptionLeak, 'id' | 'status' | 'cutAt'>) => {
    setState((prev) => ({
      ...prev,
      leaks: [
        {
          ...input,
          id: uid('leak'),
          status: 'active',
        },
        ...prev.leaks,
      ],
    }))
  }, [])

  const toggleLeakStatus = useCallback(
    (leakId: string) => {
      const target = state.leaks.find((l) => l.id === leakId)
      if (!target) return
      const cutting = target.status === 'active'
      const annual = round2(target.monthlyCost * 12)

      if (cutting) {
        audioEngine.playRewardChime(state.settings.soundEnabled)
      }

      applyWithAchievements(
        (prev) => ({
          ...prev,
          leaks: prev.leaks.map((l) =>
            l.id === leakId
              ? { ...l, status: cutting ? 'cut' : 'active', cutAt: cutting ? getTodayDateKey() : undefined }
              : l
          ),
        }),
        cutting
          ? {
              ecus: 60,
              xp: 70,
              attr: 'cash',
              attrDelta: 5,
              logEntry: {
                type: 'leak',
                title: `Fuite coupée : ${target.name} (+${annual} €/an)`,
                deltaEcus: 60,
                deltaXp: 70,
                deltaEur: annual,
              },
            }
          : undefined
      )

      if (cutting) {
        pushToast(`Fuite colmatée : +${annual} €/an récupérés !`, '+60 Écus · +70 XP', 'emerald')
      }
    },
    [applyWithAchievements, pushToast, state.leaks, state.settings.soundEnabled]
  )

  const deleteLeak = useCallback((leakId: string) => {
    setState((prev) => ({
      ...prev,
      leaks: prev.leaks.filter((l) => l.id !== leakId),
    }))
  }, [])

  // Savings goals
  const addGoal = useCallback((input: Omit<SavingsGoal, 'id'>) => {
    setState((prev) => ({
      ...prev,
      goals: [...prev.goals, { ...input, id: uid('goal') }],
    }))
  }, [])

  const contributeGoal = useCallback((goalId: string, deltaEur: number) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId ? { ...g, savedEur: Math.max(0, round2(g.savedEur + deltaEur)) } : g
      ),
    }))
  }, [])

  const deleteGoal = useCallback((goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }))
  }, [])

  // Mini-games & Wheel
  const recordMarketGameResult = useCallback(
    (profitEur: number, rankLabel: string, bonusEcus: number) => {
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => ({
          ...prev,
          highScores: {
            ...prev.highScores,
            marketBestProfitEur: Math.max(prev.highScores.marketBestProfitEur, profitEur),
            marketGamesPlayed: prev.highScores.marketGamesPlayed + 1,
          },
        }),
        {
          ecus: bonusEcus,
          xp: 45,
          attr: 'audace',
          attrDelta: 4,
          logEntry: {
            type: 'game',
            title: `Marché Express : ${profitEur >= 0 ? '+' : ''}${profitEur} € (${rankLabel})`,
            deltaEcus: bonusEcus,
            deltaXp: 45,
          },
        }
      )
      pushToast(`Marché Express terminé : ${rankLabel}`, `+${bonusEcus} Écus · +45 XP`, 'gold')
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled]
  )

  const recordChronoResult = useCallback(
    (errorMs: number | null, reactionMs: number | null) => {
      const ecus =
        (errorMs !== null && errorMs <= 120) || (reactionMs !== null && reactionMs <= 240) ? 35 : 20
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => ({
          ...prev,
          highScores: {
            ...prev.highScores,
            chronoBestErrorMs:
              errorMs === null
                ? prev.highScores.chronoBestErrorMs
                : prev.highScores.chronoBestErrorMs === null
                  ? errorMs
                  : Math.min(prev.highScores.chronoBestErrorMs, errorMs),
            chronoBestReactionMs:
              reactionMs === null
                ? prev.highScores.chronoBestReactionMs
                : prev.highScores.chronoBestReactionMs === null
                  ? reactionMs
                  : Math.min(prev.highScores.chronoBestReactionMs, reactionMs),
            chronoGamesPlayed: prev.highScores.chronoGamesPlayed + 1,
          },
        }),
        {
          ecus,
          xp: 30,
          attr: 'audace',
          attrDelta: 3,
          logEntry: {
            type: 'game',
            title:
              errorMs !== null
                ? `Chrono-Précision : écart de ${errorMs} ms`
                : `Réflexe Horloger : ${reactionMs} ms`,
            deltaEcus: ecus,
            deltaXp: 30,
          },
        }
      )
      pushToast(`Record Chrono enregistré !`, `+${ecus} Écus · +30 XP`, 'gold')
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled]
  )

  const recordChimeResult = useCallback(
    (roundReached: number) => {
      const ecus = Math.min(60, Math.max(15, roundReached * 8))
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => ({
          ...prev,
          highScores: {
            ...prev.highScores,
            chimeBestRound: Math.max(prev.highScores.chimeBestRound, roundReached),
            chimeGamesPlayed: prev.highScores.chimeGamesPlayed + 1,
          },
        }),
        {
          ecus,
          xp: 35,
          attr: 'vitalite',
          attrDelta: 3,
          logEntry: {
            type: 'game',
            title: `Carillon d’Or : manche ${roundReached} atteinte`,
            deltaEcus: ecus,
            deltaXp: 35,
          },
        }
      )
      pushToast(`Carillon d’Or — Manche ${roundReached}`, `+${ecus} Écus · +35 XP`, 'gold')
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled]
  )

  const addCustomWheelActivity = useCallback(
    (title: string, minutes: 5 | 15 | 30, vibe: ActivityVibe, bonusText: string) => {
      if (!title.trim()) return
      setState((prev) => ({
        ...prev,
        customWheelActivities: [
          {
            id: uid('cw'),
            title: title.trim(),
            minutes,
            vibe,
            bonusText: bonusText.trim() || 'Idée personnelle ajoutée à ta roue.',
          },
          ...prev.customWheelActivities,
        ],
      }))
    },
    []
  )

  const completeWheelActivity = useCallback(
    (title: string) => {
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements((prev) => prev, {
        ecus: 25,
        xp: 30,
        attr: 'audace',
        attrDelta: 3,
        logEntry: {
          type: 'wheel',
          title: `Défi Roue accompli : ${title}`,
          deltaEcus: 25,
          deltaXp: 30,
        },
      })
      pushToast('Micro-aventure accomplie !', '+25 Écus · +30 XP', 'gold')
    },
    [applyWithAchievements, pushToast, state.settings.soundEnabled]
  )

  // Rewards Shop
  const addRewardItem = useCallback((input: Omit<RewardItem, 'id' | 'timesClaimed'>) => {
    setState((prev) => ({
      ...prev,
      rewards: [...prev.rewards, { ...input, id: uid('rew'), timesClaimed: 0 }],
    }))
  }, [])

  const deleteRewardItem = useCallback((rewardId: string) => {
    setState((prev) => ({
      ...prev,
      rewards: prev.rewards.filter((r) => r.id !== rewardId),
    }))
  }, [])

  const claimReward = useCallback(
    (rewardId: string) => {
      const item = state.rewards.find((r) => r.id === rewardId)
      if (!item) return
      if (state.rpg.ecus < item.costEcus) {
        pushToast('Écus insuffisants', `Il te manque ${item.costEcus - state.rpg.ecus} Écus.`, 'terracotta')
        return
      }
      audioEngine.playRewardChime(state.settings.soundEnabled)
      applyWithAchievements(
        (prev) => ({
          ...prev,
          rpg: {
            ...prev.rpg,
            ecus: prev.rpg.ecus - item.costEcus,
          },
          rewards: prev.rewards.map((r) =>
            r.id === rewardId ? { ...r, timesClaimed: r.timesClaimed + 1 } : r
          ),
          vouchers: [
            {
              id: uid('vch'),
              rewardId: item.id,
              title: item.title,
              costEcus: item.costEcus,
              claimedAt: new Date().toISOString(),
              redeemed: false,
            },
            ...prev.vouchers,
          ],
        }),
        {
          xp: 25,
          attr: 'vitalite',
          attrDelta: 3,
          logEntry: {
            type: 'reward',
            title: `Bon de plaisir réclamé : ${item.title}`,
            deltaEcus: -item.costEcus,
            deltaXp: 25,
          },
        }
      )
      pushToast('Bon de plaisir débloqué !', `Profite sans culpabilité : ${item.title}`, 'gold')
    },
    [applyWithAchievements, pushToast, state.rewards, state.rpg.ecus, state.settings.soundEnabled]
  )

  const redeemVoucher = useCallback((voucherId: string) => {
    setState((prev) => ({
      ...prev,
      vouchers: prev.vouchers.map((v) =>
        v.id === voucherId ? { ...v, redeemed: true, redeemedAt: new Date().toISOString() } : v
      ),
    }))
  }, [])

  // Data Sovereignty
  const resetToClean = useCallback(() => {
    audioEngine.stopSoundscape()
    setFocus((prev) => ({ ...prev, running: false }))
    const clean = createCleanState(state.settings.userName)
    clean.settings.theme = state.settings.theme
    setState(clean)
    pushToast('Atelier réinitialisé', 'Tu pars sur une feuille blanche avec 50 Écus de bienvenue.', 'neutral')
  }, [pushToast, state.settings.theme, state.settings.userName])

  const loadDemoShowcase = useCallback(() => {
    const demo = createDemoState()
    demo.settings.theme = state.settings.theme
    setState(demo)
    pushToast('Mode Vitrine chargé', 'Explore toutes les données d’exemple de Chronor.', 'gold')
  }, [pushToast, state.settings.theme])

  const importJsonBackup = useCallback(
    (jsonText: string): boolean => {
      const parsed = parseStateBackup(jsonText)
      if (!parsed) {
        pushToast('Import impossible', 'Le fichier JSON ne correspond pas à une sauvegarde Chronor valide.', 'terracotta')
        return false
      }
      setState(parsed)
      pushToast('Sauvegarde restaurée', 'Toutes tes données locales ont été importées.', 'emerald')
      return true
    },
    [pushToast]
  )

  return {
    state,
    toasts,
    focus,
    hourlyStats,
    levelInfo,
    startFocus,
    pauseFocus,
    resetFocus,
    finishFocusEarly,
    toggleTheme,
    toggleSound,
    setSoundscape,
    setSoundVolume,
    setEnergyMode,
    updateUserName,
    addTask,
    toggleTaskDone,
    deleteTask,
    saveEveningCheckin,
    updateHourlyProfile,
    recordImpulseResist,
    addDeal,
    updateDealStage,
    deleteDeal,
    addLeak,
    toggleLeakStatus,
    deleteLeak,
    addGoal,
    contributeGoal,
    deleteGoal,
    recordMarketGameResult,
    recordChronoResult,
    recordChimeResult,
    addCustomWheelActivity,
    completeWheelActivity,
    addRewardItem,
    deleteRewardItem,
    claimReward,
    redeemVoucher,
    resetToClean,
    loadDemoShowcase,
    importJsonBackup,
  }
}

export type ChronorStore = ReturnType<typeof useChronorStore>
