import { FirebaseError } from 'firebase/app'
import { SUPPORT_EMAIL } from './support'

const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'That email address looks invalid.',
  'auth/user-disabled': `This account is disabled. Contact the Sow2Track team at ${SUPPORT_EMAIL}.`,
  'auth/user-not-found': 'No account found with that email.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/email-already-in-use': 'An account with that email already exists.',
  'auth/weak-password': 'Password should be at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/operation-not-allowed':
    'Email/password sign-in is not enabled for this Firebase project.',
  'auth/invalid-api-key':
    'Firebase is not configured. Set the VITE_FIREBASE_* values in web/.env.',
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

export function friendlyAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    return MESSAGES[error.code] ?? error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Something went wrong. Please try again.'
}
