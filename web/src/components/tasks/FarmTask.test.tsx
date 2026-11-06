// Every everyday job is one kind — Farm Task (no General / Cleaning to
// pick; saved data keeps its old value). The caretaker form lists that
// caretaker's sows first, then the others — a farm task may be on any sow.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { CreateTaskModal } from './CreateTaskModal'
import { EditTaskModal } from './EditTaskModal'
import { CreateCaretakerTaskModal } from '../caretakers/CreateCaretakerTaskModal'
import * as tasksApi from '../../lib/api/tasks'
import type { Caretaker, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, create: vi.fn(), update: vi.fn() } }
})

const en = translations.en
function withLang(ui: React.ReactNode) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  return render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>,
  )
}

const KURTAKER: Caretaker = {
  id: 'c1',
  farmId: 'farm-1',
  ownerId: 'owner-1',
  email: 'k@farm.com',
  name: 'Kurtaker',
  status: 'active',
  leaveRequest: null,
  invitedAt: null,
  joinedAt: null,
  createdAt: null,
}
const sow = (id: string, tagId: string, assignedTo: string | null): Sow => ({
  id,
  tagId,
  breed: 'Landrace',
  weight: '150kg',
  status: 'Open',
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo,
  createdAt: '2026-01-01T00:00:00.000Z',
})
const AYUN = sow('s1', 'AYUN', 'c1')
const BELLA = sow('s2', 'BELLA', 'c2')

const task = (over: Partial<Task> = {}): Task =>
  ({
    id: 't1',
    title: 'Clean pen 3',
    description: '',
    category: 'general',
    sowId: null,
    dueDate: '2099-01-01',
    dueTime: '09:00',
    completed: false,
    completedAt: null,
    createdAt: '2026-10-08T05:00:00.000Z',
    assignedTo: null,
    ...over,
  }) as Task

const create = () => vi.mocked(tasksApi.taskApi.create)
const update = () => vi.mocked(tasksApi.taskApi.update)
beforeEach(() => {
  create().mockReset().mockResolvedValue(task())
  update().mockReset().mockResolvedValue(task())
})
afterEach(cleanup)

describe('Farm Task: one kind for every everyday job', () => {
  it('Create Task: no kind to pick; saved as a farm task (general)', async () => {
    withLang(<CreateTaskModal sows={[AYUN]} caretakers={[KURTAKER]} onClose={vi.fn()} onCreated={vi.fn()} />)
    expect(screen.queryByTestId('task-kind-picker')).toBeNull()
    fireEvent.change(screen.getByPlaceholderText(en.farmTaskTitlePlaceholder), { target: { value: 'Wash pen 2' } })
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create().mock.calls[0][0]).toEqual(expect.objectContaining({ title: 'Wash pen 2', category: 'general' }))
  })

  it('Edit Task: an old Cleaning task keeps its saved kind', async () => {
    withLang(<EditTaskModal task={task({ category: 'cleaning' })} sows={[AYUN]} onClose={vi.fn()} onUpdated={vi.fn()} />)
    expect(screen.queryByTestId('task-kind-picker')).toBeNull()
    fireEvent.submit(screen.getByPlaceholderText(en.farmTaskTitlePlaceholder).closest('form')!)
    await waitFor(() => expect(update()).toHaveBeenCalledTimes(1))
    expect(update().mock.calls[0][1]).toEqual(expect.objectContaining({ category: 'cleaning' }))
  })
})

describe("Caretaker's Create Task: which sows", () => {
  const open = () => {
    withLang(<CreateCaretakerTaskModal caretaker={KURTAKER} sows={[AYUN, BELLA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText(en.farmTaskTitlePlaceholder), { target: { value: 'Clean pen' } })
    fireEvent.click(screen.getByText(en.selectSowsPlaceholder))
  }

  it('any sow of the farm, in one list — no "their sows" split or warning', () => {
    open()
    expect(screen.getByTestId('sow-option-s1')).toBeTruthy()
    expect(screen.getByTestId('sow-option-s2')).toBeTruthy()
    fireEvent.click(screen.getByTestId('sow-option-s2'))
    expect(screen.queryByTestId('task-not-their-sow')).toBeNull()
  })

  it('several sows: one task per sow for this caretaker, same name', async () => {
    open()
    fireEvent.click(screen.getByText(en.selectAll))
    expect(screen.getByTestId('task-each-sow-note').textContent).toBe('Kurtaker gets 1 task for each sow (2 tasks).')
    fireEvent.click(screen.getByRole('button', { name: 'Create 2 tasks' }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(2))
    expect(create().mock.calls.map((c) => c[0].sowId)).toEqual(['s1', 's2'])
    for (const [body] of create().mock.calls) {
      expect(body).toEqual(expect.objectContaining({ title: 'Clean pen', assignedTo: 'c1', category: 'general' }))
    }
  })

  it('one sow → one task on her; none → one task without a sow', async () => {
    open()
    fireEvent.click(screen.getByTestId('sow-option-s2'))
    expect(screen.queryByTestId('task-each-sow-note')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create().mock.calls[0][0].sowId).toBe('s2')
    cleanup()
    create().mockClear()
    withLang(<CreateCaretakerTaskModal caretaker={KURTAKER} sows={[AYUN, BELLA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText(en.farmTaskTitlePlaceholder), { target: { value: 'Clean pen' } })
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create().mock.calls[0][0].sowId).toBeNull()
  })
})
