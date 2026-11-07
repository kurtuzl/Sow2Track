// Tasks page cards — Figma status styling: Overdue (red), Due Today (amber),
// Completed (green), Pending/Upcoming (neutral); plus the Figma due-line
// prefixes and the completed card's notes / "completed by" row.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ApiError } from '../../lib/api/client'
import { TasksPage } from './TasksPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import * as tasksApi from '../../lib/api/tasks'
import * as sowsApi from '../../lib/api/sows'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Task } from '../../lib/types'
import { pickMenu, menuOptionLabels } from '../../components/ui/menuSelectTesting'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn(), complete: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn() } }
})

const en = translations.en

const task = (id: string, dueDate: string, over: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  description: '',
  category: 'general',
  sowId: null,
  dueDate,
  dueTime: '09:00',
  completed: false,
  completedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  assignedTo: null,
  ...over,
})

const card = (id: string) => document.getElementById(`task-${id}`) as HTMLElement

function renderPage() {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <MemoryRouter initialEntries={['/tasks']}>
      <LanguageContext.Provider value={lang}>
        <TasksPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.list).mockReset().mockResolvedValue([
    task('over', '2000-01-01'),
    task('today', getTodayString(), { dueTime: '23:59' }),
    task('later', '2099-01-01'),
    task('done', '2000-01-02', {
      completed: true,
      completedAt: '2026-10-08T01:00:00.000Z',
      completedByName: 'Kurt',
      completedByRole: 'owner',
      completionNotes: 'Pen cleaned.',
    }),
  ])
  vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockReset().mockResolvedValue([])
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(caretakersApi.caretakerApi.list).mockReset().mockResolvedValue([])
})
afterEach(() => cleanup())

describe('Tasks page — card status styling (Figma)', () => {
  it('Overdue is red, Due Today is amber, Upcoming is neutral — a status pill beside the title; the date line stays calm', async () => {
    renderPage()
    await screen.findByText('Task over')

    expect(card('over').className).toContain('border-red-200')
    expect(card('over').className).toContain('bg-red-50/30')
    expect(within(card('over')).getByTestId('status-pill').textContent).toBe(en.overdueBadge)
    expect(within(card('over')).getByTestId('task-due-line').className).toContain('text-neutral-500')
    expect(within(card('over')).getByTestId('task-due-date').textContent).toBe('Jan 1, 2000')

    expect(card('today').className).toContain('border-amber-200')
    expect(card('today').className).toContain('bg-amber-50/30')
    expect(within(card('today')).getByTestId('status-pill').textContent).toBe(en.filterDueToday)
    expect(within(card('today')).getByTestId('task-due-date').textContent).toBe(en.dueDateToday)

    expect(card('later').className).toContain('border-neutral-200')
    expect(card('later').className).not.toMatch(/red-|amber-|emerald-50/)
    expect(within(card('later')).queryByTestId('status-pill')).toBeNull()
    expect(within(card('later')).getByTestId('kind-chip').textContent).toBe(en.kindFarmTask)
    expect(within(card('later')).getByTestId('task-due-date').textContent).toBe('Jan 1, 2099')
  })

  it('Completed is a subtle green card with its notes box and "completed by" row', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(screen.getByRole('button', { name: en.filterCompleted }))

    const done = await screen.findByText('Task done')
    expect(card('done').className).toContain('border-emerald-100')
    expect(card('done').className).toContain('bg-emerald-50/30')
    expect(done.className).toContain('line-through')
    expect(within(card('done')).getByText(en.completionNotesLabel)).toBeTruthy()
    expect(within(card('done')).getByText('Pen cleaned.')).toBeTruthy()
    // No due-status prefix on a completed card.
    // Completed: plain date, no relative hint.
    expect(within(card('done')).getByTestId('task-due-date').textContent).toBe('Jan 2, 2000')
    expect(within(card('done')).queryByTestId('task-due-relative')).toBeNull()
  })
})

describe('Tasks page — filters', () => {
  const ids = () =>
    Array.from(document.querySelectorAll('[id^="task-"]')).map((el) => el.id.replace('task-', ''))

  it('All shows active (incomplete) tasks only, by deadline — never completed ones', async () => {
    renderPage()
    await screen.findByText('Task over')
    expect(ids()).toEqual(['over', 'today', 'later'])
  })

  it('with only completed tasks, All is empty (they appear under Completed)', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task('d1', '2000-01-01', { completed: true, completedAt: '2026-10-07T00:00:00.000Z' }),
      task('d2', '2000-01-02', { completed: true, completedAt: '2026-10-08T00:00:00.000Z' }),
    ])
    renderPage()
    await screen.findByText(en.noTasksFoundTitle)
    expect(ids()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: en.filterCompleted }))
    expect(ids()).toEqual(['d2', 'd1']) // most recently completed first
  })

  it('Completed shows only completed tasks; Missing / Due Today only active ones', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(screen.getByRole('button', { name: en.filterCompleted }))
    expect(ids()).toEqual(['done'])
    fireEvent.click(screen.getByRole('button', { name: en.filterMissing }))
    expect(ids()).toEqual(['over']) // 'done' is past due too, but completed
    fireEvent.click(screen.getByRole('button', { name: en.filterDueToday }))
    expect(ids()).toEqual(['today'])
    fireEvent.click(screen.getByRole('button', { name: en.filterAllTasks }))
    expect(ids()).toEqual(['over', 'today', 'later'])
  })
})

describe('Tasks page — Due Today tab and stat cards (Figma)', () => {
  const ids = () =>
    Array.from(document.querySelectorAll('[id^="task-"]')).map((el) => el.id.replace('task-', ''))
  const stat = (value: string) => screen.getByTestId(`task-stat-${value}`)

  it('Due Today tab shows only active tasks due today', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(screen.getByRole('button', { name: en.filterDueToday }))
    expect(ids()).toEqual(['today'])
  })

  it('Due Today tab with nothing due today shows its own empty state', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task('later', '2099-01-01')])
    renderPage()
    await screen.findByText('Task later')
    fireEvent.click(screen.getByRole('button', { name: en.filterDueToday }))
    expect(screen.getByText(en.noTasksDueTodayTitle)).toBeTruthy()
    expect(screen.getByText(en.noTasksDueTodayHint)).toBeTruthy()
  })

  it('stat cards show Due Today / Overdue / Completed counts in amber / red / green', async () => {
    renderPage()
    await screen.findByText('Task over')
    expect(stat('due-today').textContent).toBe('1' + en.taskStatDueToday)
    expect(stat('missing').textContent).toBe('1' + en.taskStatOverdue)
    expect(stat('completed').textContent).toBe('1' + en.taskStatCompleted)
    expect(stat('due-today').className).toContain('bg-amber-50')
    expect(stat('missing').className).toContain('bg-red-50')
    expect(stat('completed').className).toContain('bg-emerald-50')
  })

  it('clicking a stat card applies its filter; clicking it again returns to All', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(stat('due-today'))
    expect(ids()).toEqual(['today'])
    expect(stat('due-today').getAttribute('aria-pressed')).toBe('true')
    expect(stat('due-today').className).toContain('ring-amber-200')

    fireEvent.click(stat('missing'))
    expect(ids()).toEqual(['over'])
    fireEvent.click(stat('completed'))
    expect(ids()).toEqual(['done'])
    fireEvent.click(stat('completed'))
    expect(ids()).toEqual(['over', 'today', 'later']) // back to All: active only
    expect(stat('completed').getAttribute('aria-pressed')).toBe('false')
  })
})

describe('Tasks page — Upcoming card state', () => {
  /** YYYY-MM-DD for today (Manila) + n days. */
  const plusDays = (n: number) => {
    const d = new Date(`${getTodayString()}T00:00:00`)
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  it('each card carries its state: overdue / due-today / upcoming / completed', async () => {
    renderPage()
    await screen.findByText('Task over')
    expect(card('over').dataset.status).toBe('overdue')
    expect(card('today').dataset.status).toBe('due-today')
    expect(card('later').dataset.status).toBe('upcoming')
    fireEvent.click(screen.getByRole('button', { name: en.filterCompleted }))
    expect(card('done').dataset.status).toBe('completed')
  })

  it('an active task due tomorrow renders as Upcoming: white card, neutral gray border and due date, no status colors', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task('tomorrow', plusDays(1))])
    renderPage()
    await screen.findByText('Task tomorrow')

    const el = card('tomorrow')
    expect(el.dataset.status).toBe('upcoming')
    expect(el.className).toContain('bg-white')
    expect(el.className).toContain('border-neutral-200')
    expect(el.className).not.toMatch(/red-|amber-|emerald-/)

    const due = within(el).getByTestId('task-due-line')
    expect(due.className).toContain('text-neutral-500')
    expect(due.className).not.toMatch(/red-|amber-|emerald-|font-medium/)
    expect(within(due).getByTestId('task-due-date').textContent).toBe(en.dueDateTomorrow)
    expect(within(due).queryByTestId('task-due-relative')).toBeNull()
  })

  it('Upcoming only applies to active tasks: a completed future task is Completed (green)', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task('future-done', plusDays(3), { completed: true, completedAt: '2026-10-08T01:00:00.000Z' }),
    ])
    renderPage()
    await screen.findByText(en.noTasksFoundTitle) // not under All
    fireEvent.click(screen.getByRole('button', { name: en.filterCompleted }))
    expect(card('future-done').dataset.status).toBe('completed')
    expect(card('future-done').className).toContain('border-emerald-100')
  })
})

describe('Tasks page — Upcoming filter and stat card', () => {
  const ids = () =>
    Array.from(document.querySelectorAll('[id^="task-"]')).map((el) => el.id.replace('task-', ''))
  const stat = (value: string) => screen.getByTestId(`task-stat-${value}`)

  it('Upcoming tab shows only active tasks due after today, with the neutral Upcoming card', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(screen.getByRole('button', { name: en.filterUpcoming }))
    expect(ids()).toEqual(['later']) // not overdue, not due today, not completed
    expect(card('later').dataset.status).toBe('upcoming')
    expect(card('later').className).toContain('border-neutral-200')
    expect(card('later').className).not.toMatch(/red-|amber-|emerald-/)
    expect(within(card('later')).getByTestId('task-due-line').className).toContain('text-neutral-500')
  })

  it('Upcoming excludes a completed task with a future due date', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task('later', '2099-01-01'),
      task('future-done', '2099-02-01', { completed: true, completedAt: '2026-10-08T01:00:00.000Z' }),
    ])
    renderPage()
    await screen.findByText('Task later')
    fireEvent.click(screen.getByRole('button', { name: en.filterUpcoming }))
    expect(ids()).toEqual(['later'])
    expect(stat('upcoming').textContent).toBe('1' + en.taskStatUpcoming)
  })

  it('Upcoming tab with nothing upcoming shows its own empty state', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task('over', '2000-01-01')])
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(screen.getByRole('button', { name: en.filterUpcoming }))
    expect(screen.getByText(en.noUpcomingTasksTitle)).toBeTruthy()
    expect(screen.getByText(en.noUpcomingTasksHint)).toBeTruthy()
  })

  it('stat cards: Due Today / Overdue / Upcoming / Completed counts; Upcoming card is neutral', async () => {
    renderPage()
    await screen.findByText('Task over')
    expect(stat('due-today').textContent).toBe('1' + en.taskStatDueToday)
    expect(stat('missing').textContent).toBe('1' + en.taskStatOverdue)
    expect(stat('upcoming').textContent).toBe('1' + en.taskStatUpcoming)
    expect(stat('completed').textContent).toBe('1' + en.taskStatCompleted)
    expect(stat('upcoming').className).toContain('bg-white')
    expect(stat('upcoming').className).toContain('border-neutral-200')
    expect(stat('upcoming').className).not.toMatch(/red-|amber-|emerald-/)
  })

  it('clicking the Upcoming stat card filters to Upcoming; clicking it again returns to All', async () => {
    renderPage()
    await screen.findByText('Task over')
    fireEvent.click(stat('upcoming'))
    expect(ids()).toEqual(['later'])
    expect(stat('upcoming').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(stat('upcoming'))
    expect(ids()).toEqual(['over', 'today', 'later'])
  })

  it('every active task falls into exactly one of Overdue / Due Today / Upcoming', async () => {
    renderPage()
    await screen.findByText('Task over')
    const seen: string[] = []
    for (const name of [en.filterMissing, en.filterDueToday, en.filterUpcoming]) {
      fireEvent.click(screen.getByRole('button', { name }))
      seen.push(...ids())
    }
    expect(seen.sort()).toEqual(['later', 'over', 'today'])
  })
})

describe('Tasks page — readable due date / time', () => {
  const plusDays = (n: number) => {
    const d = new Date(`${getTodayString()}T00:00:00`)
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const part = (id: string, testId: string) => within(card(id)).queryByTestId(testId)?.textContent ?? null

  it('shows calendar + clock icons, a month-name date and a 12-hour time', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task('later', '2099-10-15', { dueTime: '14:30' })])
    renderPage()
    await screen.findByText('Task later')
    const line = within(card('later')).getByTestId('task-due-line')
    expect(part('later', 'task-due-date')).toBe('Oct 15, 2099')
    expect(part('later', 'task-due-time')).toBe('2:30 PM')
    expect(line.querySelectorAll('svg').length).toBe(2) // calendar + clock
  })

  it('no time set → date only, no clock', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task('later', '2099-10-15', { dueTime: '' })])
    renderPage()
    await screen.findByText('Task later')
    expect(part('later', 'task-due-time')).toBeNull()
    expect(within(card('later')).getByTestId('task-due-line').querySelectorAll('svg').length).toBe(1)
  })

  it('relative hints for active tasks within a month: Today, Tomorrow, (in N days), (N days ago), (1 day ago)', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task('today', plusDays(0)),
      task('tomorrow', plusDays(1)),
      task('week', plusDays(7)),
      task('ago6', plusDays(-6)),
      task('ago1', plusDays(-1)),
      task('far', plusDays(60)),
    ])
    renderPage()
    await screen.findByText('Task today')

    expect(part('today', 'task-due-date')).toBe(en.dueDateToday)
    expect(part('today', 'task-due-relative')).toBeNull()
    expect(part('tomorrow', 'task-due-date')).toBe(en.dueDateTomorrow)
    expect(part('tomorrow', 'task-due-relative')).toBeNull()
    expect(part('week', 'task-due-relative')).toBe('(in 7 days)')
    expect(part('ago6', 'task-due-relative')).toBe('(6 days ago)')
    expect(part('ago1', 'task-due-relative')).toBe('(1 day ago)')
    expect(part('far', 'task-due-relative')).toBeNull() // beyond a month: date only
    expect(card('ago6').dataset.status).toBe('overdue')
  })
})


describe('TasksPage header — status filter row + full-width category dropdown (same as Mobile)', () => {
  it('keeps all five status filters in one horizontal row, with the dropdown below it', async () => {
    renderPage()
    await screen.findByText('Task over')
    const row = screen.getByTestId('task-status-filters')
    expect(row.className).toContain('flex')
    expect(row.className).toContain('overflow-x-auto')
    expect(row.className).not.toContain('flex-wrap')
    const labels = within(row).getAllByRole('button').map((b) => b.textContent)
    expect(labels).toEqual([
      en.filterAllTasks,
      en.filterDueToday,
      en.filterMissing,
      en.filterUpcoming,
      en.filterCompleted,
    ])
    // The dropdown follows the filter row, full width.
    const select = screen.getByTestId('task-category-filter')
    expect(row.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(select.className).toContain('w-full')
  })

  it('kind dropdown: All · Farm tasks · Health check · Heat check · Vaccination & Care; Farm tasks takes General, Cleaning and old kinds', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task('over', '2000-01-01', { category: 'health-monitoring' }),
      task('clean', '2099-01-01', { category: 'cleaning' }),
      task('feed', '2099-01-02', { category: 'feeding' }),
      task('gen', '2099-01-03', { category: 'general' }),
    ])
    renderPage()
    await screen.findByText('Task over')
    const select = screen.getByTestId('task-category-filter')
    expect(select.textContent).toBe(en.allKinds)
    expect(select.className).toContain('rounded-xl')
    expect(select.className).toContain('border-neutral-300')
    expect(screen.getByTestId('task-category-icon').getAttribute('class')).toContain('text-neutral-400')
    fireEvent.click(select)
    expect(menuOptionLabels()).toEqual([
      en.allKinds,
      en.kindFarmTasks,
      en.kindHealthCheck,
      en.kindHeatCheck,
      en.navCare,
    ])

    fireEvent.click(select)
    pickMenu(select, 'farm')
    expect(screen.getByText('Task clean')).toBeTruthy()
    expect(screen.getByText('Task feed')).toBeTruthy()
    expect(screen.getByText('Task gen')).toBeTruthy()
    expect(screen.queryByText('Task over')).toBeNull()
    expect(select.className).toContain('border-emerald-500')
    expect(screen.getByTestId('task-category-icon').getAttribute('class')).toContain('text-emerald-600')
  })
})

describe("Tasks page — the Owner's own recheck (Health Assessment task)", () => {
  function SowConditionProbe() {
    const location = useLocation()
    return <div data-testid="sow-condition-state">{JSON.stringify(location.state)}</div>
  }
  function renderWithRoutes() {
    const lang = {
      language: 'en' as const,
      setLanguage: vi.fn(async () => {}),
      t: (key: TranslationKey, values?: Record<string, string | number>) => {
        const template = en[key] ?? key
        return values ? formatTranslation(template, values) : template
      },
    }
    render(
      <MemoryRouter initialEntries={['/tasks']}>
        <LanguageContext.Provider value={lang}>
          <Routes>
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/sow-condition" element={<SowConditionProbe />} />
          </Routes>
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
  }
  const recheck = task('rc', '2099-01-01', {
    title: 'Health Assessment Recheck - AYUN',
    category: 'health-monitoring',
    sowId: 's1',
    action: 'health_assessment',
  })

  it('shows Do Assessment, which opens the sow\'s assessment carrying the task', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([recheck])
    renderWithRoutes()
    fireEvent.click(await screen.findByTestId('task-do-assessment-rc'))
    const state = JSON.parse((await screen.findByTestId('sow-condition-state')).textContent || '{}')
    expect(state).toEqual({ sowId: 's1', assessTaskId: 'rc', fromTasks: true })
  })

  it('ticking it while the sow can be assessed goes to her assessment instead of an error', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([recheck])
    vi.mocked(tasksApi.taskApi.complete).mockRejectedValue(
      new ApiError('Complete this task by doing the Health Assessment for its sow.', 409, 'HEALTH_ASSESSMENT_TASK'),
    )
    renderWithRoutes()
    await screen.findByText('Health Assessment Recheck - AYUN')
    fireEvent.click(within(card('rc')).getAllByRole('button')[0])
    expect(await screen.findByTestId('sow-condition-state')).toBeTruthy()
  })

  it('an ordinary task has no Do Assessment', async () => {
    renderPage()
    await screen.findByText('Task later')
    expect(screen.queryByTestId('task-do-assessment-later')).toBeNull()
  })
})

describe('Tasks page — Mark Done on a Farm Task', () => {
  it('a Farm Task (no sow) has a Mark Done button that completes it', async () => {
    const farm = task('farm1', getTodayString(), { title: 'Fix the fence', category: 'general' })
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([farm])
    vi.mocked(tasksApi.taskApi.complete).mockReset().mockResolvedValue({ ...farm, completed: true })
    renderPage()
    fireEvent.click(await screen.findByTestId('task-mark-done-farm1'))
    await waitFor(() => expect(tasksApi.taskApi.complete).toHaveBeenCalledWith('farm1'))
  })
})
