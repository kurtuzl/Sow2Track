// Settings → Delete account: the warning (real counts, Cancel / Proceed),
// then the typed code + password; a wrong password says so.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FirebaseError } from 'firebase/app'
import { DeleteAccountModal } from './DeleteAccountModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as usersApi from '../../lib/api/users'

const deleteAccount = vi.fn()
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { email: 'juan@farm.com' }, deleteAccount }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/users')>()
  return { ...actual, getDeletePreview: vi.fn() }
})

function renderModal() {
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
        <DeleteAccountModal onClose={vi.fn()} />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

function typeCode() {
  const code = screen.getByTestId('delete-code').textContent ?? ''
  fireEvent.change(screen.getByPlaceholderText(translations.en.enterCodePlaceholder), { target: { value: code } })
}

beforeEach(() => {
  deleteAccount.mockReset()
  vi.mocked(usersApi.getDeletePreview).mockResolvedValue({
    success: true,
    role: 'Owner',
    farms: [{ id: 'f1', name: 'Green Valley Farm', sows: 24, boars: 3, breedings: 41, healthChecks: 12, tasks: 8, caretakers: 2 }],
  })
})
afterEach(() => cleanup())

describe('DeleteAccountModal', () => {
  it('warns with real counts first, then asks for the code and the password', async () => {
    renderModal()
    expect(
      await screen.findByText('Green Valley Farm: 24 sows, 3 boars, 41 breedings, 12 health checks, 8 tasks'),
    ).toBeTruthy()
    expect(screen.getByText(/2 caretaker\(s\) will lose access/)).toBeTruthy()
    expect(screen.getByText("This can't be undone.")).toBeTruthy()

    fireEvent.click(screen.getByTestId('delete-account-proceed'))
    const confirm = screen.getByTestId('delete-with-code-confirm') as HTMLButtonElement
    expect(screen.getByTestId('delete-password')).toBeTruthy()

    typeCode()
    expect(confirm.disabled).toBe(true) // still needs the password
    fireEvent.change(screen.getByTestId('delete-password'), { target: { value: 'secret1' } })
    expect(confirm.disabled).toBe(false)
  })

  it('a wrong password says so, and nothing is deleted', async () => {
    deleteAccount.mockRejectedValue(new FirebaseError('auth/invalid-credential', 'bad'))
    renderModal()
    await screen.findByText(/Green Valley Farm/)
    fireEvent.click(screen.getByTestId('delete-account-proceed'))
    typeCode()
    fireEvent.change(screen.getByTestId('delete-password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByTestId('delete-with-code-confirm'))

    await waitFor(() => expect(screen.getByTestId('delete-error').textContent).toBe('Your current password is incorrect.'))
    expect(deleteAccount).toHaveBeenCalledWith('wrong')
  })
})
