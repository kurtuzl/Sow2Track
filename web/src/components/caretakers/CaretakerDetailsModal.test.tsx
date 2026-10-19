// Caretaker Details popup: who, status and stats; Assigned sows (Assign Sow,
// show all) beside what they can do (read-only); Open tasks (Mark Done / Do
// health assessment); Task history (newest first, latest five, Undo / Delete); Remove.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { CaretakerDetailsModal } from './CaretakerDetailsModal'
import { caretakerReturnPath } from '../../lib/backToCaretaker'
import * as tasksApi from '../../lib/api/tasks'
import { formatTime12h, getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { Caretaker, Sow, Task } from '../../lib/types'
import type { PlanWork } from '../../lib/ownerWork'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (o) => {
  const actual = await o<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, complete: vi.fn() } }
})

const en = translations.en
const today = getTodayString()
const CARETAKER = { id: 'c1', name: 'Kurtaker', email: 'k@x.com', status: 'active', canManageCare: false, canDecidePregnancy: false } as Caretaker
const SOW = { id: 's1', tagId: 'S-001', breed: 'Landrace', status: 'Open', assignedTo: 'c1', archived: false } as Sow
const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    title: 'Task',
    description: '',
    category: 'general',
    sowId: null,
    dueDate: addDaysToDate(today, 3),
    dueTime: '',
    completed: false,
    completedAt: null,
    assignedTo: 'c1',
    createdAt: '',
    ...over,
  }) as Task

afterEach(cleanup)

function renderModal(tasks: Task[]) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  const handlers = {
    onClose: vi.fn(),
    onAssignTask: vi.fn(),
    onCreateTask: vi.fn(),
    onRemove: vi.fn(),
    onTaskChanged: vi.fn(),
    onTaskDeleted: vi.fn(),
  }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <MemoryRouter>
        <CaretakerDetailsModal caretaker={CARETAKER} sows={[SOW]} tasks={tasks} breedings={[]} {...handlers} />
      </MemoryRouter>
    </LanguageContext.Provider>,
  )
  return handlers
}

describe('CaretakerDetailsModal', () => {
  it('hero: name and the Tasks page tiles; a tile opens its list (tap again: all)', () => {
    renderModal([task({ id: 'a' }), task({ id: 'b', completed: true, completedAt: '2026-10-01T08:00:00.000Z' })])
    expect(screen.getByRole('heading', { name: 'Kurtaker' })).toBeTruthy()
    expect(screen.queryByTestId('stat-farrowings')).toBeNull()
    expect(screen.getByTestId('details-stat-completed').textContent).toContain('1')
    // Completed tile → the Completed tab (ringed); again → back to To do.
    fireEvent.click(screen.getByTestId('details-stat-completed'))
    expect(screen.getByTestId('details-tab-history').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('details-stat-completed').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByTestId('details-stat-completed'))
    expect(screen.getByTestId('details-tab-open').getAttribute('aria-selected')).toBe('true')
    // Overdue tile → To do, filtered to Overdue; the chip lights up too.
    fireEvent.click(screen.getByTestId('details-stat-overdue'))
    expect(screen.getByTestId('todo-filter-overdue').getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByTestId('details-status')).toBeNull()
    // No sow assignment any more: no "Assign Sow" here.
    expect(screen.queryByTestId('details-manage-sows')).toBeNull()
  })

  it('Done completes a task; a Health Assessment task offers "Do health assessment"', async () => {
    const plain = task({ id: 'n1', title: 'Clean pen' })
    vi.mocked(tasksApi.taskApi.complete).mockResolvedValue({ ...plain, completed: true })
    const h = renderModal([
      task({ id: 'ha1', title: 'Health Assessment - S-001', category: 'health-monitoring', action: 'health_assessment', sowId: 's1' } as Partial<Task>),
      plain,
    ])
    expect(screen.getByTestId('do-assessment-ha1').textContent).toContain(en.doAssessmentButton)
    fireEvent.click(screen.getByTestId('caretaker-mark-done-n1'))
    await waitFor(() => expect(h.onTaskChanged).toHaveBeenCalledWith({ ...plain, completed: true }))
  })

  it('an overdue task says Overdue', () => {
    renderModal([task({ id: 'late', title: 'Late one', dueDate: addDaysToDate(today, -2) })])
    expect(screen.getByTestId('status-pill').textContent).toBe(en.overdueBadge)
    expect(screen.getByTestId('details-stat-overdue').textContent).toBe(`1${en.taskStatOverdue}`)
  })

  it('a vaccine task also offers "Open in Vaccination & Care"; back comes to these details on that task', () => {
    renderModal([
      task({ id: 'vx', title: 'Give E. coli Vaccine', category: 'vaccination', action: 'vaccination_record', sowId: 's1', vaccinationRecordId: 'r1' } as Partial<Task>),
    ])
    expect(screen.getByTestId('open-in-care-vx').textContent).toContain(en.openInVaxCare)
    expect(screen.getByTestId('caretaker-mark-done-vx')).toBeTruthy()
    expect(caretakerReturnPath({ caretakerId: 'c1', name: 'Kurtaker', taskId: 'vx' })).toBe('/caretaker?caretakerId=c1&taskId=vx')
  })

  it('not yet: a vaccine before its date and a heat check before its window say so, and their button is off', () => {
    const later = addDaysToDate(today, 30)
    renderModal([
      task({
        id: 'vx2',
        title: 'Give E. coli Vaccine',
        category: 'vaccination',
        action: 'vaccination_record',
        sowId: 's1',
        vaccinationRecord: { id: 'r1', name: 'E. coli', category: 'vaccine', type: 'sow', timingKey: null, scheduledDate: later, completed: false, completedDate: null },
      } as Partial<Task>),
      task({ id: 'hc', title: 'Heat check - S-001', category: 'heat-check', action: 'heat_check', sowId: 's1', dueDate: later } as Partial<Task>),
      task({ id: 'now', title: 'Clean pen', dueDate: today }),
    ])
    expect(screen.getByTestId('not-yet-vx2').textContent).toContain('Can be done from')
    expect((screen.getByTestId('caretaker-mark-done-vx2') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('not-yet-hc').textContent).toContain('Can be recorded from')
    expect((screen.getByTestId('do-heat-check-hc') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByTestId('not-yet-now')).toBeNull()
    expect((screen.getByTestId('caretaker-mark-done-now') as HTMLButtonElement).disabled).toBe(false)
  })

  it('their pen jobs (sows they farrow) are listed and counted with their tasks, as on their phone', () => {
    const t = (key: TranslationKey, values?: Record<string, string | number>) =>
      values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
    const pen = {
      kind: 'plan',
      id: 'plan-r9',
      record: {
        id: 'r9',
        name: 'Pen cleaning',
        type: 'sow',
        category: 'practice',
        timingKey: null,
        scheduledDate: addDaysToDate(today, 5),
        completed: false,
        completedDate: null,
        sowId: 's1',
        breedingId: 'b1',
      },
      sow: SOW,
      date: addDaysToDate(today, 5),
      state: 'upcoming',
      writable: true,
      notBefore: null,
      doneKey: '',
    } as unknown as PlanWork
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <MemoryRouter>
          <CaretakerDetailsModal
            caretaker={CARETAKER}
            sows={[SOW]}
            tasks={[task({ id: 'a', title: 'Clean feeder' })]}
            penWork={[pen]}
            breedings={[]}
            onClose={vi.fn()}
            onAssignTask={vi.fn()}
            onCreateTask={vi.fn()}
            onRemove={vi.fn()}
            onTaskChanged={vi.fn()}
            onTaskDeleted={vi.fn()}
          />
        </MemoryRouter>
      </LanguageContext.Provider>,
    )
    expect(screen.getByTestId('pen-work-r9')).toBeTruthy()
    expect(screen.getByTestId('details-tab-open').textContent).toContain('2')
  })

  it('To do narrows like the Tasks page: Overdue shows only late tasks', () => {
    renderModal([
      task({ id: 'late', title: 'Late one', dueDate: addDaysToDate(today, -2) }),
      task({ id: 'soon', title: 'Soon one', dueDate: addDaysToDate(today, 3) }),
    ])
    expect(screen.getByTestId('details-tab-open').textContent).toContain(en.ctTabToDo)
    fireEvent.click(screen.getByTestId('todo-filter-overdue'))
    expect(screen.getByText('Late one')).toBeTruthy()
    expect(screen.queryByText('Soon one')).toBeNull()
    fireEvent.click(screen.getByTestId('todo-filter-all'))
    expect(screen.getByText('Soon one')).toBeTruthy()
  })

  it('Task History shows the latest five, then "Show older"', () => {
    renderModal(
      Array.from({ length: 7 }, (_, i) =>
        task({ id: `d${i}`, title: `Done ${i}`, completed: true, completedAt: `2026-10-0${i + 1}T08:00:00.000Z` }),
      ),
    )
    fireEvent.click(screen.getByTestId('details-tab-history'))
    expect(screen.queryByText('Done 0')).toBeNull()
    fireEvent.click(screen.getByTestId('details-history-toggle'))
    expect(screen.getByText('Done 0')).toBeTruthy()
    // Delete is a red text button ("Delete task" tooltip); Undo only on tasks the Owner did.
    expect(screen.getByTestId('history-delete-d0').textContent).toBe(en.delete)
    expect(screen.getByTestId('history-delete-d0').getAttribute('title')).toBe(en.deleteTaskTitle)
    expect(screen.queryByTestId('history-undo-d0')).toBeNull()
  })

  it('Task History: newest first', () => {
    renderModal([
      task({ id: 'a', title: 'Older', completed: true, completedAt: '2026-10-01T08:00:00.000Z' }),
      task({ id: 'b', title: 'Newer', completed: true, completedAt: '2026-10-05T08:00:00.000Z' }),
    ])
    fireEvent.click(screen.getByTestId('details-tab-history'))
    const titles = screen.getAllByText(/^(Older|Newer)$/).map((el) => el.textContent)
    expect(titles).toEqual(['Newer', 'Older'])
  })

  it('Undo (Restore task) on a task you finished; Delete asks before removing', () => {
    renderModal([
      task({ id: 'mine', title: 'Mine', completed: true, completedAt: '2026-10-05T08:00:00.000Z', completedByRole: 'owner' } as Partial<Task>),
      task({ id: 'open1', title: 'Open one' }),
    ])
    fireEvent.click(screen.getByTestId('details-tab-history'))
    expect(screen.getByTestId('history-undo-mine').getAttribute('title')).toBe(en.restoreTaskTitle)
    fireEvent.click(screen.getByTestId('history-delete-mine'))
    expect(screen.getByText(en.deleteThisTaskTitle)).toBeTruthy()
    fireEvent.click(screen.getByText(en.cancel))
    fireEvent.click(screen.getByTestId('details-tab-open'))
    expect(screen.getByTestId('task-delete-open1').getAttribute('title')).toBe(en.deleteTaskTitle)
  })

  it('who completed it is picked out in green — their name, or "you"', () => {
    renderModal([
      task({ id: 'theirs', title: 'Theirs', completed: true, completedAt: '2026-10-08T08:00:00.000Z', completedByRole: 'caretaker', completedByName: 'Kurtaker' } as Partial<Task>),
      task({ id: 'mine', title: 'Mine', completed: true, completedAt: '2026-10-05T08:00:00.000Z', completedByRole: 'owner' } as Partial<Task>),
    ])
    fireEvent.click(screen.getByTestId('details-tab-history'))
    const theirs = screen.getByTestId('history-by-theirs')
    expect(theirs.textContent).toMatch(/^Completed by Kurtaker/)
    expect(screen.getByTestId('history-by-theirs-time').textContent).toContain(formatTime12h(new Date('2026-10-08T08:00:00.000Z')))
    expect(screen.getByTestId('history-by-theirs-who').textContent).toBe('Kurtaker')
    const mine = screen.getByTestId('history-by-mine')
    expect(mine.textContent).toMatch(/^Completed by you/)
    // each done task is a faded card with a Completed pill
    expect(screen.getByTestId('done-card-theirs').textContent).toContain(en.filterCompleted)
    expect(screen.getByTestId('history-by-mine-who').textContent).toBe(en.ctYouWord)
  })

  it('farrowings: counted in the tile (the pregnancies you gave them)', () => {
    const t = (key: TranslationKey, values?: Record<string, string | number>) =>
      values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
    const later = { id: 'b2', sowId: 's2', sowNumber: 'LATE', expectedFarrowingDate: addDaysToDate(today, 30), completed: false, pregnancyStatus: 'confirmed', farrowingCaretakerId: 'c1' }
    const soon = { id: 'b1', sowId: 's1', sowNumber: 'S-001', expectedFarrowingDate: addDaysToDate(today, 5), completed: false, pregnancyStatus: 'confirmed', farrowingCaretakerId: 'c1' }
    const someoneElses = { id: 'b3', sowId: 's3', sowNumber: 'X', expectedFarrowingDate: addDaysToDate(today, 2), completed: false, pregnancyStatus: 'confirmed', farrowingCaretakerId: 'c9' }
    const farrowed = { ...soon, id: 'b4', completed: true }
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <MemoryRouter>
          <CaretakerDetailsModal
            caretaker={CARETAKER}
            sows={[SOW]}
            tasks={[]}
            breedings={[later, soon, someoneElses, farrowed] as never}
            onClose={vi.fn()}
            onAssignTask={vi.fn()}
            onCreateTask={vi.fn()}
            onRemove={vi.fn()}
            onTaskChanged={vi.fn()}
            onTaskDeleted={vi.fn()}
          />
        </MemoryRouter>
      </LanguageContext.Provider>,
    )
    // Only the tile now (no list): theirs, not someone else's or a done one.
    expect(screen.queryByTestId('details-farrowings')).toBeNull()
    expect(screen.queryByTestId('stat-farrowings')).toBeNull()
  })

  it('what they can do: a read-only list (no switches) — you plan and decide', () => {
    renderModal([])
    const panel = screen.getByTestId('details-can-do')
    expect(panel.textContent).toContain(formatTranslation(en.ctCanTitle, { name: 'Kurtaker' }))
    expect(panel.textContent).toContain(en.ctCanRecordHeat)
    expect(panel.textContent).toContain(en.ctOnlyOwner)
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('Give My Task, New Task, Remove and back call their handlers', () => {
    const h = renderModal([])
    fireEvent.click(screen.getByText(en.assignTask))
    fireEvent.click(screen.getByText(en.newTaskButton))
    fireEvent.click(screen.getByTestId('details-remove'))
    fireEvent.click(screen.getByTestId('caretaker-details-back'))
    expect(h.onAssignTask).toHaveBeenCalled()
    expect(h.onCreateTask).toHaveBeenCalled()
    expect(h.onRemove).toHaveBeenCalled()
    expect(h.onClose).toHaveBeenCalled()
  })
})
