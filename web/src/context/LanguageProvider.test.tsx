// EN/TL on the login page = the app's language after that login (it's saved
// to the account). Opening the app while still signed in uses the account's.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { LanguageProvider } from './LanguageProvider'
import { useLanguage } from '../hooks/useLanguage'
import { markLoginFromLoginPage, LANGUAGE_STORAGE_KEY } from '../lib/loginLanguage'
import * as usersApi from '../lib/api/users'

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'u1' }, initializing: false }),
}))
vi.mock('../lib/api/users', () => ({
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}))

function Shown() {
  const { language } = useLanguage()
  return <p data-testid="lang">{language}</p>
}

beforeEach(() => {
  vi.mocked(usersApi.getMyProfile).mockReset().mockResolvedValue({ success: true, user: { language: 'en' } } as never)
  vi.mocked(usersApi.updateMyProfile).mockReset().mockResolvedValue({} as never)
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'tl')
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('LanguageProvider — the login page picks the language', () => {
  it('TL picked on the login page: the app stays Tagalog and the account is saved as TL', async () => {
    markLoginFromLoginPage()
    render(<LanguageProvider><Shown /></LanguageProvider>)

    await waitFor(() => expect(usersApi.updateMyProfile).toHaveBeenCalledWith({ language: 'tl' }))
    expect(screen.getByTestId('lang').textContent).toBe('tl')
    expect(usersApi.getMyProfile).not.toHaveBeenCalled()
  })

  it('opening the app while signed in (no login page): the account language is used', async () => {
    render(<LanguageProvider><Shown /></LanguageProvider>)

    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('en'))
    expect(usersApi.updateMyProfile).not.toHaveBeenCalled()
  })
})
