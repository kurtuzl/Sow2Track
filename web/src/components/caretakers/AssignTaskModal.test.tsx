// Give My Task — my open tasks, plus the planned care and heat checks of any
// sow (no sow assignment: any caretaker can be given any sow's work); giving
// a task changes hands, a plan or heat check becomes their task.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { AssignTaskModal } from './AssignTaskModal'
import * as tasksApi from '../../lib/api/tasks'
import type { Caretaker, Sow, Task } from '../../lib/types'
import type { HeatWork, PlanWork } from '../../lib/ownerWork'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../hooks/useSowStages', () => ({ useSowStages: () => () => null }))
vi.mock('../../lib/api/tasks', async (o) => {
  const actual = await o<typeof import('../../lib/api/tasks')>()
  return {
    ...actual,
    taskApi: { ...actual.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn(), update: vi.fn(), create: vi.fn() },
  }
})
vi.mock('../../lib/api/breedings', () => ({ breedingApi: { list: vi.fn(async () => []) } }))
vi.mock('../../lib/api/vaccinationRecords', () => ({ vaccinationRecordApi: { list: vi.fn(async () => []) } }))
vi.mock('../../lib/api/pregnancyChecks', () => ({ pregnancyCheckApi: { list: vi.fn(async () => []) } }))

const HER = { id: 's1', tagId: 'HER-1', assignedTo: 'c1' } as Sow
const OTHER = { id: 's2', tagId: 'OTHER-2', assignedTo: 'c2' } as Sow
const plan = (id: string, sow: Sow) =>
  ({
    kind: 'plan',
    id: `plan-${id}`,
    record: { id, name: `Deworm ${sow.tagId}`, sowId: sow.id, scheduledDate: '2027-01-22' },
    sow,
    date: '2027-01-22',
    state: 'upcoming',
    writable: true,
    notBefore: null,
    doneKey: '',
  }) as unknown as PlanWork
const heat = (sow: Sow) =>
  ({
    kind: 'heat',
    id: `heat-${sow.id}`,
    heat: { sowId: sow.id, sowNumber: sow.tagId, from: '2027-11-01' },
    date: '2027-11-01',
    state: 'upcoming',
  }) as unknown as HeatWork
// Her pen move goes with whoever farrows her — never listed here.
const penMove = () =>
  ({
    ...plan('p3', HER),
    record: { id: 'p3', name: 'Transfer to Farrowing Pen', type: 'sow', timingKey: '7d-bf', sowId: 's1', scheduledDate: '2027-01-22' },
  }) as unknown as PlanWork
vi.mock('../../lib/ownerWork', () => ({
  ownerPlanWork: () => [plan('p1', HER), plan('p2', OTHER), penMove()],
  ownerHeatWork: () => [heat(HER), heat(OTHER)],
}))

const en = translations.en
const caretaker = { id: 'c1', name: 'Kurtaker', email: 'k@x.com', status: 'active' } as Caretaker
const mine = { id: 't1', title: 'Clean pen', dueDate: '2026-10-22', dueTime: '', completed: false, assignedTo: null, category: 'cleaning' } as unknown as Task

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.list).mockResolvedValue([mine])
  vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([])
})
afterEach(cleanup)

function renderModal() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  const onAssigned = vi.fn()
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <AssignTaskModal caretaker={caretaker} sows={[HER, OTHER]} onClose={vi.fn()} onAssigned={onAssigned} />
    </LanguageContext.Provider>,
  )
  return onAssigned
}

describe('AssignTaskModal', () => {
  it('lists my tasks, and planned care / heat checks of every sow', async () => {
    renderModal()
    expect(await screen.findByTestId('give-group-task')).toBeTruthy()
    expect(screen.getByText('Clean pen')).toBeTruthy()
    expect(screen.getByText('Deworm HER-1')).toBeTruthy()
    expect(screen.getByText('Deworm OTHER-2')).toBeTruthy()
    expect(screen.getByTestId('give-item-heat-s1')).toBeTruthy()
    expect(screen.getByTestId('give-item-heat-s2')).toBeTruthy()
  })

  it('her pen cleaning / pen move is not listed — a note says to change who farrows her', async () => {
    renderModal()
    expect(await screen.findByTestId('give-group-plan')).toBeTruthy()
    expect(screen.queryByText('Transfer to Farrowing Pen')).toBeNull()
    expect(screen.queryByTestId('give-item-plan-p3')).toBeNull()
    expect(screen.getByTestId('give-pen-prep-note').textContent).toContain(en.givePenPrepNote)
  })

  it('giving: my task changes hands; a plan and a heat check become their tasks', async () => {
    vi.mocked(tasksApi.taskApi.update).mockResolvedValue({ ...mine, assignedTo: 'c1' } as Task)
    vi.mocked(tasksApi.taskApi.create).mockImplementation(async (input) => ({ id: 'new', ...input }) as unknown as Task)
    const onAssigned = renderModal()
    fireEvent.click(await screen.findByTestId('give-item-task-t1'))
    fireEvent.click(screen.getByTestId('give-item-plan-p1'))
    fireEvent.click(screen.getByTestId('give-item-heat-s1'))
    fireEvent.click(screen.getByText(formatTranslation(en.assignSelectedButton, { name: 'Kurtaker', n: 3 })))
    await waitFor(() => expect(onAssigned).toHaveBeenCalled())
    expect(tasksApi.taskApi.update).toHaveBeenCalledWith('t1', { assignedTo: 'c1' })
    expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'vaccination_record', vaccinationRecordId: 'p1', assignedTo: 'c1', sowId: 's1' }),
    )
    expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'heat_check', assignedTo: 'c1', sowId: 's1' }),
    )
  })
})
