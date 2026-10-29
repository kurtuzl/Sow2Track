// "Give to caretaker" for a heat check: the 1st, the 2nd, or both — one task
// each, named "1st heat check - Bella" / "2nd heat check - Bella", due on its
// window's first day. A heat check that already has a task can't be given again.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { AssignHeatCheckModal } from './AssignHeatCheckModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'
import * as tasksApi from '../../lib/api/tasks'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Breeding, Caretaker } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return { ...a, taskApi: { ...a.taskApi, create: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (o) => {
  const a = await o<typeof import('../../lib/api/caretakers')>()
  return { ...a, caretakerApi: { ...a.caretakerApi, list: vi.fn() } }
})

const en = translations.en as Record<string, string>
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const daysFrom = (n: number) => {
  const d = parseISODate(getTodayString())
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
const bredDaysAgo = (n: number): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'Bella',
    breed: 'Landrace',
    breedingDate: daysFrom(-n),
    gestationDays: 114,
    expectedFarrowingDate: daysFrom(114 - n),
    boarId: '',
    notes: '',
    pregnancyStatus: 'pending',
    breedingAttempts: [{ date: daysFrom(-n), boarId: '', result: 'pending' }],
    completed: false,
  }) as Breeding

function renderModal(breeding: Breeding, openTasks = [] as Parameters<typeof AssignHeatCheckModal>[0]['openTasks']) {
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <AssignHeatCheckModal breeding={breeding} sow={undefined} checks={[]} openTasks={openTasks} onClose={vi.fn()} />
    </LanguageContext.Provider>,
  )
}

beforeEach(() => {
  vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker])
  vi.mocked(tasksApi.taskApi.create).mockResolvedValue({} as never)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Give to caretaker — 1st, 2nd or both', () => {
  it('both ticked by default: two tasks, named by their heat check, due on each window’s first day', async () => {
    renderModal(bredDaysAgo(2))
    await screen.findByText('Kurtaker')
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([true, true])
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    await waitFor(() => expect(tasksApi.taskApi.create).toHaveBeenCalledTimes(2))
    const calls = vi.mocked(tasksApi.taskApi.create).mock.calls.map(([body]) => body)
    expect(calls.map((c) => c.title)).toEqual(['1st heat check - Bella', '2nd heat check - Bella'])
    expect(calls.map((c) => c.dueDate)).toEqual([daysFrom(16), daysFrom(36)])
    expect(calls.every((c) => c.assignedTo === 'c1' && c.action === 'heat_check')).toBe(true)
  })

  it('only the 2nd: untick the 1st', async () => {
    renderModal(bredDaysAgo(2))
    await screen.findByText('Kurtaker')
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    await waitFor(() => expect(tasksApi.taskApi.create).toHaveBeenCalledTimes(1))
    expect(vi.mocked(tasksApi.taskApi.create).mock.calls[0][0].title).toBe('2nd heat check - Bella')
  })

  it('a heat check that already has a task can’t be picked; none picked: asks to pick one', async () => {
    const b = bredDaysAgo(2)
    renderModal(b, [{ taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Kurtaker', dueDate: daysFrom(16), round: 1 }])
    await screen.findAllByText('Kurtaker')
    const [first, second] = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(first.disabled).toBe(true)
    expect(screen.getByTestId('assign-heat-round-1').textContent).toContain('Already given · Kurtaker')
    fireEvent.click(second)
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    expect(await screen.findByText('Pick at least one heat check.')).toBeTruthy()
    expect(tasksApi.taskApi.create).not.toHaveBeenCalled()
  })

  it('past her 1st window: only the 2nd can be given', async () => {
    renderModal(bredDaysAgo(30))
    await screen.findByText('Kurtaker')
    const [first, second] = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(first.disabled).toBe(true)
    expect(second.checked).toBe(true)
  })
})
