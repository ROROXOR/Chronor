import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import { createCleanState } from '../data/seed'
import { OperationType, db, handleFirestoreError } from '../firebase'
import type {
  ActivityLogEntry,
  CashDeal,
  ChronorState,
  ClaimedVoucher,
  CustomWheelActivity,
  DailyCheckin,
  EnergyMode,
  FocusSession,
  GameHighScores,
  HourlyProfile,
  RewardItem,
  RpgState,
  SavingsGoal,
  SoundscapeId,
  SubscriptionLeak,
  TaskItem,
  ThemeMode,
} from '../types'

export interface UserProfileDoc {
  ownerId: string
  userName: string
  theme: ThemeMode
  soundEnabled: boolean
  soundscape: SoundscapeId
  soundVolume: number
  defaultFocusMinutes: number
  energyToday: EnergyMode
  impulseSavedTotalEur: number
  hourlyProfile: HourlyProfile
  rpg: RpgState
  highScores: GameHighScores
  customWheelActivities: CustomWheelActivity[]
  updatedAt: string
}

const USER_COLLECTIONS = [
  'tasks',
  'focusSessions',
  'deals',
  'leaks',
  'goals',
  'rewards',
  'vouchers',
  'checkins',
  'activityLogs',
] as const

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen)
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) out[key] = val
  }
  return out
}

export function stateToUserProfileDoc(uid: string, state: ChronorState): UserProfileDoc {
  return {
    ownerId: uid,
    userName: clampStr(state.settings.userName || 'Explorateur', 80),
    theme: state.settings.theme,
    soundEnabled: state.settings.soundEnabled,
    soundscape: state.settings.soundscape,
    soundVolume: state.settings.soundVolume,
    defaultFocusMinutes: state.settings.defaultFocusMinutes,
    energyToday: state.energyToday,
    impulseSavedTotalEur: state.impulseSavedTotalEur,
    hourlyProfile: state.hourlyProfile,
    rpg: state.rpg,
    highScores: state.highScores,
    customWheelActivities: state.customWheelActivities.slice(0, 60),
    updatedAt: new Date().toISOString(),
  }
}

const pendingProfileInits = new Map<string, Promise<boolean>>()

export async function ensureUserProfileInitialized(
  uid: string,
  displayName?: string | null
): Promise<boolean> {
  const existing = pendingProfileInits.get(uid)
  if (existing) return existing

  const run = (async () => {
    const profileRef = doc(db, 'userProfiles', uid)
    try {
      const snap = await getDocFromServer(profileRef)
      if (snap.exists()) return false
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('the client is offline')) {
        console.error('Firestore offline check: vérifie la configuration chronor-db et la connexion réseau.')
      }
      handleFirestoreError(err, OperationType.GET, `userProfiles/${uid}`)
    }

    const starter = createCleanState(clampStr(displayName || 'Explorateur', 80))
    const batch = writeBatch(db)
    batch.set(profileRef, stateToUserProfileDoc(uid, starter))

    const nowIso = new Date().toISOString()
    for (const goal of starter.goals) {
      batch.set(doc(db, 'goals', `${uid}_${goal.id}`), {
        ownerId: uid,
        title: clampStr(goal.title, 160),
        targetEur: goal.targetEur,
        savedEur: goal.savedEur,
        horizonLabel: clampStr(goal.horizonLabel, 60),
        createdAt: nowIso,
      })
    }
    for (const reward of starter.rewards) {
      batch.set(doc(db, 'rewards', `${uid}_${reward.id}`), {
        ownerId: uid,
        title: clampStr(reward.title, 160),
        description: clampStr(reward.description, 300),
        costEcus: reward.costEcus,
        category: reward.category,
        timesClaimed: reward.timesClaimed,
        createdAt: nowIso,
      })
    }

    try {
      await batch.commit()
      return true
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userProfiles/${uid}`)
    }
  })()

  pendingProfileInits.set(uid, run)
  try {
    return await run
  } finally {
    pendingProfileInits.delete(uid)
  }
}

export interface SyncCallbacks {
  onProfile: (profile: UserProfileDoc | null) => void
  onTasks: (items: TaskItem[]) => void
  onFocusSessions: (items: FocusSession[]) => void
  onDeals: (items: CashDeal[]) => void
  onLeaks: (items: SubscriptionLeak[]) => void
  onGoals: (items: SavingsGoal[]) => void
  onRewards: (items: RewardItem[]) => void
  onVouchers: (items: ClaimedVoucher[]) => void
  onCheckins: (items: DailyCheckin[]) => void
  onActivityLogs: (items: ActivityLogEntry[]) => void
  onError: (err: unknown) => void
}

export function subscribeUserWorkspace(uid: string, cb: SyncCallbacks): Unsubscribe {
  const unsubs: Unsubscribe[] = []

  unsubs.push(
    onSnapshot(
      doc(db, 'userProfiles', uid),
      (snap) => {
        cb.onProfile(snap.exists() ? (snap.data() as UserProfileDoc) : null)
      },
      (err) => {
        cb.onError(err)
        try {
          handleFirestoreError(err, OperationType.GET, `userProfiles/${uid}`)
        } catch {
          // surfaced via cb.onError
        }
      }
    )
  )

  const watchOwned = <T extends { id: string }>(
    colName: (typeof USER_COLLECTIONS)[number],
    mapper: (id: string, data: Record<string, unknown>) => T,
    onData: (items: T[]) => void
  ) => {
    const q = query(collection(db, colName), where('ownerId', '==', uid))
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>))
          onData(rows)
        },
        (err) => {
          cb.onError(err)
          try {
            handleFirestoreError(err, OperationType.LIST, colName)
          } catch {
            // surfaced via cb.onError
          }
        }
      )
    )
  }

  watchOwned(
    'tasks',
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      tier: d.tier as TaskItem['tier'],
      category: d.category as TaskItem['category'],
      estimatedMin: Number(d.estimatedMin ?? 15),
      potentialEur: typeof d.potentialEur === 'number' ? d.potentialEur : undefined,
      done: Boolean(d.done),
      completedAt: typeof d.completedAt === 'string' ? d.completedAt : undefined,
      dateKey: String(d.dateKey ?? ''),
    }),
    (items) =>
      cb.onTasks(
        items.sort((a, b) => Number(a.done) - Number(b.done) || b.dateKey.localeCompare(a.dateKey))
      )
  )

  watchOwned(
    'focusSessions',
    (id, d) => ({
      id,
      dateKey: String(d.dateKey ?? ''),
      minutes: Number(d.minutes ?? 25),
      taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
      taskTitle: typeof d.taskTitle === 'string' ? d.taskTitle : undefined,
      valueCreatedEur: Number(d.valueCreatedEur ?? 0),
      ecusEarned: Number(d.ecusEarned ?? 0),
      completedAt: String(d.completedAt ?? ''),
    }),
    (items) => cb.onFocusSessions(items.sort((a, b) => b.completedAt.localeCompare(a.completedAt)))
  )

  watchOwned(
    'deals',
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      category: String(d.category ?? ''),
      platform: d.platform as CashDeal['platform'],
      stage: d.stage as CashDeal['stage'],
      buyPrice: Number(d.buyPrice ?? 0),
      sellPrice: Number(d.sellPrice ?? 0),
      shippingCost: Number(d.shippingCost ?? 0),
      otherFees: Number(d.otherFees ?? 0),
      timeSpentMin: Number(d.timeSpentMin ?? 30),
      notes: String(d.notes ?? ''),
      createdAt: String(d.createdAt ?? ''),
      soldAt: typeof d.soldAt === 'string' ? d.soldAt : undefined,
    }),
    (items) => cb.onDeals(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  )

  watchOwned(
    'leaks',
    (id, d) => ({
      id,
      name: String(d.name ?? ''),
      category: String(d.category ?? ''),
      monthlyCost: Number(d.monthlyCost ?? 0),
      frequencyLabel: String(d.frequencyLabel ?? 'Mensuel'),
      status: d.status as SubscriptionLeak['status'],
      cutAt: typeof d.cutAt === 'string' ? d.cutAt : undefined,
    }),
    (items) => cb.onLeaks(items.sort((a, b) => (a.status === b.status ? b.monthlyCost - a.monthlyCost : a.status === 'active' ? -1 : 1)))
  )

  watchOwned(
    'goals',
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      targetEur: Number(d.targetEur ?? 500),
      savedEur: Number(d.savedEur ?? 0),
      horizonLabel: String(d.horizonLabel ?? ''),
    }),
    cb.onGoals
  )

  watchOwned(
    'rewards',
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      description: String(d.description ?? ''),
      costEcus: Number(d.costEcus ?? 100),
      category: d.category as RewardItem['category'],
      timesClaimed: Number(d.timesClaimed ?? 0),
    }),
    (items) => cb.onRewards(items.sort((a, b) => a.costEcus - b.costEcus))
  )

  watchOwned(
    'vouchers',
    (id, d) => ({
      id,
      rewardId: String(d.rewardId ?? ''),
      title: String(d.title ?? ''),
      costEcus: Number(d.costEcus ?? 0),
      claimedAt: String(d.claimedAt ?? ''),
      redeemed: Boolean(d.redeemed),
      redeemedAt: typeof d.redeemedAt === 'string' ? d.redeemedAt : undefined,
    }),
    (items) =>
      cb.onVouchers(
        items.sort((a, b) => Number(a.redeemed) - Number(b.redeemed) || b.claimedAt.localeCompare(a.claimedAt))
      )
  )

  watchOwned(
    'checkins',
    (id, d) => ({
      id,
      dateKey: String(d.dateKey ?? ''),
      mood: Number(d.mood ?? 4) as DailyCheckin['mood'],
      energy: d.energy as EnergyMode,
      winNote: String(d.winNote ?? ''),
      focusMinutes: Number(d.focusMinutes ?? 0),
      tasksCompleted: Number(d.tasksCompleted ?? 0),
      cashLoggedEur: Number(d.cashLoggedEur ?? 0),
      createdAt: String(d.createdAt ?? ''),
    }),
    (items) => cb.onCheckins(items.sort((a, b) => b.dateKey.localeCompare(a.dateKey)))
  )

  watchOwned(
    'activityLogs',
    (id, d) => ({
      id,
      timestamp: String(d.timestamp ?? ''),
      type: d.type as ActivityLogEntry['type'],
      title: String(d.title ?? ''),
      deltaEcus: typeof d.deltaEcus === 'number' ? d.deltaEcus : undefined,
      deltaXp: typeof d.deltaXp === 'number' ? d.deltaXp : undefined,
      deltaEur: typeof d.deltaEur === 'number' ? d.deltaEur : undefined,
    }),
    (items) => cb.onActivityLogs(items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 80))
  )

  return () => {
    for (const unsub of unsubs) unsub()
  }
}

export async function saveUserProfile(uid: string, profile: UserProfileDoc): Promise<void> {
  const path = `userProfiles/${uid}`
  try {
    await setDoc(doc(db, 'userProfiles', uid), {
      ...profile,
      ownerId: uid,
      userName: clampStr(profile.userName || 'Explorateur', 80),
      updatedAt: new Date().toISOString(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path)
  }
}

export async function putOwnedDoc(
  colName: (typeof USER_COLLECTIONS)[number],
  docId: string,
  uid: string,
  payload: Record<string, unknown>
): Promise<void> {
  const path = `${colName}/${docId}`
  try {
    await setDoc(doc(db, colName, docId), stripUndefined({ ...payload, ownerId: uid }))
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path)
  }
}

export async function patchOwnedDoc(
  colName: (typeof USER_COLLECTIONS)[number],
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const path = `${colName}/${docId}`
  try {
    await updateDoc(doc(db, colName, docId), stripUndefined(payload))
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function removeOwnedDoc(
  colName: (typeof USER_COLLECTIONS)[number],
  docId: string
): Promise<void> {
  const path = `${colName}/${docId}`
  try {
    await deleteDoc(doc(db, colName, docId))
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path)
  }
}

/**
 * Replaces all Firestore data for a signed-in user (used for JSON backup import,
 * loading showcase examples, or resetting to a clean workspace).
 */
export async function replaceUserWorkspaceState(uid: string, nextState: ChronorState): Promise<void> {
  try {
    // 1. Delete existing user-owned documents across all collections
    for (const colName of USER_COLLECTIONS) {
      const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', uid)))
      if (!snap.empty) {
        const batch = writeBatch(db)
        for (const d of snap.docs) {
          batch.delete(d.ref)
        }
        await batch.commit()
      }
    }

    // 2. Write profile and all documents from nextState
    const batch = writeBatch(db)
    const nowIso = new Date().toISOString()

    batch.set(doc(db, 'userProfiles', uid), stateToUserProfileDoc(uid, nextState))

    for (const t of nextState.tasks.slice(0, 120)) {
      batch.set(
        doc(db, 'tasks', `${uid}_${t.id}`),
        stripUndefined({
          ownerId: uid,
          title: clampStr(t.title, 200),
          tier: t.tier,
          category: t.category,
          estimatedMin: t.estimatedMin,
          potentialEur: t.potentialEur,
          done: t.done,
          completedAt: t.completedAt,
          dateKey: t.dateKey,
          createdAt: nowIso,
        })
      )
    }

    for (const s of nextState.focusSessions.slice(0, 100)) {
      batch.set(
        doc(db, 'focusSessions', `${uid}_${s.id}`),
        stripUndefined({
          ownerId: uid,
          dateKey: s.dateKey,
          minutes: s.minutes,
          taskId: s.taskId,
          taskTitle: s.taskTitle ? clampStr(s.taskTitle, 200) : undefined,
          valueCreatedEur: s.valueCreatedEur,
          ecusEarned: s.ecusEarned,
          completedAt: s.completedAt,
        })
      )
    }

    for (const d of nextState.deals.slice(0, 120)) {
      batch.set(
        doc(db, 'deals', `${uid}_${d.id}`),
        stripUndefined({
          ownerId: uid,
          title: clampStr(d.title, 200),
          category: clampStr(d.category, 60),
          platform: d.platform,
          stage: d.stage,
          buyPrice: d.buyPrice,
          sellPrice: d.sellPrice,
          shippingCost: d.shippingCost,
          otherFees: d.otherFees,
          timeSpentMin: d.timeSpentMin,
          notes: clampStr(d.notes || '', 500),
          createdAt: d.createdAt || nowIso.slice(0, 10),
          soldAt: d.soldAt,
        })
      )
    }

    for (const l of nextState.leaks.slice(0, 80)) {
      batch.set(
        doc(db, 'leaks', `${uid}_${l.id}`),
        stripUndefined({
          ownerId: uid,
          name: clampStr(l.name, 140),
          category: clampStr(l.category, 60),
          monthlyCost: l.monthlyCost,
          frequencyLabel: clampStr(l.frequencyLabel, 60),
          status: l.status,
          cutAt: l.cutAt,
          createdAt: nowIso,
        })
      )
    }

    for (const g of nextState.goals.slice(0, 40)) {
      batch.set(doc(db, 'goals', `${uid}_${g.id}`), {
        ownerId: uid,
        title: clampStr(g.title, 160),
        targetEur: g.targetEur,
        savedEur: g.savedEur,
        horizonLabel: clampStr(g.horizonLabel, 60),
        createdAt: nowIso,
      })
    }

    for (const r of nextState.rewards.slice(0, 40)) {
      batch.set(doc(db, 'rewards', `${uid}_${r.id}`), {
        ownerId: uid,
        title: clampStr(r.title, 160),
        description: clampStr(r.description, 300),
        costEcus: r.costEcus,
        category: r.category,
        timesClaimed: r.timesClaimed,
        createdAt: nowIso,
      })
    }

    for (const v of nextState.vouchers.slice(0, 60)) {
      batch.set(
        doc(db, 'vouchers', `${uid}_${v.id}`),
        stripUndefined({
          ownerId: uid,
          rewardId: v.rewardId,
          title: clampStr(v.title, 160),
          costEcus: v.costEcus,
          claimedAt: v.claimedAt,
          redeemed: v.redeemed,
          redeemedAt: v.redeemedAt,
        })
      )
    }

    for (const c of nextState.checkins.slice(0, 100)) {
      batch.set(doc(db, 'checkins', `${uid}_${c.dateKey}`), {
        ownerId: uid,
        dateKey: c.dateKey,
        mood: c.mood,
        energy: c.energy,
        winNote: clampStr(c.winNote, 400),
        focusMinutes: c.focusMinutes,
        tasksCompleted: c.tasksCompleted,
        cashLoggedEur: c.cashLoggedEur,
        createdAt: c.createdAt,
      })
    }

    for (const log of nextState.activityLog.slice(0, 60)) {
      batch.set(
        doc(db, 'activityLogs', `${uid}_${log.id}`),
        stripUndefined({
          ownerId: uid,
          timestamp: log.timestamp,
          type: log.type,
          title: clampStr(log.title, 240),
          deltaEcus: log.deltaEcus,
          deltaXp: log.deltaXp,
          deltaEur: log.deltaEur,
        })
      )
    }

    await batch.commit()
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userProfiles/${uid}`)
  }
}
