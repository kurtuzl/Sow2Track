import { createContext } from 'react'
import type { Language, TranslationKey } from '../lib/i18n/translations'

export interface LanguageContextValue {
  language: Language
  /** Updates the language immediately in the UI. When signed in, also
   *  persists it to Firestore via the existing Phase 2 contract
   *  (`PATCH /api/users/me`); the caller awaits this to know whether the
   *  Firestore write succeeded. Always persisted locally regardless of
   *  auth state, so the choice survives a reload/restart before login too. */
  setLanguage: (language: Language) => Promise<void>
  /** Translates `key` for the current language, falling back to English. */
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
}

export const LanguageContext = createContext<LanguageContextValue | null>(null)
