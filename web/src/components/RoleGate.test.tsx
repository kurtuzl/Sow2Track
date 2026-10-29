// The website is the Owner's: a caretaker account reaching the farm app is
// signed out (caretakers use the Android app); an Owner gets in.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AdminOnly, OwnerArea } from './RoleGate'
import * as usersApi from '../lib/api/users'

const signOutUser = vi.fn(async () => {})
let uid = 'u-owner'

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { uid }, signOutUser }) }))
vi.mock('../hooks/useLanguage', () => ({ useLanguage: () => ({ t: (key: string) => key }) }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../lib/api/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api/users')>()
  return { ...actual, getMyProfile: vi.fn() }
})

function mockRole(role: 'Owner' | 'Caretaker') {
  vi.mocked(usersApi.getMyProfile).mockResolvedValue({
    success: true,
    user: {
      uid,
      email: 'x@farm.com',
      displayName: 'X',
      role,
      language: 'en',
      notificationSettings: {
        farrowingReminders: true,
        taskReminders: true,
        sowAttentionAlerts: true,
        caretakerActivity: true,
        farrowingPrepDays: 7,
        taskReminderDays: 1,
        taskReminderMinutes: 15,
      },
    },
  })
}

beforeEach(() => signOutUser.mockClear())
afterEach(() => cleanup())

describe('OwnerArea', () => {
  it('lets an Owner in', async () => {
    uid = 'u-owner'
    mockRole('Owner')
    render(
      <MemoryRouter>
        <OwnerArea>
          <p>farm app</p>
        </OwnerArea>
      </MemoryRouter>,
    )
    expect(await screen.findByText('farm app')).toBeTruthy()
    expect(signOutUser).not.toHaveBeenCalled()
  })

  it('signs a caretaker account out instead of showing the farm app', async () => {
    uid = 'u-caretaker'
    mockRole('Caretaker')
    render(
      <MemoryRouter>
        <OwnerArea>
          <p>farm app</p>
        </OwnerArea>
      </MemoryRouter>,
    )
    await waitFor(() => expect(signOutUser).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('farm app')).toBeNull()
  })
})

describe('a server hiccup is not "no role"', () => {
  it('the profile keeps failing: Try again — never the farm app (the Admin once landed there)', async () => {
    uid = 'u-hiccup'
    vi.mocked(usersApi.getMyProfile).mockRejectedValue(new Error('read ECONNRESET'))
    render(
      <MemoryRouter>
        <OwnerArea>
          <p>farm app</p>
        </OwnerArea>
      </MemoryRouter>,
    )
    expect(await screen.findByTestId('role-load-failed', {}, { timeout: 4000 })).toBeTruthy()
    expect(screen.queryByText('farm app')).toBeNull()
    expect(usersApi.getMyProfile).toHaveBeenCalledTimes(3)
  })

  it('the Admin page waits through one failed try (no bounce to the Owner dashboard)', async () => {
    uid = 'u-admin'
    vi.mocked(usersApi.getMyProfile)
      .mockReset()
      .mockRejectedValueOnce(new Error('read ECONNRESET'))
      .mockResolvedValue({ success: true, user: { uid, email: 'team@x.ph', displayName: 'Team', role: 'Admin', language: 'en', notificationSettings: {} as never } })
    render(
      <MemoryRouter>
        <AdminOnly>
          <p>admin page</p>
        </AdminOnly>
      </MemoryRouter>,
    )
    expect(await screen.findByText('admin page', {}, { timeout: 4000 })).toBeTruthy()
  })
})
