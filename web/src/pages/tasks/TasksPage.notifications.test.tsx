// TasksPage — arriving from a task notification (`openTaskId` nav state).
// The Owner Tasks page lists only the Owner's own tasks, so a caretaker's
// task is forwarded to that caretaker's detail view (focused on the task);
// only a task that exists nowhere is reported as unavailable.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { TasksPage } from './TasksPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as tasksApi from '../../lib/api/tasks'
import * as sowsApi from '../../lib/api/sows'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn() } }
})

function task(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Health Assessment - AYUN',
    description: '',
    category: 'health-monitoring',
    sowId: null,
    dueDate: '2099-01-01',
    dueTime: '',
    completed: false,
    completedAt: null,
    createdAt: '2026-10-08T00:00:00.000Z',
    assignedTo: null,
    ...overrides,
  }
}

function CaretakerProbe() {
  const location = useLocation()
  return <div data-testid="caretaker-page">{location.pathname + location.search}</div>
}

function renderTasks(openTaskId: string | null) {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: '/tasks', state: { openTaskId } }]}>
      <LanguageContext.Provider value={lang}>
        <Routes>
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/caretaker" element={<CaretakerProbe />} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.list).mockReset().mockResolvedValue([task({ id: 'own-1', title: 'My own task' })])
  vi.mocked(tasksApi.taskApi.listCaretakerManagement)
    .mockReset()
    .mockResolvedValue([task({ id: 'ct-9', assignedTo: 'c1', completed: true })])
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(caretakersApi.caretakerApi.list).mockReset().mockResolvedValue([])
  vi.mocked(toast.error).mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => cleanup())

describe('TasksPage — task notification deep link', () => {
  it("highlights the Owner's own task in place", async () => {
    renderTasks('own-1')
    await waitFor(() => expect(document.getElementById('task-own-1')?.className).toContain('ring-emerald-400'))
    expect(toast.error).not.toHaveBeenCalled()
    expect(tasksApi.taskApi.listCaretakerManagement).not.toHaveBeenCalled()
  })

  it("forwards a caretaker's task to that caretaker's detail view, focused on the task", async () => {
    renderTasks('ct-9')
    expect(await screen.findByTestId('caretaker-page')).toBeTruthy()
    expect(screen.getByTestId('caretaker-page').textContent).toBe('/caretaker?caretakerId=c1&taskId=ct-9')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('a task that no longer exists shows the existing message', async () => {
    renderTasks('gone')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(translations.en.taskNoLongerAvailable))
    expect(screen.queryByTestId('caretaker-page')).toBeNull()
  })

  it('a deleted-task notification (null id) shows the message without a lookup', async () => {
    renderTasks(null)
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(translations.en.taskNoLongerAvailable))
    expect(tasksApi.taskApi.listCaretakerManagement).not.toHaveBeenCalled()
  })
})
