// Editing a Heat Check / Health Assessment task: a simple form — who, when,
// a note and the name; the sow and kind of task stay.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { EditTaskModal } from './EditTaskModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as tasksApi from '../../lib/api/tasks'
import * as breedingsApi from '../../lib/api/breedings'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return { ...a, taskApi: { ...a.taskApi, update: vi.fn(), create: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn(async () => []) } }
})
vi.mock('../../lib/api/pregnancyChecks', async (o) => {
  const a = await o<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...a, pregnancyCheckApi: { ...a.pregnancyCheckApi, list: vi.fn(async () => []), overview: vi.fn(async () => ({ checks: [], openTasks: [] })) } }
})
afterEach(cleanup)

const en = translations.en
const lang = {
  language: 'en' as const,
  setLanguage: vi.fn(async () => {}),
  t: (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  },
}
const MARIA = { id: 'c1', name: 'Maria Santos', status: 'active' } as Caretaker
const BELLA = { id: 's1', tagId: 'BELLA', assignedTo: 'c1', archived: false } as Sow
const task = (over: Partial<Task>): Task =>
  ({
    id: 't1', title: 'Heat check - BELLA', description: '', category: 'heat-check', sowId: 's1',
    dueDate: '2026-10-17', dueTime: '07:00', completed: false, assignedTo: null, action: 'heat_check', ...over,
  }) as Task

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.update).mockReset().mockResolvedValue(task({}))
  void breedingsApi
  void checksApi
})

describe('Edit — Heat Check / Health Assessment task', () => {
  it('a Heat Check task: sow locked, only caretakers (you check her by default); no category or sow fields', async () => {
    const onUpdated = vi.fn()
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({})} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={onUpdated} />
      </LanguageContext.Provider>,
    )
    expect(screen.getByText(en.editHeatTaskTitle)).toBeTruthy()
    expect(screen.getByText(en.taskSowLockedNote)).toBeTruthy()
    expect(screen.queryByLabelText(en.categoryLabel)).toBeNull()
    // No "Me": the Owner checks her by default — it says so.
    expect(screen.queryByTestId('who-me')).toBeNull()
    expect(screen.getByTestId('sow-task-you-default').textContent).toBe(en.heatYouCheckDefault)
    // An old automatic name becomes the heat check's own name ("1st heat check - BELLA").
    expect(screen.getByTestId('auto-task-name').textContent).toContain('1st heat check - BELLA')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByRole('button', { name: en.saveChanges }))
    await waitFor(() =>
      expect(tasksApi.taskApi.update).toHaveBeenCalledWith('t1', {
        title: '1st heat check - BELLA', description: '', dueDate: '2026-10-17', dueTime: '07:00', assignedTo: 'c1',
      }),
    )
  })

  it('a Health Assessment task given to Maria: Maria selected; "Me" can take it back', () => {
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal
          task={task({ action: 'health_assessment', category: 'health-monitoring', assignedTo: 'c1', title: 'Health Assessment - BELLA' })}
          sows={[BELLA]}
          caretakers={[MARIA]}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
        />
      </LanguageContext.Provider>,
    )
    expect(screen.getByText(en.editHealthTaskTitle)).toBeTruthy()
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('true')
  })
})

const daysFrom = (n: number) => {
  const d = parseISODate(getTodayString())
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
const bredTwoDaysAgo = {
  id: 'b1', sowId: 's1', sowNumber: 'BELLA', breedingDate: daysFrom(-2), pregnancyStatus: 'pending', completed: false,
  breedingAttempts: [{ date: daysFrom(-2), boarId: '', result: 'pending' }],
} as unknown as Breeding

describe('Edit — which heat check (1st / 2nd)', () => {
  it('pick the 2nd: the date moves to its first day and the name follows', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValueOnce([bredTwoDaysAgo])
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({ dueDate: daysFrom(16) })} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    const second = (await screen.findByTestId('sow-task-round-2')).querySelector('input') as HTMLInputElement
    const first = screen.getByTestId('sow-task-round-1').querySelector('input') as HTMLInputElement
    expect(first.checked).toBe(true)
    fireEvent.click(second)
    expect(screen.getByTestId('auto-task-name').textContent).toContain('2nd heat check - BELLA')
    fireEvent.click(screen.getByRole('button', { name: en.saveChanges }))
    await waitFor(() =>
      expect(tasksApi.taskApi.update).toHaveBeenCalledWith('t1', expect.objectContaining({ title: '2nd heat check - BELLA', dueDate: daysFrom(36) })),
    )
  })

  it('a heat check another task already covers can’t be picked', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValueOnce([bredTwoDaysAgo])
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValueOnce({
      checks: [],
      openTasks: [{ taskId: 't2', sowId: 's1', assignedTo: 'c1', assigneeName: 'Maria Santos', dueDate: daysFrom(36), round: 2 }],
    })
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({ dueDate: daysFrom(16) })} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    const box = await screen.findByTestId('sow-task-round-2')
    expect((box.querySelector('input') as HTMLInputElement).disabled).toBe(true)
    expect(box.textContent).toContain('Already given · Maria Santos')
  })
})

describe('Edit — also give the other heat check', () => {
  it('ticked: Save also makes the 2nd heat check task, for the same person', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValueOnce([bredTwoDaysAgo])
    vi.mocked(tasksApi.taskApi.create).mockReset().mockResolvedValue(task({}))
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({ dueDate: daysFrom(16) })} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    expect(await screen.findByText(en.editHeatWhich)).toBeTruthy()
    // Only once a caretaker is picked (you have it by default anyway).
    expect(screen.queryByTestId('sow-task-also')).toBeNull()
    fireEvent.click(screen.getByTestId('who-c1'))
    const also = screen.getByTestId('sow-task-also')
    expect(also.textContent).toContain('Also give Maria Santos the 2nd heat check')
    fireEvent.click(also.querySelector('input') as HTMLInputElement)
    fireEvent.click(screen.getByRole('button', { name: en.saveChanges }))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: '2nd heat check - BELLA', dueDate: daysFrom(36), assignedTo: 'c1', action: 'heat_check' }),
      ),
    )
  })

  it('not shown when the other heat check already has a task', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValueOnce([bredTwoDaysAgo])
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValueOnce({
      checks: [],
      openTasks: [{ taskId: 't2', sowId: 's1', assignedTo: 'c1', assigneeName: 'Maria Santos', dueDate: daysFrom(36), round: 2 }],
    })
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({ dueDate: daysFrom(16) })} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    await screen.findByTestId('sow-task-round-2')
    expect(screen.queryByTestId('sow-task-also')).toBeNull()
  })
})

describe('Edit — take a heat check back', () => {
  it('a caretaker has it: "Take it back" makes it yours again (the default)', async () => {
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({ assignedTo: 'c1' })} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('sow-task-take-back'))
    expect(screen.getByTestId('sow-task-you-default')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.saveChanges }))
    await waitFor(() => expect(tasksApi.taskApi.update).toHaveBeenCalledWith('t1', expect.objectContaining({ assignedTo: null })))
  })
})
