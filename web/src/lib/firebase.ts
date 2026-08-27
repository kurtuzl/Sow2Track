import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'

const env = import.meta.env

export const isFirebaseConfigured = Boolean(
  env.VITE_FIREBASE_API_KEY &&
    env.VITE_FIREBASE_AUTH_DOMAIN &&
    env.VITE_FIREBASE_PROJECT_ID,
)

if (!isFirebaseConfigured) {
  // Surface a clear message during development instead of a cryptic Firebase error.
  console.warn(
    '[Sow2Track] Firebase is not configured. Copy web/.env.example to web/.env ' +
      'and fill in the VITE_FIREBASE_* values.',
  )
}

const firebaseConfig = {
  // A non-empty placeholder keeps getAuth() from throwing at module load when
  // the app is unconfigured; <FirebaseConfigGate> blocks the UI in that case.
  apiKey: env.VITE_FIREBASE_API_KEY || 'missing-api-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'missing.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'missing',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const firebaseApp: FirebaseApp = initializeApp(firebaseConfig)
export const auth: Auth = getAuth(firebaseApp)
