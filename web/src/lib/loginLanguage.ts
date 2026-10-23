import type { Language } from './i18n/translations'

// The language picked on the login / sign-up page wins after that login:
// it's saved to the account instead of the account's old setting replacing
// it. Opening the app while still signed in (no login page) keeps using the
// account's language.

export const LANGUAGE_STORAGE_KEY = 'sow2track_language'

/** The language this device shows before login ('en' unless TL was picked). */
export function readStoredLanguage(): Language {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'tl' ? 'tl' : 'en'
  } catch {
    // Private browsing / storage disabled — fall back to the default.
    return 'en'
  }
}

let fromLoginPage = false

/** Login / Sign Up pressed: this sign-in keeps the language on screen. */
export function markLoginFromLoginPage() {
  fromLoginPage = true
}

/** The login failed — nothing to keep. */
export function clearLoginFromLoginPage() {
  fromLoginPage = false
}

/** Whether the sign-in that just happened came from the login page (once). */
export function takeLoginFromLoginPage(): boolean {
  const was = fromLoginPage
  fromLoginPage = false
  return was
}
