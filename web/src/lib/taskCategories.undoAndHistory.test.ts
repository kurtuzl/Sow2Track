// Focused unit tests for taskCategories.ts's two pure helpers (used by
// TasksPage.tsx) — no component rendering/API mocking needed since both are
// plain data transforms.
//
// isStillOwnerTask backs two bug fixes:
//  1. Undo flow: reopening an Owner-completed Caretaker task must drop it
//     from the Owner Tasks page's Owner-only `tasks` state (it belongs back
//     under the Caretaker's own Active Tasks, not Owner Active Tasks).
//  2. Task History order: completedTasks must sort by completion recency,
//     not whatever order the page's due-date-sorted `tasks` state happens
//     to be in.

import { describe, it, expect } from 'vitest'
import { isStillOwnerTask, sortByCompletedDesc } from './taskCategories'
import type { Task } from './types'

function task(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Task',
    description: '',
    category: 'general',
    sowId: null,
    dueDate: '2026-01-01',
    dueTime: '09:00',
    completed: false,
    completedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    assignedTo: null,
    completedByRole: null,
    ...overrides,
  }
}

describe('isStillOwnerTask', () => {
  it('is true for an unassigned task, completed or not', () => {
    expect(isStillOwnerTask(task({ assignedTo: null, completed: false }))).toBe(true)
    expect(isStillOwnerTask(task({ assignedTo: null, completed: true, completedByRole: null }))).toBe(true)
  })

  it('is true for a Caretaker-assigned task the Owner completed', () => {
    expect(isStillOwnerTask(task({ assignedTo: 'c1', completed: true, completedByRole: 'owner' }))).toBe(true)
  })

  it('is false for a Caretaker-assigned task that is active (never an Owner task)', () => {
    expect(isStillOwnerTask(task({ assignedTo: 'c1', completed: false, completedByRole: null }))).toBe(false)
  })

  it('is false for a Caretaker-assigned task the Owner just undid (the Undo bug)', () => {
    // Exactly what POST /api/tasks/:id/reopen returns for a Caretaker task
    // the Owner had completed: completed flips back to false and
    // completedByRole clears, but assignedTo is untouched by the backend.
    const reopened = task({ assignedTo: 'c1', completed: false, completedByRole: null })
    expect(isStillOwnerTask(reopened)).toBe(false)
  })

  it('is false for a task completed by the Caretaker themselves', () => {
    expect(isStillOwnerTask(task({ assignedTo: 'c1', completed: true, completedByRole: 'caretaker' }))).toBe(false)
  })
})

describe('sortByCompletedDesc', () => {
  it('orders most-recently-completed first, across different days', () => {
    const oldest = task({ id: 'a', completedAt: '2026-01-01T09:00:00.000Z' })
    const middle = task({ id: 'b', completedAt: '2026-01-15T09:00:00.000Z' })
    const newest = task({ id: 'c', completedAt: '2026-01-20T09:00:00.000Z' })

    const sorted = sortByCompletedDesc([oldest, newest, middle])

    expect(sorted.map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })

  it('is not affected by due date, title, or id order', () => {
    // Deliberately due-date-ascending and id-ascending in the OPPOSITE order
    // of their actual completion order, so a due-date or id based sort would
    // fail this assertion. Matches the exact scenario from the bug report:
    // Task A (dueDate Oct 1, completedAt Oct 5) must come before Task B
    // (dueDate Oct 5, completedAt Oct 2).
    const taskA = task({ id: 'a', title: 'Task A', dueDate: '2026-10-01', completedAt: '2026-10-05T12:00:00.000Z' })
    const taskB = task({ id: 'b', title: 'Task B', dueDate: '2026-10-05', completedAt: '2026-10-02T12:00:00.000Z' })

    const sorted = sortByCompletedDesc([taskB, taskA])

    expect(sorted.map((t) => t.id)).toEqual(['a', 'b'])
  })

  it('breaks SAME-DAY ties by time of day, newest time first', () => {
    // The exact scenario from the bug report: three tasks all completed on
    // 2026-10-05, at three different times. A due-date-only or
    // date-only-completedAt sort would tie all three and fall back to
    // arbitrary/array order — this proves time-of-day actually decides it.
    const postcore = task({ id: 'postcore', title: 'POSTCORE', completedAt: '2026-10-05T09:45:00.000Z' })
    const ligo = task({ id: 'ligo', title: 'Ligo', completedAt: '2026-10-05T08:20:00.000Z' })
    const returnTask = task({ id: 'return', title: 'RETURN', completedAt: '2026-10-05T10:30:00.000Z' })

    // Passed in deliberately scrambled array order.
    const sorted = sortByCompletedDesc([postcore, returnTask, ligo])

    expect(sorted.map((t) => t.id)).toEqual(['return', 'postcore', 'ligo'])
  })

  it('a missing completedAt never outranks a task with a real completedAt, even one with an earlier dueDate', () => {
    // The legacy-data safety net must never let a record with NO completedAt
    // sort above a record that genuinely has one — not even when the
    // completedAt-less record's own dueDate is later than the other's
    // completedAt would suggest.
    const noCompletedAt = task({ id: 'legacy', completedAt: null, dueDate: '2026-12-31' })
    const withCompletedAt = task({ id: 'normal', completedAt: '2026-01-05T00:00:00.000Z' })

    const sorted = sortByCompletedDesc([noCompletedAt, withCompletedAt])

    expect(sorted.map((t) => t.id)).toEqual(['normal', 'legacy'])
  })
})
