// Regression tests for the notification-settings lost-update bug: the outer
// NotificationSettingsModal and the (now-controlled) NotificationTimingModal
// used to each fetch and PATCH their own independent copy of
// notificationSettings, so whichever one saved last silently clobbered the
// other's change. NotificationTimingModal is now a pure controlled sub-form
// of the outer modal's own `settings` state — these tests render both
// together, exactly as the app does, and assert there is exactly one saved
// value and it is never stale.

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

// The outer modal's own getMyProfile() fetch resolves asynchronously (a
// microtask), while "Notification Timing" is on screen from the very first
// render regardless of loading state — without this wait, a test could open
// the Timing modal before the outer `settings` state reflects the mocked
// profile at all (still the component's hardcoded loading-state default),
// making assertions race-dependent. The four toggle buttons are
// `disabled={loading}`, so waiting for them to become enabled is a reliable,
// DOM-observable signal that the fetch has landed.
async function waitForLoaded() {
  await waitFor(() => {
    expect((screen.getAllByRole('switch')[0] as HTMLButtonElement).disabled).toBe(false)
  })
}

// Opens the nested Timing modal and returns its dialog element.
async function openTiming() {
  fireEvent.click(screen.getByText('Notification Timing'))
  const dialogs = await screen.findAllByRole('dialog')
  // The outer Modal always mounts first; the nested Timing modal (rendered
  // inside the outer's own children) is always the second/innermost dialog.
  return dialogs[1]
}

function outerSaveButton() {
  // Both modals' buttons share the exact "Save Settings" label — the outer
  // one is always first in document order since it renders before the
  // conditionally-nested Timing modal.
  return screen.getAllByRole('button', { name: 'Save Settings' })[0]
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

describe('NotificationSettingsModal + NotificationTimingModal (single source of truth)', () => {
  it('saves 15 minutes before -> At task time (0)', async () => {
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    const timingDialog = await openTiming()
    const select = within(timingDialog).getByDisplayValue('15 minutes before')
    fireEvent.change(select, { target: { value: '0' } })

    // Inner "Save Settings" only closes the sub-form now — no PATCH yet.
    fireEvent.click(within(timingDialog).getByRole('button', { name: 'Save Settings' }))
    expect(usersApi.updateMyProfile).not.toHaveBeenCalled()

    fireEvent.click(outerSaveButton())

    await waitFor(() =>
      expect(usersApi.updateMyProfile).toHaveBeenCalledWith({
        notificationSettings: expect.objectContaining({ taskReminderMinutes: 0 }),
      }),
    )
  })

  it('saves At task time (0) -> 15 minutes before', async () => {
    mockProfile({ ...BASE_SETTINGS, taskReminderMinutes: 0 })
    renderModal()
    await waitForLoaded()

    const timingDialog = await openTiming()
    const select = within(timingDialog).getByDisplayValue('At task time')
    fireEvent.change(select, { target: { value: '15' } })
    fireEvent.click(within(timingDialog).getByRole('button', { name: 'Save Settings' }))

    fireEvent.click(outerSaveButton())

    await waitFor(() =>
      expect(usersApi.updateMyProfile).toHaveBeenCalledWith({
        notificationSettings: expect.objectContaining({ taskReminderMinutes: 15 }),
      }),
    )
  })

  it('a Timing change survives the outer Save Settings click (no stale overwrite)', async () => {
    // This is the exact regression scenario from the bug report: change
    // timing, save the Timing sub-form, then also hit the outer modal's own
    // Save Settings — the outer save must never resend a stale 15.
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    const timingDialog = await openTiming()
    fireEvent.change(within(timingDialog).getByDisplayValue('15 minutes before'), {
      target: { value: '0' },
    })
    fireEvent.click(within(timingDialog).getByRole('button', { name: 'Save Settings' }))

    // The Timing modal is closed; only the outer modal remains.
    expect(screen.queryAllByRole('dialog')).toHaveLength(1)

    fireEvent.click(outerSaveButton())

    await waitFor(() => expect(usersApi.updateMyProfile).toHaveBeenCalledTimes(1))
    const [[payload]] = vi.mocked(usersApi.updateMyProfile).mock.calls
    expect(payload.notificationSettings?.taskReminderMinutes).toBe(0)
  })

  it('an outer toggle change survives opening and saving the Timing modal', async () => {
    mockProfile(BASE_SETTINGS)
    renderModal()
    await waitForLoaded()

    // Turn "Task Reminders" off in the outer modal first (OPTIONS[1] —
    // order: farrowingReminders, taskReminders, sowAttentionAlerts,
    // caretakerActivity — each switch has no accessible name of its own, so
    // position is the only reliable way to target one).
    const taskRemindersToggle = screen.getAllByRole('switch')[1]
    fireEvent.click(taskRemindersToggle)
    expect(taskRemindersToggle.getAttribute('aria-checked')).toBe('false')

    // Open the Timing modal and save it (no change made there).
    const timingDialog = await openTiming()
    fireEvent.click(within(timingDialog).getByRole('button', { name: 'Save Settings' }))

    // The outer toggle must still reflect the user's change.
    expect(taskRemindersToggle.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(outerSaveButton())

    await waitFor(() =>
      expect(usersApi.updateMyProfile).toHaveBeenCalledWith({
        notificationSettings: expect.objectContaining({ taskReminders: false }),
      }),
    )
  })

  it('changing the Timing setting does not drop any other notification setting', async () => {
    mockProfile({
      ...BASE_SETTINGS,
      farrowingReminders: false,
      sowAttentionAlerts: false,
      farrowingPrepDays: 14,
    })
    renderModal()
    await waitForLoaded()

    const timingDialog = await openTiming()
    fireEvent.change(within(timingDialog).getByDisplayValue('15 minutes before'), {
      target: { value: '0' },
    })
    fireEvent.click(within(timingDialog).getByRole('button', { name: 'Save Settings' }))
    fireEvent.click(outerSaveButton())

    await waitFor(() => expect(usersApi.updateMyProfile).toHaveBeenCalledTimes(1))
    const [[payload]] = vi.mocked(usersApi.updateMyProfile).mock.calls
    expect(payload.notificationSettings).toEqual({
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
