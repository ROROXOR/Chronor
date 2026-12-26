import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import firebaseConfig from '../firebase-applet-config.json'

const app = initializeApp(firebaseConfig)

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId)
export const auth = getAuth(app)

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const

export type OperationType = (typeof OperationType)[keyof typeof OperationType]

export interface FirestoreErrorInfo {
  error: string
  operationType: OperationType
  path: string | null
  authInfo: {
    userId?: string | null
    email?: string | null
    emailVerified?: boolean | null
    isAnonymous?: boolean | null
    tenantId?: string | null
    providerInfo?: { providerId?: string | null; email?: string | null }[]
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo))
  throw new Error(JSON.stringify(errInfo))
}

export function getStandaloneSignInUrl(): string {
  const standaloneUrl = new URL(window.location.href)
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost'
  }
  return standaloneUrl.toString()
}

export interface GoogleSignInOutcome {
  user: User | null
  needsBrowserOpen: boolean
  errorMessage: string | null
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
])

export async function signInWithGooglePopup(): Promise<GoogleSignInOutcome> {
  if (typeof window !== 'undefined') {
    const standaloneUrl = new URL(window.location.href)
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost'
      window.location.replace(standaloneUrl.toString())
      return { user: null, needsBrowserOpen: false, errorMessage: null }
    }
    if (window.self !== window.top) {
      return {
        user: null,
        needsBrowserOpen: true,
        errorMessage: 'La connexion Google nécessite d’ouvrir l’application dans un onglet dédié.',
      }
    }
  }

  try {
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    const result = await signInWithPopup(auth, provider)
    return { user: result.user, needsBrowserOpen: false, errorMessage: null }
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : ''
    const needsBrowserOpen = POPUP_FALLBACK_CODES.has(code)
    const errorMessage =
      code === 'auth/unauthorized-domain'
        ? 'Domaine en cours d’autorisation (patiente jusqu’à 60 secondes puis recharge la page).'
        : code === 'auth/popup-blocked'
          ? 'La fenêtre de connexion Google a été bloquée par le navigateur.'
          : code === 'auth/popup-closed-by-user'
            ? 'Connexion annulée avant la fin.'
            : 'Impossible de terminer la connexion Google pour le moment.'
    return { user: null, needsBrowserOpen, errorMessage }
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth)
}
