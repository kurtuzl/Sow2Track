import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { getMyProfile, updateMyProfile } from '../lib/api/users'
import { formatTranslation, translations, type Language } from '../lib/i18n/translations'
import { setDateDisplayLanguage } from '../lib/dates'
import { LanguageContext, type LanguageContextValue } from './language-context'

const STORAGE_KEY = 'sow2track_language'

function readStoredLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored === 'tl' ? 'tl' : 'en'
  } catch {
    // Private browsing / storage disabled — fall back to the default.
    return 'en'
  }
}

function writeStoredLanguage(language: Language) {
  try {
    window.localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Best-effort only.
  }
}

/**
 * App-wide language state (Phase 3a). Pre-login screens (Login/Signup/Forgot
 * Password) read/write a device-local preference (`localStorage`) since
 * there is no signed-in user yet to own a Firestore doc. Right after a
 * successful login, the authenticated user's Firestore `language` (the
 * existing Phase 2 field) is loaded and becomes the source of truth — it is
 * also written back to `localStorage` so the pre-auth default matches next
 * time. There is only ever one language system: `localStorage` is a cache/
 * fallback for the pre-auth state, never a second competing store.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuth()
  const [language, setLanguageState] = useState<Language>(() => readStoredLanguage())
  // Displayed dates follow the app language (set before children render).
  setDateDisplayLanguage(language)
  // Tracks which uid's Firestore preference has already been loaded this
  // session, so switching accounts (or a token refresh) re-syncs correctly
  // without re-fetching on every unrelated re-render.
  const loadedForUid = useRef<string | null>(null)

  useEffect(() => {
    if (initializing) return

    if (!user) {
      loadedForUid.current = null
      return
    }

    if (loadedForUid.current === user.uid) return
    loadedForUid.current = user.uid

    let cancelled = false
    getMyProfile()
      .then((res) => {
        if (cancelled) return
        setLanguageState(res.user.language)
        writeStoredLanguage(res.user.language)
      })
      .catch(() => {
        // Best-effort — keep whatever local/default value is already set.
      })
    return () => {
      cancelled = true
    }
  }, [user, initializing])

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      async setLanguage(next) {
        setLanguageState(next)
        writeStoredLanguage(next)
        if (user) {
          await updateMyProfile({ language: next })
        }
      },
      t(key, values) {
        const template = translations[language][key] ?? translations.en[key] ?? key
        return values ? formatTranslation(template, values) : template
      },
    }),
    [language, user],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
