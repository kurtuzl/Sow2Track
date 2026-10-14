// Notification normalization + per-type destinations (Owner Web). Every
// actionable type must land on an existing page with the id of its own
// record; legacy/unknown types must never reach the per-type UI tables.

import { describe, it, expect } from 'vitest'
import { normalizeNotifications, notificationDestination } from './notifications'
import type { AppNotification, NotificationType } from './types'

function n(type: string, overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: `n-${type}`,
    type: type as NotificationType,
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: {},
    read: false,
    readAt: null,
    createdAt: '2026-10-08T00:00:00.000Z',
    ...overrides,
  }
}

describe('normalizeNotifications', () => {
  it('maps the legacy "request completed" type onto Health Assessment Created', () => {
    const [mapped] = normalizeNotifications([
      n('healthAssessmentRequestCompleted', { sowId: 's1', healthAssessmentId: 'a1' }),
    ])
    expect(mapped.type).toBe('healthAssessmentCreated')
    expect(mapped.sowId).toBe('s1')
    expect(mapped.healthAssessmentId).toBe('a1')
  })

  it('drops types this UI does not know instead of crashing on them', () => {
    const result = normalizeNotifications([n('taskCompleted'), n('somethingNew'), n('sowAssigned')])
    expect(result.map((x) => x.type)).toEqual(['taskCompleted'])
  })
})

describe('notificationDestination', () => {
  const taskTypes = [
    'taskReminder',
    'taskOverdue',
    'taskCompleted',
    'taskReopened',
    'taskCreated',
    'taskEdited',
    'taskDeleted',
  ] as const

  it.each(taskTypes)('%s → Tasks with openTaskId', (type) => {
    expect(notificationDestination(n(type, { taskId: 't1' }))).toEqual({
      path: '/tasks',
      state: { openTaskId: 't1' },
    })
  })

  it('a deleted task still passes openTaskId (null) so Tasks can say it is gone', () => {
    expect(notificationDestination(n('taskDeleted'))).toEqual({ path: '/tasks', state: { openTaskId: null } })
  })

  it.each(['healthAssessmentCreated', 'healthAssessmentUpdated', 'sowAttention'] as const)(
    '%s → Health focused on the sow and the assessment',
    (type) => {
      expect(notificationDestination(n(type, { sowId: 's1', healthAssessmentId: 'a1' }))).toEqual({
        path: '/sow-condition',
        state: { sowId: 's1', assessmentId: 'a1' },
      })
    },
  )

  it('health without a sow falls back to the Health page', () => {
    expect(notificationDestination(n('healthAssessmentCreated'))).toEqual({ path: '/sow-condition' })
  })

  it.each(['farrowingReminder', 'farrowingRecorded'] as const)('%s → that sow', (type) => {
    expect(notificationDestination(n(type, { sowId: 's1' }))).toEqual({ path: '/sows/s1' })
    expect(notificationDestination(n(type))).toEqual({ path: '/gestation' })
  })

  it('caretakerJoined → Caretakers, opening that caretaker', () => {
    expect(notificationDestination(n('caretakerJoined', { data: { caretakerId: 'c1' } }))).toEqual({
      path: '/caretaker?caretakerId=c1',
    })
  })

  it('caretakerLeaveRequested → Caretakers, opening the leave review', () => {
    expect(
      notificationDestination(n('caretakerLeaveRequested', { data: { caretakerId: 'c1' } })),
    ).toEqual({ path: '/caretaker?caretakerId=c1&review=leave' })
  })

  it('older caretaker events without an id land on the Caretakers page', () => {
    expect(notificationDestination(n('caretakerJoined'))).toEqual({ path: '/caretaker' })
    expect(notificationDestination(n('caretakerLeaveRequested'))).toEqual({ path: '/caretaker' })
  })

  it('invitationDeclined → Caretakers (the invitee is not on the team)', () => {
    expect(notificationDestination(n('invitationDeclined', { data: { caretakerId: 'c1' } }))).toEqual({
      path: '/caretaker',
    })
  })
})

describe('careUpdatedByCaretaker', () => {
  it('is kept, and opens that sow on Vaccination & Care', () => {
    const note = n('careUpdatedByCaretaker', { sowId: 's1', data: { action: 'recorded', caretakerName: 'Kurtaker', name: 'Antibiotic', sowNumber: '115 ngani' } })
    expect(normalizeNotifications([note])).toHaveLength(1)
    expect(notificationDestination(note)).toEqual({ path: '/care', state: { vaxSowId: 's1' } })
  })
})

describe('care reminders (my own plans)', () => {
  it('careDue / careOverdue open my Tasks page on that plan', () => {
    for (const type of ['careDue', 'careOverdue']) {
      expect(normalizeNotifications([n(type)])).toHaveLength(1)
      expect(notificationDestination(n(type, { data: { planId: 'v1' } }))).toEqual({
        path: '/tasks',
        state: { openPlanId: 'v1' },
      })
    }
  })
})

describe('pregnancy decision reminder', () => {
  it('pregnancyDecisionDue opens Sows in Gestation → Awaiting Check', () => {
    expect(normalizeNotifications([n('pregnancyDecisionDue')])).toHaveLength(1)
    expect(notificationDestination(n('pregnancyDecisionDue', { sowId: 's1' }))).toEqual({
      path: '/gestation',
      state: { view: 'awaiting' },
    })
  })
})
