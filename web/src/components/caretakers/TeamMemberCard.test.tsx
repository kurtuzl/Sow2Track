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
import type { Caretaker, Sow, Task } from '../../lib/types'

const en = translations.en
afterEach(cleanup)

const today = getTodayString()
const caretaker = { id: 'c1', name: 'Kurtaker', email: 'k@x.com', status: 'active', canManageCare: false } as Caretaker
const sow = (id: string) => ({ id, tagId: id.toUpperCase(), breed: 'Landrace' }) as Sow
const task = (id: string, dueDate: string, completed = false) =>
  ({ id, title: `Task ${id}`, dueDate, dueTime: '', completed, category: 'general', assignedTo: 'c1' }) as unknown as Task

function renderCard(tasks: Task[]) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  const handlers = {
    onAssignSows: vi.fn(),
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
        assignedSows={Array.from({ length: 7 }, (_, i) => sow(`s${i + 1}`))}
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
    expect(screen.getByTestId('team-member-status').textContent).toBe(en.ctStatusOnTrack)
    expect(screen.getByTestId('stat-sows').textContent).toBe('7')
    expect(screen.getByTestId('stat-tasks').textContent).toBe('1')
    expect(screen.getByTestId('stat-completed').textContent).toBe('1')
    expect(screen.getByTestId('team-member-progress').textContent).toBe(
      formatTranslation(en.ctTasksDoneOf, { done: 1, total: 2 }),
    )
    expect(screen.getByTestId('team-member-next').textContent).toContain('Task 1')
  })

  it('overdue: red "N overdue" pill that opens their overdue tasks', () => {
    const h = renderCard([task('late', addDaysToDate(today, -2)), task('later', addDaysToDate(today, 4))])
    expect(screen.getByTestId('team-member-status').textContent).toBe(formatTranslation(en.vaxOverdueCount, { n: 1 }))
    fireEvent.click(screen.getByTestId('team-member-overdue'))
    expect(h.onViewOverdueTasks).toHaveBeenCalled()
    expect(h.onViewDetails).not.toHaveBeenCalled()
  })

  it('due today: amber pill; no tasks: "No open tasks"', () => {
    renderCard([task('now', today)])
    expect(screen.getByTestId('team-member-status').textContent).toBe(en.ctStatusDueToday)
    cleanup()
    renderCard([])
    expect(screen.getByTestId('team-member-next').textContent).toContain(en.ctNoOpenTasks)
  })

  it('actions call their handlers without opening the details', () => {
    const h = renderCard([])
    fireEvent.click(screen.getByText(en.assignTask))
    fireEvent.click(screen.getByText(en.newTaskButton))
    fireEvent.click(screen.getByTestId('team-member-assign-sows'))
    expect(h.onAssignTask).toHaveBeenCalled()
    expect(h.onCreateTask).toHaveBeenCalled()
    expect(h.onAssignSows).toHaveBeenCalled()
    expect(h.onViewDetails).not.toHaveBeenCalled()
  })

  it('View details, or the card itself, opens the details', () => {
    const h = renderCard([])
    fireEvent.click(screen.getByTestId('team-member-details'))
    fireEvent.click(screen.getByTestId('team-member-c1'))
    expect(h.onViewDetails).toHaveBeenCalledTimes(2)
  })
})
