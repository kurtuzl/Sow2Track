import { FirebaseError } from 'firebase/app'
import { SUPPORT_EMAIL } from './support'
import type { TranslationKey } from './i18n/translations'

/** The app's `t` (so messages follow EN/TL). */
type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string

// Login, sign-up, password and reset errors people can see, in their language.
const KEYS: Record<string, TranslationKey> = {
  'auth/invalid-email': 'aeInvalidEmail',
  'auth/user-disabled': 'aeDisabled',
  'auth/user-not-found': 'aeUserNotFound',
  'auth/wrong-password': 'aeWrongCredential',
  'auth/invalid-credential': 'aeWrongCredential',
  'auth/email-already-in-use': 'aeEmailInUse',
  'auth/weak-password': 'aeWeakPassword',
  'auth/too-many-requests': 'aeTooMany',
  'auth/network-request-failed': 'aeNetwork',
}

// Setup problems only a developer sees (kept in English).
const SETUP_MESSAGES: Record<string, string> = {
  'auth/operation-not-allowed': 'Email/password sign-in is not enabled for this Firebase project.',
  'auth/invalid-api-key': 'Firebase is not configured. Set the VITE_FIREBASE_* values in web/.env.',
}

// English, for a caller without `t`.
const ENGLISH: Partial<Record<TranslationKey, string>> = {
  aeInvalidEmail: 'That email address looks invalid.',
  aeDisabled: `This account is disabled. Contact the Sow2Track team at ${SUPPORT_EMAIL}.`,
  aeUserNotFound: 'No account found with that email.',
  aeWrongCredential: 'Incorrect email or password.',
  aeEmailInUse: 'An account with that email already exists.',
  aeWeakPassword: 'Password should be at least 8 characters.',
  aeTooMany: 'Too many attempts. Please wait a moment and try again.',
  aeNetwork: 'Network error. Check your connection and try again.',
  aeGeneric: 'Something went wrong. Please try again.',
}

/** The current password typed to confirm a change (password, email) was
 *  wrong — no email was typed there, so "Incorrect email or password" would
 *  mislead. */
export function isWrongCurrentPassword(error: unknown): boolean {
  return (
    error instanceof FirebaseError &&
    (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential')
  )
}

export function friendlyAuthError(error: unknown, t?: Translate): string {
  const say = (key: TranslationKey) => (t ? t(key, { email: SUPPORT_EMAIL }) : (ENGLISH[key] ?? key))
  if (error instanceof FirebaseError) {
    const key = KEYS[error.code]
    if (key) return say(key)
    return SETUP_MESSAGES[error.code] ?? error.message
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return say('aeGeneric')
}
