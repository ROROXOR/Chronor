import { createDemoState } from '../data/seed'
import type { ChronorState } from '../types'

export const STORAGE_KEY = 'chronor_state_v1'

export function isValidChronorState(candidate: unknown): candidate is ChronorState {
  if (!candidate || typeof candidate !== 'object') return false
  const obj = candidate as Record<string, unknown>
  return (
    typeof obj.version === 'number' &&
    typeof obj.settings === 'object' &&
    obj.settings !== null &&
    typeof obj.hourlyProfile === 'object' &&
    obj.hourlyProfile !== null &&
    Array.isArray(obj.tasks) &&
    Array.isArray(obj.deals) &&
    Array.isArray(obj.leaks) &&
    Array.isArray(obj.rewards) &&
    typeof obj.rpg === 'object' &&
    obj.rpg !== null
  )
}

export function loadState(): ChronorState {
  if (typeof window === 'undefined') return createDemoState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDemoState()
    const parsed: unknown = JSON.parse(raw)
    if (isValidChronorState(parsed)) {
      return parsed
    }
    return createDemoState()
  } catch {
    return createDemoState()
  }
}

export function saveState(state: ChronorState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore quota errors gracefully
  }
}

export function serializeStateBackup(state: ChronorState): string {
  return JSON.stringify(
    {
      app: 'Chronor',
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  )
}

export function parseStateBackup(jsonText: string): ChronorState | null {
  try {
    const parsed: unknown = JSON.parse(jsonText)
    if (isValidChronorState(parsed)) return parsed
    if (
      parsed &&
      typeof parsed === 'object' &&
      'state' in parsed &&
      isValidChronorState((parsed as { state: unknown }).state)
    ) {
      return (parsed as { state: ChronorState }).state
    }
    return null
  } catch {
    return null
  }
}
