// Caretaker Details popup: who, status and stats; Assigned sows (Assign Sow,
// show all) beside Permissions (two switches); Open tasks (Mark Done / Do
// health assessment); Task history (newest first, latest five, Undo / Delete); Remove.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { CaretakerDetailsModal } from './CaretakerDetailsModal'
import * as caretakersApi from '../../lib/api/caretakers'
import * as tasksApi from '../../lib/api/tasks'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { Caretaker, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/caretakers', async (o) => {
  const actual = await o<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, setCarePermission: vi.fn(), setPregnancyPermission: vi.fn() } }
})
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
    onManageSows: vi.fn(),
    onAssignTask: vi.fn(),
    onCreateTask: vi.fn(),
    onRemove: vi.fn(),
    onTaskChanged: vi.fn(),
    onTaskDeleted: vi.fn(),
    onCaretakerChanged: vi.fn(),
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
  it('hero: name and the three stats; their sow with Manage', () => {
    const h = renderModal([task({ id: 'a' }), task({ id: 'b', completed: true, completedAt: '2026-10-01T08:00:00.000Z' })])
    expect(screen.getByRole('heading', { name: 'Kurtaker' })).toBeTruthy()
    expect(screen.getByTestId('stat-sows').textContent).toBe('1')
    expect(screen.getByTestId('stat-tasks').textContent).toBe('1')
    expect(screen.getByTestId('stat-completed').textContent).toBe('1')
    expect(screen.getByTestId('details-status').textContent).toBe(en.ctStatusOnTrack)
    expect(screen.getByTestId('details-sows').textContent).toContain('S-001')
    fireEvent.click(screen.getByTestId('details-manage-sows'))
    expect(h.onManageSows).toHaveBeenCalled()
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
    expect(screen.getByTestId('details-status').textContent).toBe(formatTranslation(en.vaxOverdueCount, { n: 1 }))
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
    // Undo / Delete are text buttons; Undo only on tasks the Owner did.
    expect(screen.getByTestId('history-delete-d0').textContent).toBe(en.delete)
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
    expect(theirs.textContent).toMatch(/^Completed by Kurtaker on /)
    expect(theirs.querySelector('span')!.textContent).toBe('Kurtaker')
    const mine = screen.getByTestId('history-by-mine')
    expect(mine.textContent).toMatch(/^Completed by you on /)
    expect(mine.querySelector('span')!.textContent).toBe(en.ctYouWord)
  })

  it('sows: three, then "Show all (n)"; expanded it says "Show less"', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ ...SOW, id: `s${i}`, tagId: `S-00${i}` }) as Sow)
    const t = (key: TranslationKey, values?: Record<string, string | number>) =>
      values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <MemoryRouter>
          <CaretakerDetailsModal
            caretaker={CARETAKER}
            sows={many}
            tasks={[]}
            breedings={[]}
            onClose={vi.fn()}
            onManageSows={vi.fn()}
            onAssignTask={vi.fn()}
            onCreateTask={vi.fn()}
            onRemove={vi.fn()}
            onTaskChanged={vi.fn()}
            onTaskDeleted={vi.fn()}
            onCaretakerChanged={vi.fn()}
          />
        </MemoryRouter>
      </LanguageContext.Provider>,
    )
    const toggle = screen.getByTestId('details-sows-toggle')
    expect(toggle.textContent).toBe(`${en.showAllSows} (5)`)
    expect(screen.queryByText('S-004')).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByText('S-004')).toBeTruthy()
    expect(screen.getByTestId('details-sows-toggle').textContent).toBe(en.showLess)
  })

  it('the Care Planning switch saves', async () => {
    vi.mocked(caretakersApi.caretakerApi.setCarePermission).mockResolvedValue({ ...CARETAKER, canManageCare: true })
    const h = renderModal([])
    fireEvent.click(screen.getByTestId('details-care-switch'))
    await waitFor(() => expect(caretakersApi.caretakerApi.setCarePermission).toHaveBeenCalledWith('c1', true))
    expect(h.onCaretakerChanged).toHaveBeenCalledWith({ ...CARETAKER, canManageCare: true })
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
