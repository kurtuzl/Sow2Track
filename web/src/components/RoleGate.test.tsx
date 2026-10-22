// The website is the Owner's: a caretaker account reaching the farm app is
// signed out (caretakers use the Android app); an Owner gets in.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { OwnerArea } from './RoleGate'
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
