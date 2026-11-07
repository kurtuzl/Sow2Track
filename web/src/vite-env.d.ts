/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_STORAGE_BUCKET: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  /** Web pop-ups: Firebase console → Project settings → Cloud Messaging →
   *  Web Push certificates → Key pair. */
  readonly VITE_FIREBASE_VAPID_KEY?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_USE_MOCK_SOW_API?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
