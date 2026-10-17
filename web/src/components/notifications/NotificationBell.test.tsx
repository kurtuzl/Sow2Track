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

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()

function location() {
  return JSON.parse(screen.getByTestId('location').textContent ?? '{}')
}

afterEach(() => cleanup())

describe('NotificationBell — the new look', () => {
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString()
  const bell = () => screen.getByRole('button', { name: translations.en.notificationsTitle })
  // Open, then look at All (it opens on To do when something is waiting).
  const open = () => {
    fireEvent.click(bell())
    const all = screen.queryByTestId('notifications-tab-all')
    if (all) fireEvent.click(all)
  }

  it('the icon keeps its own colour; only what needs acting on gets a word label', () => {
    renderBell([
      notification({ id: 'a', type: 'taskOverdue', createdAt: at(0), data: { taskTitle: 'ewla', taskCategory: 'general' } }),
      notification({ id: 'b', type: 'careUpdatedByCaretaker', createdAt: at(0), data: { caretakerName: 'K', name: 'Deworming', category: 'medication', action: 'recorded', sowNumber: 'AUG 31' } }),
      notification({ id: 'c', type: 'taskCreated', createdAt: at(0), data: { caretakerName: 'K', taskTitle: 'talaga' } }),
    ])
    open()
    const items = screen.getAllByTestId('notification-item')
    const [overdue, given, created] = items
    // The icon keeps its own colour (a Farm Task is cyan, care is pink)…
    expect(overdue.textContent).toContain('Farm task overdue') // one title style
    expect(overdue.dataset.colour).toBe('farm')
    expect(given.textContent).toContain('Medication given')
    expect(given.dataset.colour).toBe('care')
    expect(created.dataset.colour).toBe('farm')
    // …and only what needs acting on gets a word label.
    expect(overdue.dataset.urgency).toBe('overdue')
    expect(overdue.textContent).toContain(translations.en.notifLabelOverdue)
    expect(given.dataset.urgency).toBe('none')
    expect(created.dataset.urgency).toBe('none')
    // A light tint while it needs acting on: red when overdue; none for news.
    expect(overdue.className).toContain('bg-red-50')
    expect(given.className).not.toContain('bg-red-50')
    expect(given.className).not.toContain('bg-amber-50')
  })

  it('the caretaker (initial + bold) and the sow (pig head + bold) each stand out', () => {
    renderBell([
      notification({ id: 'a', type: 'careUpdatedByCaretaker', createdAt: at(0), data: { caretakerName: 'Kurtaker', name: 'TEST', category: 'vaccine', action: 'recorded', sowNumber: 'Archive Test' } }),
    ])
    open()
    expect(screen.getByTestId('notification-caretaker').textContent).toBe('KKurtaker') // "K" + name
    expect(screen.getByTestId('notification-caretaker-initial').textContent).toBe('K')
    // No role word on the Owner's side (everyone named is a caretaker); the care name in quotes stands out.
    expect(screen.getByTestId('notification-item').textContent).toContain('Kurtaker recorded "TEST" for')
    expect(screen.getByTestId('notification-quoted').textContent).toBe('"TEST"')
    expect(screen.getByTestId('notification-sow').textContent).toBe('Archive Test')
    expect(screen.getByTestId('notification-sow-badge').querySelector('svg')).toBeTruthy()
  })

  it('grouped Today / Yesterday / Earlier; "N new"; Overdue and Caretaker tabs', () => {
    renderBell([
      notification({ id: 'a', type: 'taskOverdue', createdAt: at(0), data: { taskTitle: 'x' } }),
      notification({ id: 'b', type: 'caretakerJoined', createdAt: at(1), read: true, data: { caretakerName: 'M' } }),
      notification({ id: 'c', type: 'taskCompleted', createdAt: at(5), data: { caretakerName: 'M', taskTitle: 'y' } }),
    ])
    open()
    expect(screen.getByTestId('notifications-group-today')).toBeTruthy()
    expect(screen.getByTestId('notifications-group-yesterday')).toBeTruthy()
    expect(screen.getByTestId('notifications-group-earlier')).toBeTruthy()
    expect(screen.getByTestId('notifications-new-count').textContent).toContain('2 new')
    fireEvent.click(screen.getByTestId('notifications-tab-overdue'))
    expect(screen.getAllByTestId('notification-item')).toHaveLength(1) // only the overdue one
    fireEvent.click(screen.getByTestId('notifications-tab-caretaker'))
    expect(screen.getAllByTestId('notification-item')).toHaveLength(2) // what caretakers did
  })

  it('the badge counts what needs you; reading keeps overdue in the Overdue tab', () => {
    renderBell([
      notification({ id: 'a', type: 'taskOverdue', createdAt: at(0), read: true, data: { taskTitle: 'x' } }),
      notification({ id: 'b', type: 'taskCompleted', createdAt: at(0), data: { caretakerName: 'M', taskTitle: 'y' } }),
    ])
    // 1 thing to do (the read overdue task) — the unread news doesn't count.
    expect(screen.getByTestId('notifications-badge').textContent).toBe('1')
    fireEvent.click(bell())
    expect(screen.getByTestId('notifications-count-overdue').textContent).toBe('1')
    fireEvent.click(screen.getByTestId('notifications-tab-overdue'))
    expect(screen.getAllByTestId('notification-item')).toHaveLength(1)
    expect(screen.getByTestId('notification-label').textContent).toBe(translations.en.notifLabelOverdue)
  })

  it('tap a sow name for only hers', () => {
    renderBell([
      notification({ id: 'a', type: 'careUpdatedByCaretaker', createdAt: at(0), data: { caretakerName: 'K', name: 'TEST', category: 'vaccine', action: 'recorded', sowNumber: 'AUG 31' } }),
      notification({ id: 'b', type: 'taskCompleted', createdAt: at(0), data: { caretakerName: 'K', taskTitle: 'y' } }),
      notification({ id: 'c', type: 'healthAssessmentCreated', createdAt: at(0), data: { caretakerName: 'K', sowNumber: 'SEP 21' } }),
    ])
    open()
    expect(screen.queryByTestId('notifications-kind')).toBeNull() // no dropdown
    expect(screen.getAllByTestId('notification-item')).toHaveLength(3)
    // Tap the sow's name: only hers, and the row doesn't open.
    fireEvent.click(screen.getAllByTestId('notification-sow')[0])
    expect(screen.getByTestId('notifications-showing').textContent).toContain('AUG 31')
    expect(screen.getAllByTestId('notification-item')).toHaveLength(1)
    fireEvent.click(screen.getByTestId('notifications-showing-clear'))
    expect(screen.getAllByTestId('notification-item')).toHaveLength(3)
  })
})

describe('NotificationBell — click navigates to the record', () => {
  it('Task Completed (Health Assessment task) → Tasks with that task id, marked read, panel closed', () => {
    const { markRead } = renderBell([
      notification({ id: 'n7', type: 'taskCompleted', taskId: 't42', data: { caretakerName: 'Maria', taskTitle: 'Check', taskAction: 'health_assessment' } }),
    ])
    const title = 'Health assessment done'
    clickNotification(title)

    expect(markRead).toHaveBeenCalledWith('n7')
    expect(location()).toEqual({ path: '/tasks', state: { openTaskId: 't42' } })
    expect(screen.queryByText(title)).toBeNull()
  })

  it('Health Assessment Created → Health focused on the sow + assessment', () => {
    const { markRead } = renderBell([
      notification({ id: 'n8', type: 'healthAssessmentCreated', sowId: 's1', healthAssessmentId: 'a1' }),
    ])
    clickNotification('Health assessment done')

    expect(markRead).toHaveBeenCalledWith('n8')
    expect(location()).toEqual({ path: '/sow-condition', state: { sowId: 's1', assessmentId: 'a1' } })
  })

  it('the caretaker wrote what was done: the Owner sees it', () => {
    renderBell([
      notification({ id: 'w', type: 'healthAssessmentUpdated', sowId: 's1', data: { caretakerName: 'Kurtaker', sowNumber: 'AUG 31', actionTaken: 'Gave medication' } }),
    ])
    fireEvent.click(screen.getByRole('button', { name: translations.en.notificationsTitle }))
    const row = screen.getByTestId('notification-item').textContent
    expect(row).toContain(translations.en.notifTitleActionWritten)
    expect(row).toContain('Kurtaker wrote what was done for AUG 31: "Gave medication"')
  })

  it('Sow attention says who checked her', () => {
    renderBell([
      notification({ id: 's', type: 'sowAttention', sowId: 's1', data: { sowNumber: 'OCT 12', riskLevel: 'high', checkedBy: 'Kurtaker' } }),
    ])
    fireEvent.click(screen.getByRole('button', { name: translations.en.notificationsTitle }))
    expect(screen.getByTestId('notification-item').textContent).toContain('Kurtaker checked OCT 12: high risk')
  })

  it('Sow Attention → Health focused on the sow + assessment', () => {
    renderBell([
      notification({ type: 'sowAttention', sowId: 's2', healthAssessmentId: 'a2', data: { sowNumber: 'B', riskLevel: 'high' } }),
    ])
    clickNotification(sentence(translations.en.sowAttentionLabel))
    expect(location()).toEqual({ path: '/sow-condition', state: { sowId: 's2', assessmentId: 'a2' } })
  })

  it('Farrowing Recorded → that sow', () => {
    renderBell([notification({ type: 'farrowingRecorded', sowId: 's3', breedingId: 'b3' })])
    clickNotification(sentence(translations.en.farrowingRecordedLabel))
    expect(location()).toEqual({ path: '/sows/s3', state: null })
  })

  it('Caretaker Joined → that caretaker', () => {
    renderBell([notification({ type: 'caretakerJoined', data: { caretakerName: 'Maria', caretakerId: 'c1' } })])
    clickNotification(sentence(translations.en.caretakerJoinedLabel))
    expect(location()).toEqual({ path: '/caretaker?caretakerId=c1', state: null })
  })

  it('Leave Request → that caretaker\'s leave review', () => {
    renderBell([
      notification({ type: 'caretakerLeaveRequested', data: { caretakerName: 'Maria', caretakerId: 'c1' } }),
    ])
    clickNotification(sentence(translations.en.caretakerLeaveRequestedLabel))
    expect(location()).toEqual({ path: '/caretaker?caretakerId=c1&review=leave', state: null })
  })
})
