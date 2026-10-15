// A task is Overdue once its day is over — or, on its day, once its time
// has passed (Manila time). A task with no time waits until the day ends.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { taskStatus } from './taskCategories'

afterEach(() => vi.useRealTimers())

describe('taskStatus — date and time', () => {
  it('today: before its time it is not late; after its time it is Overdue', () => {
    vi.useFakeTimers()
    // 10:30 AM in Manila (UTC+8) on Oct 15, 2026.
    vi.setSystemTime(new Date('2026-10-15T02:30:00.000Z'))
    expect(taskStatus({ completed: false, dueDate: '2026-10-15', dueTime: '11:00' })).toBe('upcoming')
    expect(taskStatus({ completed: false, dueDate: '2026-10-15', dueTime: '09:00' })).toBe('overdue')
    // No time: late only once the day is over.
    expect(taskStatus({ completed: false, dueDate: '2026-10-15' })).toBe('upcoming')
    expect(taskStatus({ completed: false, dueDate: '2026-10-14' })).toBe('overdue')
    expect(taskStatus({ completed: true, dueDate: '2026-10-14', dueTime: '09:00' })).toBe('completed')
  })
})
