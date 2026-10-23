// Forgot password on the website: only a registered Owner's email gets a
// link; an unknown email or a caretaker's says why, and nothing is sent.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ForgotPasswordPage } from './ForgotPasswordPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as authApi from '../../lib/api/auth'
import { ApiError } from '../../lib/api/client'

const sendReset = vi.fn()
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ sendReset }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/auth')>()
  return { ...actual, checkResetEmail: vi.fn() }
})

function renderPage() {
  const value = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <MemoryRouter>
      <LanguageContext.Provider value={value}>
        <ForgotPasswordPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

function submit(email: string) {
  fireEvent.change(screen.getByPlaceholderText('you@farm.com'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: translations.en.authSendResetLink }))
}

beforeEach(() => {
  sendReset.mockReset().mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('ForgotPasswordPage', () => {
  it('an email with no account: says so, and no link is sent', async () => {
    vi.mocked(authApi.checkResetEmail).mockResolvedValue({ success: true, status: 'not-registered' })
    renderPage()
    submit('nobody@farm.com')
    expect(await screen.findByText(translations.en.rcNotRegistered)).toBeTruthy()
    expect(sendReset).not.toHaveBeenCalled()
  })

  it("a caretaker's email: reset it in the Android app, no link from the website", async () => {
    vi.mocked(authApi.checkResetEmail).mockResolvedValue({ success: true, status: 'caretaker' })
    renderPage()
    submit('helper@farm.com')
    expect(await screen.findByText(translations.en.rcCaretakerWeb)).toBeTruthy()
    expect(sendReset).not.toHaveBeenCalled()
  })

  it("an Owner's email: the link is sent and the screen names the email", async () => {
    vi.mocked(authApi.checkResetEmail).mockResolvedValue({ success: true, status: 'ok' })
    renderPage()
    submit('juan@farm.com')
    await waitFor(() => expect(sendReset).toHaveBeenCalledWith('juan@farm.com'))
    expect(await screen.findByText('We sent a reset link to juan@farm.com.')).toBeTruthy()
  })

  it('too many tries: asks to wait', async () => {
    vi.mocked(authApi.checkResetEmail).mockRejectedValue(new ApiError('Too many tries.', 429, 'too-many'))
    renderPage()
    submit('juan@farm.com')
    expect(await screen.findByText(translations.en.rcTooMany)).toBeTruthy()
    expect(sendReset).not.toHaveBeenCalled()
  })
})
