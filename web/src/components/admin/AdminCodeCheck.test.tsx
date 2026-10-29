// Admin → an Owner's account → "Confirm & change login email": the app makes
// a code, the team emails it by hand, the Owner sends it back and the app
// checks it. The new email stays locked until then.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { AccountDetailsModal } from './AccountDetailsModal'
import * as adminApi from '../../lib/api/admin'
import type { AdminAccountDetails } from '../../lib/api/admin'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/admin', async (o) => {
  const a = await o<typeof import('../../lib/api/admin')>()
  return {
    ...a,
    getAdminAccount: vi.fn(),
    issueAdminCode: vi.fn(async () => ({ code: '482916', sentTo: 'ramon.backup@gmail.com', expiresAt: new Date(Date.now() + 9e5).toISOString() })),
    checkAdminCode: vi.fn(),
    adminChangeEmail: vi.fn(async () => ({ success: true })),
  }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const RAMON: AdminAccountDetails = {
  uid: 'u1',
  displayName: 'Ramon Dela Cruz',
  email: 'ramon.farm@yahoo.com',
  role: 'Owner',
  phone: '0917 123 4567',
  recoveryEmail: 'ramon.backup@gmail.com',
  farms: ['Demo Farm'],
  farmDetails: [{ name: 'Demo Farm', sows: 14, caretakers: 1 }],
  createdAt: '2026-09-01T00:00:00Z',
  emailVerified: true,
  disabled: false,
  lastSignInAt: null,
  actions: [],
}

describe('Confirm & change login email — with a code the app checks', () => {
  it('one main action, the rest under More; no reset-link button', async () => {
    vi.mocked(adminApi.getAdminAccount).mockResolvedValue(RAMON)
    render(<AccountDetailsModal uid="u1" onClose={vi.fn()} onChanged={vi.fn()} />)
    expect(await screen.findByTestId('admin-change-email')).toBeTruthy()
    expect(screen.queryByText('Send password reset link')).toBeNull()
    expect(screen.queryByText('Sign out everywhere')).toBeNull()
    fireEvent.click(screen.getByTestId('admin-more'))
    expect(screen.getByText('Sign out everywhere')).toBeTruthy()
    expect(screen.getByText('Disable account')).toBeTruthy()
  })

  it('make a code → a wrong code is refused → the right one unlocks the change, which closes the request', async () => {
    vi.mocked(adminApi.getAdminAccount).mockResolvedValue(RAMON)
    const request = {
      id: 'r1', name: 'Ramon Dela Cruz', farmName: 'Demo Farm', oldEmail: 'ramon.farm@yahoo.com',
      contactEmail: 'ramondelacruz@gmail.com', message: 'Yahoo closed', status: 'pending' as const,
      createdAt: new Date().toISOString(), doneAt: null, doneByName: null, doneNote: '', likely: null,
    }
    render(<AccountDetailsModal uid="u1" request={request} onClose={vi.fn()} onChanged={vi.fn()} />)
    fireEvent.click(await screen.findByTestId('admin-change-email'))

    const submit = screen.getByTestId('admin-change-email-submit') as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    fireEvent.click(screen.getByTestId('admin-make-code'))
    expect((await screen.findByTestId('admin-code')).textContent).toBe('482916')

    vi.mocked(adminApi.checkAdminCode).mockRejectedValueOnce(new Error("That code isn't right."))
    fireEvent.change(document.getElementById('admin-code-input')!, { target: { value: '111111' } })
    fireEvent.click(screen.getByTestId('admin-check-code'))
    expect(await screen.findByText("That code isn't right.")).toBeTruthy()

    vi.mocked(adminApi.checkAdminCode).mockResolvedValueOnce({ success: true })
    fireEvent.change(document.getElementById('admin-code-input')!, { target: { value: '482916' } })
    fireEvent.click(screen.getByTestId('admin-check-code'))
    expect(await screen.findByTestId('admin-code-ok')).toBeTruthy()

    // The new email comes from the request; typed again to be sure.
    fireEvent.change(screen.getByLabelText('Type it again'), { target: { value: 'ramondelacruz@gmail.com' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    await waitFor(() =>
      expect(adminApi.adminChangeEmail).toHaveBeenCalledWith('u1', expect.objectContaining({
        newEmail: 'ramondelacruz@gmail.com',
        confirmedBy: 'recoveryEmailCode',
        requestId: 'r1',
      })),
    )
    expect((await screen.findByTestId('admin-email-changed')).textContent).toContain('ramon.farm@yahoo.com, ramon.backup@gmail.com')
  })
})
