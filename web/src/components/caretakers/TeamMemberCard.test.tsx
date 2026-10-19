// The Team Members card: who and their status (On track / Due today / N
// overdue), Assigned sows · Tasks · Completed, task progress, the next task,
// then Give My Task / Assign Sow / New Task and View details (the whole card
// opens too).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { TeamMemberCard } from './TeamMemberCard'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import type { Caretaker, Task } from '../../lib/types'

const en = translations.en
afterEach(cleanup)

const today = getTodayString()
const caretaker = { id: 'c1', name: 'Kurtaker', email: 'k@x.com', status: 'active', canManageCare: false } as Caretaker
const task = (id: string, dueDate: string, completed = false) =>
  ({ id, title: `Task ${id}`, dueDate, dueTime: '', completed, category: 'general', assignedTo: 'c1' }) as unknown as Task

function renderCard(tasks: Task[]) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  const handlers = {
    onAssignTask: vi.fn(),
    onCreateTask: vi.fn(),
    onReviewLeaveRequest: vi.fn(),
    onViewDetails: vi.fn(),
    onViewOverdueTasks: vi.fn(),
  }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <TeamMemberCard
        caretaker={caretaker}
        breedings={[
          { id: 'b1', sowId: 's1', expectedFarrowingDate: addDaysToDate(today, 9), completed: false, farrowingCaretakerId: 'c1' },
          { id: 'b2', sowId: 's2', expectedFarrowingDate: addDaysToDate(today, 3), completed: false, farrowingCaretakerId: 'c1' },
          { id: 'b3', sowId: 's3', expectedFarrowingDate: addDaysToDate(today, 1), completed: false, farrowingCaretakerId: 'c9' },
        ] as never}
        tasks={tasks}
        busy={false}
        {...handlers}
      />
    </LanguageContext.Provider>,
  )
  return handlers
}

describe('TeamMemberCard', () => {
  it('on track: assigned sows, tasks, completed, progress and the next task', () => {
    renderCard([task('1', addDaysToDate(today, 3)), task('2', addDaysToDate(today, -5), true)])
    // No status pill any more — the tiles say it.
    expect(screen.queryByTestId('team-member-status')).toBeNull()
    // The Tasks page's tiles: Due Today · Overdue · Upcoming · Completed.
    expect(screen.getByTestId('team-member-stat-due-today').textContent).toBe(`0${en.taskStatDueToday}`)
    expect(screen.getByTestId('team-member-stat-overdue').textContent).toBe(`0${en.taskStatOverdue}`)
    expect(screen.getByTestId('team-member-stat-upcoming').textContent).toBe(`1${en.taskStatUpcoming}`)
    expect(screen.getByTestId('team-member-stat-completed').textContent).toBe(`1${en.taskStatCompleted}`)
    expect(screen.getByTestId('team-member-next').textContent).toContain('Task 1')
  })

  it('overdue: the Overdue tile counts it and opens their details', () => {
    const h = renderCard([task('late', addDaysToDate(today, -2)), task('later', addDaysToDate(today, 4))])
    expect(screen.getByTestId('team-member-stat-overdue').textContent).toBe(`1${en.taskStatOverdue}`)
    fireEvent.click(screen.getByTestId('team-member-stat-overdue'))
    expect(h.onViewDetails).toHaveBeenCalled()
  })

  it('due today: amber pill; no tasks: "No open tasks"', () => {
    renderCard([task('now', today)])
    expect(screen.getByTestId('team-member-stat-due-today').textContent).toBe(`1${en.taskStatDueToday}`)
    cleanup()
    renderCard([])
    expect(screen.getByTestId('team-member-next').textContent).toContain(en.ctNoOpenTasks)
  })

  it('last done: their latest finished task; no permission chips', () => {
    cleanup()
    const t = (key: TranslationKey, values?: Record<string, string | number>) =>
      values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <TeamMemberCard
          caretaker={{ ...caretaker, canManageCare: true, canDecidePregnancy: false }}
          tasks={[
            { ...task('old', addDaysToDate(today, -9), true), completedAt: '2026-10-01T08:00:00.000Z' },
            { ...task('new', addDaysToDate(today, -2), true), completedAt: '2026-10-08T08:00:00.000Z' },
          ]}
          busy={false}
          onAssignTask={vi.fn()}
          onCreateTask={vi.fn()}
          onReviewLeaveRequest={vi.fn()}
          onViewDetails={vi.fn()}
          onViewOverdueTasks={vi.fn()}
        />
      </LanguageContext.Provider>,
    )
    expect(screen.getByTestId('team-member-last-done').textContent).toContain('Task new')
    // no permission chips — the Owner plans and decides
    expect(screen.queryByTestId('team-member-permissions')).toBeNull()
  })

  it('actions call their handlers without opening the details', () => {
    const h = renderCard([])
    fireEvent.click(screen.getByText(en.assignTask))
    fireEvent.click(screen.getByText(en.newTaskButton))
    // No sow assignment any more: no "Assign Sow" button.
    expect(screen.queryByTestId('team-member-assign-sows')).toBeNull()
    expect(h.onAssignTask).toHaveBeenCalled()
    expect(h.onCreateTask).toHaveBeenCalled()
    expect(h.onViewDetails).not.toHaveBeenCalled()
  })

  it('View details, or the card itself, opens the details', () => {
    const h = renderCard([])
    fireEvent.click(screen.getByTestId('team-member-details'))
    fireEvent.click(screen.getByTestId('team-member-c1'))
    expect(h.onViewDetails).toHaveBeenCalledTimes(2)
  })
})
