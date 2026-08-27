import type { ReactNode } from 'react'
import { isFirebaseConfigured } from '../lib/firebase'
import { BrandMark } from './BrandMark'

const REQUIRED_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
]

/** Blocks the app with setup instructions until Firebase env vars are present. */
export function FirebaseConfigGate({ children }: { children: ReactNode }) {
  if (isFirebaseConfigured) {
    return <>{children}</>
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <BrandMark size={36} />
        <h1 className="mt-5 text-lg font-bold text-neutral-900">
          Firebase isn’t configured yet
        </h1>
        <p className="mt-2 text-sm text-neutral-600">
          Copy <code className="rounded bg-neutral-100 px-1 py-0.5">web/.env.example</code>{' '}
          to <code className="rounded bg-neutral-100 px-1 py-0.5">web/.env</code> and fill
          in the Firebase Web app config, then restart the dev server.
        </p>
        <ul className="mt-4 space-y-1 rounded-lg bg-neutral-50 p-4 text-sm text-neutral-700">
          {REQUIRED_KEYS.map((key) => (
            <li key={key} className="font-mono text-xs">
              {key}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
