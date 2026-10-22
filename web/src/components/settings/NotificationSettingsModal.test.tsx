// Notification Settings: one window, one Save — each switch with its
// timing under it, grouped Sows / Work / Team. One PATCH with every setting,
// never dropping one it did not touch.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { NotificationSettingsModal } from './NotificationSettingsModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as usersApi from '../../lib/api/users'
import type { NotificationSettings } from '../../lib/api/users'

vi.mock('../../lib/api/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/users')>()
  return {
    ...actual,
    getMyProfile: vi.fn(),
    updateMyProfile: vi.fn(),
  }
})

const BASE_SETTINGS: NotificationSettings = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15,
}

function mockProfile(notificationSettings: NotificationSettings) {
  vi.mocked(usersApi.getMyProfile).mockResolvedValue({
    success: true,
    user: {
      uid: 'u1',
      email: 'owner@example.com',
      displayName: 'Owner',
      role: 'Owner',
      language: 'en',
      notificationSettings,
    },
  })
}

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
    <LanguageContext.Provider value={value}>
      <NotificationSettingsModal onClose={vi.fn()} />
    </LanguageContext.Provider>,
  )
}

// The switches are disabled while the profile loads: wait for them.
async function waitForLoaded() {
  await waitFor(() => {
    expect((screen.getAllByRole('switch')[0] as HTMLButtonElement).disabled).toBe(false)
  })
}


beforeEach(() => {
  vi.mocked(usersApi.updateMyProfile).mockReset()
  vi.mocked(usersApi.updateMyProfile).mockResolvedValue({ success: true })
})

// @testing-library/react's auto-cleanup relies on detecting a global
// `afterEach` (as Jest/Vitest's `globals: true` mode would inject); this
// project's vitest config deliberately leaves `globals` off so test files
// import everything explicitly, so cleanup is registered by hand here
// instead — without it, each test's render() would pile up in the same
// document, breaking every later test's single-match text/role queries.
afterEach(() => {
  cleanup()
})

describe('NotificationSettingsModal — one window, one Save', () => {
  it('groups Sows / Work / Team with each timing under its switch, and no Notification Timing', async () => {
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    expect(screen.getByText('Sows')).toBeTruthy()
    expect(screen.getByText('Work')).toBeTruthy()
    expect(screen.getByText('Team')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Caretaker updates' })).toBeTruthy()
    expect(screen.getByLabelText('Farrowing Reminder')).toBeTruthy()
    expect(screen.getByLabelText('Task Reminder')).toBeTruthy()
    expect(screen.getByTestId('heat-reminder-time')).toBeTruthy()
    expect(screen.queryByText('Notification Timing')).toBeNull()
    expect(screen.queryByText('Immediately')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Save Settings' })).toHaveLength(1)
  })

  it('saves a timing change and a switch change together, in one PATCH', async () => {
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    fireEvent.change(screen.getByLabelText('Task Reminder'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('switch', { name: 'Caretaker updates' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }))

    await waitFor(() => expect(usersApi.updateMyProfile).toHaveBeenCalledTimes(1))
    const saved = vi.mocked(usersApi.updateMyProfile).mock.calls[0][0].notificationSettings!
    expect(saved.taskReminderMinutes).toBe(0)
    expect(saved.caretakerActivity).toBe(false)
  })

  it('a switch off disables its timing', async () => {
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    const row = screen.getByTestId('ns-farrowingReminders')
    fireEvent.click(within(row).getByRole('switch'))
    expect(within(row).getByLabelText('Farrowing Reminder').matches(':disabled')).toBe(true)
  })

  it('changing one setting never drops another', async () => {
    mockProfile({ ...BASE_SETTINGS, farrowingReminders: false, sowAttentionAlerts: false, farrowingPrepDays: 14 })
    renderModal()
    await waitForLoaded()

    fireEvent.change(screen.getByLabelText('Task Reminder'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }))

    await waitFor(() => expect(usersApi.updateMyProfile).toHaveBeenCalledTimes(1))
    const saved = vi.mocked(usersApi.updateMyProfile).mock.calls[0][0].notificationSettings!
    expect(saved).toMatchObject({
      farrowingReminders: false,
      taskReminders: true,
      sowAttentionAlerts: false,
      caretakerActivity: true,
      farrowingPrepDays: 14,
      taskReminderDays: 1,
      taskReminderMinutes: 0,
    })
  })
})
