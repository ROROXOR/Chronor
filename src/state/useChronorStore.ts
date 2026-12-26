import { onAuthStateChanged, type User } from 'firebase/auth'
import { deleteField } from 'firebase/firestore'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ACHIEVEMENTS_CATALOG } from '../data/catalogs'
import { createCleanState, createDemoState } from '../data/seed'
import { computeRealHourlyRate } from '../engine/arbitrage'
import { audioEngine } from '../engine/audio'
import { computeDealMetrics, round2 } from '../engine/finance'
import {
  ensureUserProfileInitialized,
  patchOwnedDoc,
  putOwnedDoc,
  removeOwnedDoc,
  replaceUserWorkspaceState,
  saveUserProfile,
  stateToUserProfileDoc,
  subscribeUserWorkspace,
  type UserProfileDoc,
} from '../engine/firestoreSync'
import {
  computeLevelInfo,
  evaluateNewlyUnlockedAchievements,
  focusReward,
  getTodayDateKey,
  taskReward,
  updateStreak,
} from '../engine/rpg'
import { parseStateBackup } from '../engine/storage'
import {
  auth,
  getStandaloneSignInUrl,
  signInWithGooglePopup,
  signOutUser,
} from '../firebase'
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

function mergeProfileIntoState(prev: ChronorState, profile: UserProfileDoc): ChronorState {
  return {
    ...prev,
    energyToday: profile.energyToday,
    impulseSavedTotalEur: profile.impulseSavedTotalEur,
    hourlyProfile: profile.hourlyProfile,
    rpg: profile.rpg,
    highScores: profile.highScores,
    customWheelActivities: profile.customWheelActivities ?? [],
    settings: {
      ...prev.settings,
      userName: profile.userName,
      theme: profile.theme,
      soundEnabled: profile.soundEnabled,
      soundscape: profile.soundscape,
      soundVolume: profile.soundVolume,
      defaultFocusMinutes: profile.defaultFocusMinutes,
      isDemoData: false,
    },
  }
}

export function useChronorStore() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(null)
  const [authNotice, setAuthNotice] = useState<string | null>(null)

  const [state, setState] = useState<ChronorState>(() => createDemoState())
  const [toasts, setToasts] = useState<ToastNotice[]>([])

  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const [focus, setFocus] = useState<LiveFocusState>(() => ({
    durationMin: 25,
    secondsLeft: 25 * 60,
    running: false,
    linkedTaskId: null,
    linkedTaskTitle: null,
  }))

  const hourlyStats = useMemo(() => computeRealHourlyRate(state.hourlyProfile), [state.hourlyProfile])
  const levelInfo = useMemo(() => computeLevelInfo(state.rpg.xp), [state.rpg.xp])

  const pushToast = useCallback((title: string, detail?: string, tone: ToastNotice['tone'] = 'gold') => {
    const id = uid('toast')
    setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  // Apply light/dark theme attribute immediately
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme
  }, [state.settings.theme])

  // Keep ambient soundscape synced
  useEffect(() => {
    if (focus.running && state.settings.soundEnabled && state.settings.soundscape !== 'silence') {
      audioEngine.startSoundscape(state.settings.soundscape, state.settings.soundVolume)
    } else if (!focus.running && state.settings.soundscape === 'silence') {
      audioEngine.stopSoundscape()
    }
  }, [focus.running, state.settings.soundEnabled, state.settings.soundscape, state.settings.soundVolume])

  // Gate all Firestore listeners strictly inside onAuthStateChanged
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      unsubWorkspace?.()
      unsubWorkspace = null
      setUser(nextUser)
      setAuthReady(true)

      if (!nextUser) {
        setSyncing(false)
        setState((prev) => {
          const preview = createDemoState()
          preview.settings.theme = prev.settings.theme
          return preview
        })
        return
      }

      setAuthFallbackUrl(null)
      setAuthNotice(null)
      setSyncing(true)

      const cleanBase = createCleanState(nextUser.displayName || 'Explorateur')
      cleanBase.settings.theme = stateRef.current.settings.theme
      setState(cleanBase)

      void ensureUserProfileInitialized(nextUser.uid, nextUser.displayName)
        .then((created) => {
          if (created) {
            pushToast(
              'Espace Chronor créé',
              'Ton compte Google est prêt et synchronisé automatiquement.',
              'emerald'
            )
          }
        })
        .catch(() => {
          setAuthNotice('Erreur de synchronisation des données. Recharge la page ou reconnecte-toi.')
        })

      unsubWorkspace = subscribeUserWorkspace(nextUser.uid, {
        onProfile: (profile) => {
          setSyncing(false)
          if (profile) {
            setState((prev) => mergeProfileIntoState(prev, profile))
          }
        },
        onTasks: (tasks) => setState((prev) => ({ ...prev, tasks })),
        onFocusSessions: (focusSessions) => setState((prev) => ({ ...prev, focusSessions })),
        onDeals: (deals) => setState((prev) => ({ ...prev, deals })),
        onLeaks: (leaks) => setState((prev) => ({ ...prev, leaks })),
        onGoals: (goals) => setState((prev) => ({ ...prev, goals })),
        onRewards: (rewards) => setState((prev) => ({ ...prev, rewards })),
        onVouchers: (vouchers) => setState((prev) => ({ ...prev, vouchers })),
        onCheckins: (checkins) => setState((prev) => ({ ...prev, checkins })),
        onActivityLogs: (activityLog) => setState((prev) => ({ ...prev, activityLog })),
        onError: () => {
          setSyncing(false)
          setAuthNotice('Accès aux données momentanément interrompu. Vérifie ta connexion.')
        },
      })
    })

    return () => {
      unsubWorkspace?.()
      unsubAuth()
    }
  }, [pushToast])

  // Sign-In with Google (popup-only + 127.0.0.1 redirect guard + embedded preview fallback)
  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    const outcome = await signInWithGooglePopup()
    if (outcome.user) {
      setAuthFallbackUrl(null)
      setAuthNotice(null)
      await ensureUserProfileInitialized(outcome.user.uid, outcome.user.displayName)
      return outcome.user
    }
    if (outcome.needsBrowserOpen) {
      setAuthFallbackUrl(getStandaloneSignInUrl())
    }
    if (outcome.errorMessage) {
      setAuthNotice(outcome.errorMessage)
      pushToast('Connexion Google requise', outcome.errorMessage, 'terracotta')
    }
    return null
  }, [pushToast])

  const signOutAccount = useCallback(async () => {
    audioEngine.stopSoundscape()
    setFocus((prev) => ({ ...prev, running: false }))
    await signOutUser()
    pushToast('Déconnecté', 'Tu consultes maintenant le mode aperçu.', 'neutral')
  }, [pushToast])

  // Deferred sign-in helper: never falls back to localStorage or synthetic guest IDs
  const requireAuthUser = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser
    return signInWithGoogle()
  }, [signInWithGoogle])

  const persistProfileWithRewards = useCallback(
    async (
      currentUser: User,
      nextStateDraft: ChronorState,
      rewardMeta?: {
        ecus?: number
        xp?: number
        attr?: AttributeKey
        attrDelta?: number
        logEntry?: Omit<ActivityLogEntry, 'id' | 'timestamp'>
      }
    ) => {
      const today = getTodayDateKey()
      const streak = updateStreak(nextStateDraft.rpg.streakDays, nextStateDraft.rpg.lastActiveDateKey, today)

      let ecus = nextStateDraft.rpg.ecus
      let totalEcusEarned = nextStateDraft.rpg.totalEcusEarned
      let xp = nextStateDraft.rpg.xp
      const attributes = { ...nextStateDraft.rpg.attributes }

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

      const candidate: ChronorState = {
        ...nextStateDraft,
        rpg: {
          ...nextStateDraft.rpg,
          ecus,
          totalEcusEarned,
          xp,
          attributes,
          streakDays: streak.streakDays,
          lastActiveDateKey: streak.lastActiveDateKey,
        },
      }

      const newlyUnlocked = evaluateNewlyUnlockedAchievements(candidate)
      let finalState = candidate

      if (newlyUnlocked.length > 0) {
        let bonusEcus = 0
        for (const id of newlyUnlocked) {
          const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id)
          if (def) {
            bonusEcus += def.rewardEcus
            pushToast(`Succès débloqué : ${def.title}`, `+${def.rewardEcus} Écus & +45 XP`, 'gold')
          }
        }
        finalState = {
          ...candidate,
          rpg: {
            ...candidate.rpg,
            ecus: candidate.rpg.ecus + bonusEcus,
            totalEcusEarned: candidate.rpg.totalEcusEarned + bonusEcus,
            xp: candidate.rpg.xp + newlyUnlocked.length * 45,
            unlockedAchievements: [...candidate.rpg.unlockedAchievements, ...newlyUnlocked],
          },
        }
      }

      await saveUserProfile(currentUser.uid, stateToUserProfileDoc(currentUser.uid, finalState))

      if (rewardMeta?.logEntry) {
        const logId = uid('log')
        await putOwnedDoc('activityLogs', logId, currentUser.uid, {
          timestamp: new Date().toISOString(),
          type: rewardMeta.logEntry.type,
          title: rewardMeta.logEntry.title.slice(0, 240),
          deltaEcus: rewardMeta.logEntry.deltaEcus,
          deltaXp: rewardMeta.logEntry.deltaXp,
          deltaEur: rewardMeta.logEntry.deltaEur,
        })
      }
    },
    [pushToast]
  )

  // Focus completion
  const completeFocusSession = useCallback(
    async (minutesCompleted: number, linkedTaskId: string | null, linkedTaskTitle: string | null) => {
      const safeMin = Math.max(1, Math.round(minutesCompleted))
      const valueCreatedEur = round2((safeMin / 60) * hourlyStats.effectiveHourlyEur)
      const { ecus, xp } = focusReward(safeMin, stateRef.current.energyToday)
      const today = getTodayDateKey()

      audioEngine.stopSoundscape()
      audioEngine.playFocusComplete(stateRef.current.settings.soundEnabled)

      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const sessionId = uid('fs')
      const completedAt = new Date().toISOString()
      const newSession = {
        id: sessionId,
        dateKey: today,
        minutes: safeMin,
        taskId: linkedTaskId ?? undefined,
        taskTitle: linkedTaskTitle ? linkedTaskTitle.slice(0, 200) : undefined,
        valueCreatedEur,
        ecusEarned: ecus,
        completedAt,
      }

      await putOwnedDoc('focusSessions', sessionId, currentUser.uid, {
        dateKey: newSession.dateKey,
        minutes: newSession.minutes,
        taskId: newSession.taskId,
        taskTitle: newSession.taskTitle,
        valueCreatedEur: newSession.valueCreatedEur,
        ecusEarned: newSession.ecusEarned,
        completedAt: newSession.completedAt,
      })

      const nextDraft: ChronorState = {
        ...stateRef.current,
        focusSessions: [newSession, ...stateRef.current.focusSessions],
      }

      await persistProfileWithRewards(currentUser, nextDraft, {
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
      })

      pushToast(
        `Session Focus terminée (${safeMin} min)`,
        `+${ecus} Écus · +${xp} XP · ~${valueCreatedEur.toFixed(0)} € de valeur créée`,
        'emerald'
      )
    },
    [hourlyStats.effectiveHourlyEur, persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const completeFocusRef = useRef(completeFocusSession)
  useEffect(() => {
    completeFocusRef.current = completeFocusSession
  }, [completeFocusSession])

  // Global ticking Focus interval
  useEffect(() => {
    if (!focus.running) return
    const timer = window.setInterval(() => {
      setFocus((prev) => {
        if (!prev.running) return prev
        if (prev.secondsLeft <= 1) {
          window.setTimeout(() => {
            void completeFocusRef.current(prev.durationMin, prev.linkedTaskId, prev.linkedTaskTitle)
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
      if (stateRef.current.settings.soundEnabled && stateRef.current.settings.soundscape !== 'silence') {
        audioEngine.startSoundscape(stateRef.current.settings.soundscape, stateRef.current.settings.soundVolume)
      }
    },
    []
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
    void completeFocusSession(elapsedMin, linkedTaskId, linkedTaskTitle)
  }, [completeFocusSession, focus])

  // Preferences (immediate visual toggle, cloud-saved when signed in)
  const toggleTheme = useCallback(() => {
    const nextTheme = stateRef.current.settings.theme === 'light' ? 'dark' : 'light'
    const nextState: ChronorState = {
      ...stateRef.current,
      settings: { ...stateRef.current.settings, theme: nextTheme },
    }
    setState(nextState)
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const toggleSound = useCallback(() => {
    const nextEnabled = !stateRef.current.settings.soundEnabled
    if (!nextEnabled) audioEngine.stopSoundscape()
    const nextState: ChronorState = {
      ...stateRef.current,
      settings: { ...stateRef.current.settings, soundEnabled: nextEnabled },
    }
    setState(nextState)
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const setSoundscape = useCallback((soundscape: SoundscapeId) => {
    const nextState: ChronorState = {
      ...stateRef.current,
      settings: { ...stateRef.current.settings, soundscape },
    }
    setState(nextState)
    if (soundscape === 'silence') {
      audioEngine.stopSoundscape()
    } else if (nextState.settings.soundEnabled) {
      audioEngine.startSoundscape(soundscape, nextState.settings.soundVolume)
    }
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const setSoundVolume = useCallback((volume: number) => {
    const nextState: ChronorState = {
      ...stateRef.current,
      settings: { ...stateRef.current.settings, soundVolume: volume },
    }
    setState(nextState)
    audioEngine.setSoundscapeVolume(volume)
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const setEnergyMode = useCallback((energyToday: EnergyMode) => {
    const nextState: ChronorState = { ...stateRef.current, energyToday }
    setState(nextState)
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const updateUserName = useCallback(
    async (userName: string) => {
      const clean = userName.trim().slice(0, 80) || 'Explorateur'
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const nextState: ChronorState = {
        ...stateRef.current,
        settings: { ...stateRef.current.settings, userName: clean },
      }
      await saveUserProfile(currentUser.uid, stateToUserProfileDoc(currentUser.uid, nextState))
    },
    [requireAuthUser]
  )

  // Tasks (1-3-5)
  const addTask = useCallback(
    async (input: {
      title: string
      tier: TaskTier
      category: TaskCategory
      estimatedMin: number
      potentialEur?: number
    }) => {
      const title = input.title.trim().slice(0, 200)
      if (!title) return
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const taskId = uid('task')
      const today = getTodayDateKey()
      await putOwnedDoc('tasks', taskId, currentUser.uid, {
        title,
        tier: input.tier,
        category: input.category,
        estimatedMin: Math.max(5, Math.min(480, input.estimatedMin)),
        potentialEur: input.potentialEur && input.potentialEur > 0 ? input.potentialEur : undefined,
        done: false,
        dateKey: today,
        createdAt: new Date().toISOString(),
      })
      pushToast('Mission enregistrée', title, 'neutral')
    },
    [pushToast, requireAuthUser]
  )

  const toggleTaskDone = useCallback(
    async (taskId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const target = stateRef.current.tasks.find((t) => t.id === taskId)
      if (!target) return

      const becomingDone = !target.done
      const completedAt = becomingDone ? new Date().toISOString() : undefined

      await patchOwnedDoc('tasks', taskId, {
        done: becomingDone,
        completedAt: becomingDone ? completedAt : deleteField(),
      })

      if (becomingDone) {
        const reward = taskReward(target.tier)
        audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
        const nextDraft: ChronorState = {
          ...stateRef.current,
          tasks: stateRef.current.tasks.map((t) =>
            t.id === taskId ? { ...t, done: true, completedAt } : t
          ),
        }
        await persistProfileWithRewards(currentUser, nextDraft, {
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
        })
        pushToast(`Bravo ! +${reward.ecus} Écus · +${reward.xp} XP`, target.title, 'gold')
      }
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const deleteTask = useCallback(
    async (taskId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await removeOwnedDoc('tasks', taskId)
    },
    [requireAuthUser]
  )

  // Evening check-in
  const saveEveningCheckin = useCallback(
    async (mood: 1 | 2 | 3 | 4 | 5, winNote: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const today = getTodayDateKey()
      const focusMinutes = stateRef.current.focusSessions
        .filter((s) => s.dateKey === today)
        .reduce((sum, s) => sum + s.minutes, 0)
      const tasksCompleted = stateRef.current.tasks.filter((t) => t.dateKey === today && t.done).length
      const alreadyDoneToday = stateRef.current.checkins.some((c) => c.dateKey === today)

      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)

      const checkinDocId = `${currentUser.uid}_${today}`
      const cleanNote = winNote.trim().slice(0, 400) || 'Journée consignée dans le Cadran.'
      const entry = {
        dateKey: today,
        mood,
        energy: stateRef.current.energyToday,
        winNote: cleanNote,
        focusMinutes,
        tasksCompleted,
        cashLoggedEur: 0,
        createdAt: new Date().toISOString(),
      }

      await putOwnedDoc('checkins', checkinDocId, currentUser.uid, entry)

      const nextDraft: ChronorState = {
        ...stateRef.current,
        checkins: [entry, ...stateRef.current.checkins.filter((c) => c.dateKey !== today)],
      }

      if (!alreadyDoneToday) {
        await persistProfileWithRewards(currentUser, nextDraft, {
          ecus: 35,
          xp: 45,
          attr: 'vitalite',
          attrDelta: 4,
          logEntry: {
            type: 'checkin',
            title: `Bilan du soir : ${cleanNote}`,
            deltaEcus: 35,
            deltaXp: 45,
          },
        })
      }

      pushToast(
        alreadyDoneToday ? 'Bilan du soir mis à jour' : 'Bilan du soir validé (+35 Écus)',
        'Ton élan quotidien est enregistré sur ta heatmap.',
        'gold'
      )
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  // Arbitrage
  const updateHourlyProfile = useCallback((patch: Partial<HourlyProfile>) => {
    const nextState: ChronorState = {
      ...stateRef.current,
      hourlyProfile: { ...stateRef.current.hourlyProfile, ...patch },
    }
    setState(nextState)
    if (auth.currentUser) {
      void saveUserProfile(auth.currentUser.uid, stateToUserProfileDoc(auth.currentUser.uid, nextState))
    }
  }, [])

  const recordImpulseResist = useCallback(
    async (itemLabel: string, amountEur: number) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const safeEur = round2(Math.max(1, amountEur))
      const ecus = Math.min(120, Math.max(20, Math.round(safeEur * 0.45)))
      const xp = Math.min(100, Math.max(25, Math.round(safeEur * 0.4)))
      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)

      const firstGoal = stateRef.current.goals[0]
      if (firstGoal) {
        await patchOwnedDoc('goals', firstGoal.id, {
          savedEur: round2(firstGoal.savedEur + safeEur),
        })
      }

      const nextDraft: ChronorState = {
        ...stateRef.current,
        impulseSavedTotalEur: round2(stateRef.current.impulseSavedTotalEur + safeEur),
      }

      await persistProfileWithRewards(currentUser, nextDraft, {
        ecus,
        xp,
        attr: 'cash',
        attrDelta: 4,
        logEntry: {
          type: 'impulse',
          title: `Achat impulsif évité : ${itemLabel.slice(0, 150) || 'Envie passagère'}`,
          deltaEcus: ecus,
          deltaXp: xp,
          deltaEur: safeEur,
        },
      })
      pushToast(`+${safeEur} € gardés dans ton Coffre !`, `Récompense sang-froid : +${ecus} Écus`, 'emerald')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  // Cash Deals
  const addDeal = useCallback(
    async (input: Omit<CashDeal, 'id' | 'createdAt' | 'soldAt'>) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const today = getTodayDateKey()
      const dealId = uid('deal')
      const metrics = computeDealMetrics(input, hourlyStats.effectiveHourlyEur)
      const isSold = input.stage === 'sold'

      if (isSold && metrics.netProfit > 0) {
        audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      }

      const dealDoc = {
        title: input.title.trim().slice(0, 200),
        category: input.category.trim().slice(0, 60),
        platform: input.platform,
        stage: input.stage,
        buyPrice: Math.max(0, input.buyPrice),
        sellPrice: Math.max(0, input.sellPrice),
        shippingCost: Math.max(0, input.shippingCost),
        otherFees: Math.max(0, input.otherFees),
        timeSpentMin: Math.max(1, input.timeSpentMin),
        notes: (input.notes || '').slice(0, 500),
        createdAt: today,
        soldAt: isSold ? today : undefined,
      }

      await putOwnedDoc('deals', dealId, currentUser.uid, dealDoc)

      if (isSold) {
        const firstGoal = stateRef.current.goals[0]
        if (firstGoal && metrics.netProfit > 0) {
          await patchOwnedDoc('goals', firstGoal.id, {
            savedEur: round2(firstGoal.savedEur + metrics.netProfit),
          })
        }
        const nextDraft: ChronorState = {
          ...stateRef.current,
          deals: [{ ...dealDoc, id: dealId }, ...stateRef.current.deals],
        }
        await persistProfileWithRewards(currentUser, nextDraft, {
          ecus: Math.max(30, Math.min(160, Math.round(Math.max(0, metrics.netProfit) * 0.9))),
          xp: 90,
          attr: 'cash',
          attrDelta: 6,
          logEntry: {
            type: 'deal',
            title: `Deal encaissé : ${dealDoc.title}`,
            deltaEur: metrics.netProfit,
            deltaXp: 90,
          },
        })
      }

      pushToast(
        isSold ? `Deal encaissé : +${metrics.netProfit} € nets` : 'Opportunité ajoutée au pipeline',
        `${dealDoc.title} · ${metrics.hourlyRateEur} €/h réel`,
        isSold ? 'emerald' : 'neutral'
      )
    },
    [hourlyStats.effectiveHourlyEur, persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const updateDealStage = useCallback(
    async (dealId: string, stage: DealStage) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const existing = stateRef.current.deals.find((d) => d.id === dealId)
      if (!existing || existing.stage === stage) return

      const metrics = computeDealMetrics(existing, hourlyStats.effectiveHourlyEur)
      const becomingSold = stage === 'sold' && existing.stage !== 'sold'
      const soldAt = stage === 'sold' ? getTodayDateKey() : undefined

      await patchOwnedDoc('deals', dealId, {
        stage,
        soldAt: stage === 'sold' ? soldAt : deleteField(),
      })

      if (becomingSold) {
        audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
        const firstGoal = stateRef.current.goals[0]
        if (firstGoal && metrics.netProfit > 0) {
          await patchOwnedDoc('goals', firstGoal.id, {
            savedEur: round2(firstGoal.savedEur + metrics.netProfit),
          })
        }
        const nextDraft: ChronorState = {
          ...stateRef.current,
          deals: stateRef.current.deals.map((d) =>
            d.id === dealId ? { ...d, stage, soldAt } : d
          ),
        }
        await persistProfileWithRewards(currentUser, nextDraft, {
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
        })
        pushToast(`Vente encaissée ! +${metrics.netProfit} € nets`, `${metrics.hourlyRateEur} €/h réel`, 'emerald')
      }
    },
    [hourlyStats.effectiveHourlyEur, persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const deleteDeal = useCallback(
    async (dealId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await removeOwnedDoc('deals', dealId)
    },
    [requireAuthUser]
  )

  // Subscription Leaks
  const addLeak = useCallback(
    async (input: Omit<SubscriptionLeak, 'id' | 'status' | 'cutAt'>) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const leakId = uid('leak')
      await putOwnedDoc('leaks', leakId, currentUser.uid, {
        name: input.name.trim().slice(0, 140),
        category: input.category.trim().slice(0, 60),
        monthlyCost: Math.max(0.01, input.monthlyCost),
        frequencyLabel: input.frequencyLabel.slice(0, 60),
        status: 'active',
        createdAt: new Date().toISOString(),
      })
    },
    [requireAuthUser]
  )

  const toggleLeakStatus = useCallback(
    async (leakId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const target = stateRef.current.leaks.find((l) => l.id === leakId)
      if (!target) return

      const cutting = target.status === 'active'
      const annual = round2(target.monthlyCost * 12)
      const cutAt = cutting ? getTodayDateKey() : undefined

      await patchOwnedDoc('leaks', leakId, {
        status: cutting ? 'cut' : 'active',
        cutAt: cutting ? cutAt : deleteField(),
      })

      if (cutting) {
        audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
        const nextDraft: ChronorState = {
          ...stateRef.current,
          leaks: stateRef.current.leaks.map((l) =>
            l.id === leakId ? { ...l, status: 'cut', cutAt } : l
          ),
        }
        await persistProfileWithRewards(currentUser, nextDraft, {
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
        })
        pushToast(`Fuite colmatée : +${annual} €/an récupérés !`, '+60 Écus · +70 XP', 'emerald')
      }
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const deleteLeak = useCallback(
    async (leakId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await removeOwnedDoc('leaks', leakId)
    },
    [requireAuthUser]
  )

  // Savings Goals
  const addGoal = useCallback(
    async (input: Omit<SavingsGoal, 'id'>) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const goalId = uid('goal')
      await putOwnedDoc('goals', goalId, currentUser.uid, {
        title: input.title.trim().slice(0, 160),
        targetEur: Math.max(1, input.targetEur),
        savedEur: Math.max(0, input.savedEur),
        horizonLabel: input.horizonLabel.trim().slice(0, 60),
        createdAt: new Date().toISOString(),
      })
    },
    [requireAuthUser]
  )

  const contributeGoal = useCallback(
    async (goalId: string, deltaEur: number) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const target = stateRef.current.goals.find((g) => g.id === goalId)
      if (!target) return
      await patchOwnedDoc('goals', goalId, {
        savedEur: Math.max(0, round2(target.savedEur + deltaEur)),
      })
    },
    [requireAuthUser]
  )

  const deleteGoal = useCallback(
    async (goalId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await removeOwnedDoc('goals', goalId)
    },
    [requireAuthUser]
  )

  // Arena Mini-games & Wheel
  const recordMarketGameResult = useCallback(
    async (profitEur: number, rankLabel: string, bonusEcus: number) => {
      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const nextDraft: ChronorState = {
        ...stateRef.current,
        highScores: {
          ...stateRef.current.highScores,
          marketBestProfitEur: Math.max(stateRef.current.highScores.marketBestProfitEur, profitEur),
          marketGamesPlayed: stateRef.current.highScores.marketGamesPlayed + 1,
        },
      }
      await persistProfileWithRewards(currentUser, nextDraft, {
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
      })
      pushToast(`Marché Express terminé : ${rankLabel}`, `+${bonusEcus} Écus · +45 XP`, 'gold')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const recordChronoResult = useCallback(
    async (errorMs: number | null, reactionMs: number | null) => {
      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const ecus =
        (errorMs !== null && errorMs <= 120) || (reactionMs !== null && reactionMs <= 240) ? 35 : 20

      const prevScores = stateRef.current.highScores
      const nextDraft: ChronorState = {
        ...stateRef.current,
        highScores: {
          ...prevScores,
          chronoBestErrorMs:
            errorMs === null
              ? prevScores.chronoBestErrorMs
              : prevScores.chronoBestErrorMs === null
                ? errorMs
                : Math.min(prevScores.chronoBestErrorMs, errorMs),
          chronoBestReactionMs:
            reactionMs === null
              ? prevScores.chronoBestReactionMs
              : prevScores.chronoBestReactionMs === null
                ? reactionMs
                : Math.min(prevScores.chronoBestReactionMs, reactionMs),
          chronoGamesPlayed: prevScores.chronoGamesPlayed + 1,
        },
      }

      await persistProfileWithRewards(currentUser, nextDraft, {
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
      })
      pushToast('Record Chrono enregistré !', `+${ecus} Écus · +30 XP`, 'gold')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const recordChimeResult = useCallback(
    async (roundReached: number) => {
      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const ecus = Math.min(60, Math.max(15, roundReached * 8))
      const nextDraft: ChronorState = {
        ...stateRef.current,
        highScores: {
          ...stateRef.current.highScores,
          chimeBestRound: Math.max(stateRef.current.highScores.chimeBestRound, roundReached),
          chimeGamesPlayed: stateRef.current.highScores.chimeGamesPlayed + 1,
        },
      }
      await persistProfileWithRewards(currentUser, nextDraft, {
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
      })
      pushToast(`Carillon d’Or — Manche ${roundReached}`, `+${ecus} Écus · +35 XP`, 'gold')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const addCustomWheelActivity = useCallback(
    async (title: string, minutes: 5 | 15 | 30, vibe: ActivityVibe, bonusText: string) => {
      if (!title.trim()) return
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      const nextState: ChronorState = {
        ...stateRef.current,
        customWheelActivities: [
          {
            id: uid('cw'),
            title: title.trim().slice(0, 160),
            minutes,
            vibe,
            bonusText: (bonusText.trim() || 'Idée personnelle ajoutée à ta roue.').slice(0, 200),
          },
          ...stateRef.current.customWheelActivities.slice(0, 49),
        ],
      }
      await saveUserProfile(currentUser.uid, stateToUserProfileDoc(currentUser.uid, nextState))
      pushToast('Idée ajoutée à ta Roue', title.trim(), 'gold')
    },
    [pushToast, requireAuthUser]
  )

  const completeWheelActivity = useCallback(
    async (title: string) => {
      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      const currentUser = await requireAuthUser()
      if (!currentUser) return

      await persistProfileWithRewards(currentUser, stateRef.current, {
        ecus: 25,
        xp: 30,
        attr: 'audace',
        attrDelta: 3,
        logEntry: {
          type: 'wheel',
          title: `Défi Roue accompli : ${title.slice(0, 180)}`,
          deltaEcus: 25,
          deltaXp: 30,
        },
      })
      pushToast('Micro-aventure accomplie !', '+25 Écus · +30 XP', 'gold')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  // Rewards Shop
  const addRewardItem = useCallback(
    async (input: Omit<RewardItem, 'id' | 'timesClaimed'>) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const rewardId = uid('rew')
      await putOwnedDoc('rewards', rewardId, currentUser.uid, {
        title: input.title.trim().slice(0, 160),
        description: input.description.trim().slice(0, 300),
        costEcus: Math.max(10, Math.round(input.costEcus)),
        category: input.category,
        timesClaimed: 0,
        createdAt: new Date().toISOString(),
      })
    },
    [requireAuthUser]
  )

  const deleteRewardItem = useCallback(
    async (rewardId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await removeOwnedDoc('rewards', rewardId)
    },
    [requireAuthUser]
  )

  const claimReward = useCallback(
    async (rewardId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      const item = stateRef.current.rewards.find((r) => r.id === rewardId)
      if (!item) return

      if (stateRef.current.rpg.ecus < item.costEcus) {
        pushToast(
          'Écus insuffisants',
          `Il te manque ${item.costEcus - stateRef.current.rpg.ecus} Écus.`,
          'terracotta'
        )
        return
      }

      audioEngine.playRewardChime(stateRef.current.settings.soundEnabled)
      const voucherId = uid('vch')
      const claimedAt = new Date().toISOString()

      await putOwnedDoc('vouchers', voucherId, currentUser.uid, {
        rewardId: item.id,
        title: item.title.slice(0, 160),
        costEcus: item.costEcus,
        claimedAt,
        redeemed: false,
      })
      await patchOwnedDoc('rewards', item.id, {
        timesClaimed: item.timesClaimed + 1,
      })

      const nextDraft: ChronorState = {
        ...stateRef.current,
        vouchers: [
          {
            id: voucherId,
            rewardId: item.id,
            title: item.title,
            costEcus: item.costEcus,
            claimedAt,
            redeemed: false,
          },
          ...stateRef.current.vouchers,
        ],
        rpg: {
          ...stateRef.current.rpg,
          ecus: stateRef.current.rpg.ecus - item.costEcus,
        },
      }

      await persistProfileWithRewards(currentUser, nextDraft, {
        xp: 25,
        attr: 'vitalite',
        attrDelta: 3,
        logEntry: {
          type: 'reward',
          title: `Bon de plaisir réclamé : ${item.title}`,
          deltaEcus: -item.costEcus,
          deltaXp: 25,
        },
      })
      pushToast('Bon de plaisir débloqué !', `Profite sans culpabilité : ${item.title}`, 'gold')
    },
    [persistProfileWithRewards, pushToast, requireAuthUser]
  )

  const redeemVoucher = useCallback(
    async (voucherId: string) => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return
      await patchOwnedDoc('vouchers', voucherId, {
        redeemed: true,
        redeemedAt: new Date().toISOString(),
      })
    },
    [requireAuthUser]
  )

  // Data Management (Cloud-synced)
  const resetToClean = useCallback(async () => {
    const currentUser = await requireAuthUser()
    if (!currentUser) return
    audioEngine.stopSoundscape()
    setFocus((prev) => ({ ...prev, running: false }))
    const clean = createCleanState(currentUser.displayName || stateRef.current.settings.userName)
    clean.settings.theme = stateRef.current.settings.theme
    await replaceUserWorkspaceState(currentUser.uid, clean)
    pushToast('Atelier réinitialisé', 'Tu pars sur une feuille blanche avec 50 Écus de bienvenue.', 'neutral')
  }, [pushToast, requireAuthUser])

  const loadDemoShowcase = useCallback(async () => {
    const currentUser = await requireAuthUser()
    if (!currentUser) return
    const demo = createDemoState()
    demo.settings.userName = currentUser.displayName || demo.settings.userName
    demo.settings.theme = stateRef.current.settings.theme
    demo.settings.isDemoData = false
    await replaceUserWorkspaceState(currentUser.uid, demo)
    pushToast('Exemples chargés sur ton compte', 'Tu peux les modifier ou repartir à zéro à tout moment.', 'gold')
  }, [pushToast, requireAuthUser])

  const importJsonBackup = useCallback(
    async (jsonText: string): Promise<boolean> => {
      const currentUser = await requireAuthUser()
      if (!currentUser) return false
      const parsed = parseStateBackup(jsonText)
      if (!parsed) {
        pushToast(
          'Import impossible',
          'Le fichier JSON ne correspond pas à une sauvegarde Chronor valide.',
          'terracotta'
        )
        return false
      }
      parsed.settings.isDemoData = false
      await replaceUserWorkspaceState(currentUser.uid, parsed)
      pushToast('Sauvegarde restaurée', 'Toutes tes données ont été synchronisées sur ton compte.', 'emerald')
      return true
    },
    [pushToast, requireAuthUser]
  )

  return {
    user,
    authReady,
    syncing,
    authFallbackUrl,
    authNotice,
    signInWithGoogle,
    signOutAccount,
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
