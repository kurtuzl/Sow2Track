// The word label follows TODAY, goes away once read or dealt with, and
// "To do" only holds what still needs doing.

import { describe, it, expect } from 'vitest'
import {
  daysNow,
  dueDateOf,
  groupNews,
  isOld,
  isToDo,
  isDueTodayTab,
  isFromCaretaker,
  isOverdueTab,
  matchesName,
  notificationStyle,
  relDay,
  riskLabelOf,
  shortDay,
} from './notificationStyle'
import type { AppNotification } from './types'

const TODAY = '2026-10-16'

function n(overrides: Partial<AppNotification>): AppNotification {
  return {
    id: 'n1',
    type: 'taskReminder',
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: {},
    read: false,
    readAt: null,
    createdAt: '2026-10-14T01:00:00.000Z',
    ...overrides,
  }
}
const label = (x: AppNotification) => notificationStyle(x, TODAY).urgency

describe('notification labels follow today', () => {
  it('a task reminder sent "due in 1 day" two days ago is now Overdue', () => {
    expect(label(n({ data: { days: 1 } }))).toBe('overdue')
    expect(label(n({ data: { days: 2 } }))).toBe('dueToday')
    expect(label(n({ data: { days: 5 } }))).toBe('dueSoon')
  })

  it('care and overdue tasks go by their due date', () => {
    expect(label(n({ type: 'careDue', data: { dueDate: '2026-10-15' } }))).toBe('overdue')
    expect(label(n({ type: 'careDue', data: { dueDate: TODAY } }))).toBe('dueToday')
    expect(label(n({ type: 'taskOverdue', data: { dueDate: '2026-10-10' } }))).toBe('overdue')
  })

  it('a heat check goes by its window', () => {
    const heat = (from: string, to: string) => n({ type: 'heatCheckDue', data: { from, to } })
    expect(label(heat('2026-10-17', '2026-10-20'))).toBe('dueSoon')
    expect(label(heat('2026-10-14', '2026-10-18'))).toBe('dueToday')
    expect(label(heat('2026-10-10', '2026-10-15'))).toBe('overdue')
    // The last day: due today only on that day.
    expect(label(n({ type: 'heatCheckLastDay', data: { from: '2026-10-12', to: TODAY } }))).toBe('dueToday')
    expect(label(n({ type: 'heatCheckLastDay', data: { from: '2026-10-12', to: '2026-10-15' } }))).toBe('overdue')
  })

  it('decisions say "Action needed"', () => {
    expect(label(n({ type: 'caretakerLeaveRequested' }))).toBe('actionNeeded')
    expect(label(n({ type: 'pregnancyDecisionDue' }))).toBe('actionNeeded')
    // A health check alert is a heads-up: its risk shows, not "Action needed".
    expect(label(n({ type: 'sowAttention' }))).toBeNull()
    expect(riskLabelOf(n({ type: 'sowAttention', data: { riskLevel: 'medium' } }))).toBe('medium')
    expect(riskLabelOf(n({ type: 'sowAttention', settled: true }))).toBeNull()
    expect(isToDo(n({ type: 'sowAttention' }), TODAY)).toBe(false)
  })

  it('reading keeps the label (the work is still waiting); dealt with: no label, not in To do', () => {
    // "Mark all as read" must never hide overdue work.
    expect(label(n({ data: { days: 0 }, read: true }))).toBe('overdue')
    expect(isToDo(n({ data: { days: 0 }, read: true }), TODAY)).toBe(true)
    expect(label(n({ type: 'pregnancyDecisionDue', settled: true }))).toBeNull()
    expect(isToDo(n({ type: 'pregnancyDecisionDue', settled: true }), TODAY)).toBe(false)
    expect(isToDo(n({ type: 'pregnancyDecisionDue' }), TODAY)).toBe(true)
    // Just news: never To do.
    expect(isToDo(n({ type: 'taskCompleted' }), TODAY)).toBe(false)
  })
})

describe('filters', () => {
  it('tabs: Due today holds decisions too; Overdue; Caretaker = what they did', () => {
    expect(isDueTodayTab(n({ type: 'caretakerLeaveRequested' }), TODAY)).toBe(true)
    expect(isDueTodayTab(n({ type: 'careDue', data: { dueDate: TODAY } }), TODAY)).toBe(true)
    expect(isOverdueTab(n({ type: 'careDue', data: { dueDate: '2026-10-15' } }), TODAY)).toBe(true)
    expect(isFromCaretaker(n({ type: 'taskCompleted', data: { caretakerName: 'K' } }))).toBe(true)
    expect(isFromCaretaker(n({ type: 'farrowingReminder' }))).toBe(false)
  })

  it('a task due today turns Overdue once its time passes (same as the Tasks page)', () => {
    const x = n({ data: { days: 0, dueDate: TODAY, dueTime: '09:00' } })
    expect(notificationStyle(x, TODAY, new Date(2026, 9, 16, 8, 30)).urgency).toBe('dueToday')
    expect(notificationStyle(x, TODAY, new Date(2026, 9, 16, 9, 0)).urgency).toBe('overdue')
  })

  it('one sow / one caretaker', () => {
    const x = n({ data: { sowNumber: 'AUG 31', caretakerName: 'K' } })
    expect(matchesName(x, { kind: 'sow', name: 'AUG 31' })).toBe(true)
    expect(matchesName(x, { kind: 'sow', name: 'SEP 21' })).toBe(false)
    expect(matchesName(x, { kind: 'caretaker', name: 'K' })).toBe(true)
  })
})

describe('the text follows today; neat grouping', () => {
  it('"in N days" is counted from today', () => {
    // Sent Oct 14 "in 2 days" → today (Oct 16) it's due today.
    expect(daysNow(n({ data: { days: 2 } }), TODAY)).toBe(0)
    expect(daysNow(n({ data: { days: 1 } }), TODAY)).toBe(-1)
    expect(dueDateOf(n({ data: { days: 1 } }))).toBe('2026-10-15')
  })

  it('dates: relative when close, no year when it is this year', () => {
    const t = (key: string, values?: Record<string, string | number>) =>
      key === 'notifDaysAgo' ? `${values?.n} days ago` : key === 'notifOnDate' ? String(values?.date) : key
    expect(relDay(t as never, '2026-10-15', TODAY)).toBe('notifDayYesterday')
    expect(relDay(t as never, '2026-10-12', TODAY)).toBe('4 days ago')
    expect(relDay(t as never, '2026-10-02', TODAY)).toBe('Oct 2')
    expect(shortDay('2026-10-15', TODAY)).toBe('Oct 15')
    expect(shortDay('2025-12-01', TODAY)).toBe('Dec 1, 2025')
  })

  it('the same news by the same person groups; anything to do never does', () => {
    const del = (id: string) =>
      n({ id, type: 'taskDeleted', data: { caretakerName: 'K', taskTitle: id, taskCategory: 'general' } })
    const groups = groupNews([del('a'), del('b'), n({ id: 'o', type: 'taskOverdue' }), n({ id: 'p', type: 'taskOverdue' }), del('c')])
    expect(groups.map((g) => [g.lead.id, g.rest.map((r) => r.id)])).toEqual([
      ['a', ['b', 'c']],
      ['o', []],
      ['p', []],
    ])
  })

  it('older than 30 days is tucked away', () => {
    expect(isOld(n({ createdAt: '2026-09-10T01:00:00.000Z' }), TODAY)).toBe(true)
    expect(isOld(n({ createdAt: '2026-10-01T01:00:00.000Z' }), TODAY)).toBe(false)
  })
})
