// Owner Web notification click flow: open the bell, click a notification →
// it is marked read through the provider's existing markRead, the panel
// closes, and the router lands on the notification's own record (path, query
// and navigation state).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { NotificationBell } from './NotificationBell'
import { NotificationContext, type NotificationContextValue } from '../../context/notification-context'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import type { AppNotification } from '../../lib/types'

function LocationProbe() {
  const location = useLocation()
  return (
    <div data-testid="location">
      {JSON.stringify({ path: location.pathname + location.search, state: location.state ?? null })}
    </div>
  )
}

function notification(overrides: Partial<AppNotification>): AppNotification {
  return {
    id: 'n1',
    type: 'taskCompleted',
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { caretakerName: 'Maria', taskTitle: 'Feed', sowNumber: 'AYUN' },
    read: false,
    readAt: null,
    createdAt: '2026-10-08T00:00:00.000Z',
    ...overrides,
  }
}

function renderBell(notifications: AppNotification[]) {
  const markRead = vi.fn(async () => {})
  const value: NotificationContextValue = {
    notifications,
    unreadCount: notifications.filter((x) => !x.read).length,
    status: 'ready',
    error: null,
    refresh: vi.fn(async () => {}),
    markRead,
    markAllRead: vi.fn(async () => {}),
  }
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <LanguageContext.Provider value={lang}>
        <NotificationContext.Provider value={value}>
          <NotificationBell />
          <Routes>
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </NotificationContext.Provider>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
  return { markRead }
}

function clickNotification(title: string) {
  fireEvent.click(screen.getByRole('button', { name: translations.en.notificationsTitle }))
  fireEvent.click(screen.getByText(title))
}

function location() {
  return JSON.parse(screen.getByTestId('location').textContent ?? '{}')
}

afterEach(() => cleanup())

describe('NotificationBell — click navigates to the record', () => {
  it('Task Completed (Health Assessment task) → Tasks with that task id, marked read, panel closed', () => {
    const { markRead } = renderBell([notification({ id: 'n7', type: 'taskCompleted', taskId: 't42' })])
    clickNotification(translations.en.taskCompletedLabel)

    expect(markRead).toHaveBeenCalledWith('n7')
    expect(location()).toEqual({ path: '/tasks', state: { openTaskId: 't42' } })
    expect(screen.queryByText(translations.en.taskCompletedLabel)).toBeNull()
  })

  it('Health Assessment Created → Health focused on the sow + assessment', () => {
    const { markRead } = renderBell([
      notification({ id: 'n8', type: 'healthAssessmentCreated', sowId: 's1', healthAssessmentId: 'a1' }),
    ])
    clickNotification(translations.en.healthAssessmentCreatedLabel)

    expect(markRead).toHaveBeenCalledWith('n8')
    expect(location()).toEqual({ path: '/sow-condition', state: { sowId: 's1', assessmentId: 'a1' } })
  })

  it('Sow Attention → Health focused on the sow + assessment', () => {
    renderBell([
      notification({ type: 'sowAttention', sowId: 's2', healthAssessmentId: 'a2', data: { sowNumber: 'B', riskLevel: 'high' } }),
    ])
    clickNotification(translations.en.sowAttentionLabel)
    expect(location()).toEqual({ path: '/sow-condition', state: { sowId: 's2', assessmentId: 'a2' } })
  })

  it('Farrowing Recorded → that sow', () => {
    renderBell([notification({ type: 'farrowingRecorded', sowId: 's3', breedingId: 'b3' })])
    clickNotification(translations.en.farrowingRecordedLabel)
    expect(location()).toEqual({ path: '/sows/s3', state: null })
  })

  it('Caretaker Joined → that caretaker', () => {
    renderBell([notification({ type: 'caretakerJoined', data: { caretakerName: 'Maria', caretakerId: 'c1' } })])
    clickNotification(translations.en.caretakerJoinedLabel)
    expect(location()).toEqual({ path: '/caretaker?caretakerId=c1', state: null })
  })

  it('Leave Request → that caretaker\'s leave review', () => {
    renderBell([
      notification({ type: 'caretakerLeaveRequested', data: { caretakerName: 'Maria', caretakerId: 'c1' } }),
    ])
    clickNotification(translations.en.caretakerLeaveRequestedLabel)
    expect(location()).toEqual({ path: '/caretaker?caretakerId=c1&review=leave', state: null })
  })
})
