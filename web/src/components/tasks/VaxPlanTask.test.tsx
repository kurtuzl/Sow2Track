// Vaccination / Medication / Practice tasks — Owner Web.
//   • Create Task (Tasks page and Caretaker card): the Vaccination, Medication
//     & Practice category lists only sows with planned care; a plan is
//     required, names the task, fixes the due date, and goes to the sow's
//     caretaker.
//   • Edit Task keeps the plan's sow, category and due date.
//   • The plan card says who it's assigned to, offers "Assign to caretaker",
//     and the task card shows the plan chip.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { CreateCaretakerTaskModal } from '../caretakers/CreateCaretakerTaskModal'
import { CreateTaskModal } from './CreateTaskModal'
import { EditTaskModal } from './EditTaskModal'
import { VaxRecordCard } from '../sowCondition/vaccination/VaxRecordCard'
import { formatDate } from '../../lib/dates'
import * as tasksApi from '../../lib/api/tasks'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import * as breedingsApi from '../../lib/api/breedings'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import type { Breeding, Caretaker, Sow, Task, VaccinationRecord } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, create: vi.fn(), update: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...actual, vaccinationRecordApi: { ...actual.vaccinationRecordApi, linkable: vi.fn() } }
})

const en = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(translations.en[key], values) : translations.en[key]

function withLang(ui: React.ReactNode) {
  const langValue = { language: 'en' as const, setLanguage: vi.fn(async () => {}), t: en }
  return render(<LanguageContext.Provider value={langValue}>{ui}</LanguageContext.Provider>)
}

const MARIA: Caretaker = {
  id: 'c1',
  farmId: 'farm-1',
  ownerId: 'owner-1',
  email: 'maria@farm.com',
  name: 'Maria Santos',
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
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo,
  createdAt: '2026-01-01T00:00:00.000Z',
})
const AYUN = sow('s1', 'AYUN', 'c1')
const BELLA = sow('s2', 'BELLA', 'c1')

const PLAN: VaccinationRecord = {
  id: 'v1',
  farmId: 'farm-1',
  ownerId: 'owner-1',
  sowId: 's1',
  breedingId: 'b1',
  type: 'sow',
  name: 'Mycoplasma Vaccine',
  category: 'vaccine',
  notes: '',
  timingKey: '3w-bf',
  scheduledDate: '2026-12-04',
  completed: false,
  completedDate: null,
  completedBy: null,
  completionNotes: null,
  isAdHoc: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  task: null,
}

const planTask = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  title: 'Give Mycoplasma Vaccine — AYUN',
  description: '',
  category: 'vaccination',
  sowId: 's1',
  dueDate: '2026-12-04',
  dueTime: '09:00',
  completed: false,
  completedAt: null,
  createdAt: '2026-10-08T05:00:00.000Z',
  assignedTo: 'c1',
  action: 'vaccination_record',
  vaccinationRecordId: 'v1',
  vaccinationRecord: {
    id: 'v1',
    name: 'Mycoplasma Vaccine',
    category: 'vaccine',
    type: 'sow',
    timingKey: '3w-bf',
    scheduledDate: '2026-12-04',
    completed: false,
    completedDate: null,
  },
  ...over,
})

const create = () => vi.mocked(tasksApi.taskApi.create)
const linkable = () => vi.mocked(vaxApi.vaccinationRecordApi.linkable)
const breedings = () => vi.mocked(breedingsApi.breedingApi.list)

// AYUN farrowed 20 days ago: nursing her litter (Lactating).
const LACTATING_AYUN = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'AYUN',
  breed: 'Landrace',
  breedingDate: addDaysToDate(getTodayString(), -134),
  gestationDays: 114,
  expectedFarrowingDate: addDaysToDate(getTodayString(), -20),
  farrowingDate: addDaysToDate(getTodayString(), -20),
  completed: true,
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  boarId: '',
  notes: '',
} as unknown as Breeding

beforeEach(() => {
  create().mockReset().mockResolvedValue(planTask())
  vi.mocked(tasksApi.taskApi.update).mockReset().mockResolvedValue(planTask())
  linkable().mockReset().mockResolvedValue([PLAN])
  breedings().mockReset().mockResolvedValue([])
})
afterEach(() => cleanup())

describe('Create Task (Tasks page) — the Owner\'s own tasks', () => {
  it('makes plain tasks only — no category; a guide links to where the other kinds are made', () => {
    withLang(<CreateTaskModal sows={[AYUN]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    expect(screen.queryByLabelText('Category')).toBeNull()
    expect(screen.queryByTestId('vax-plan-fields')).toBeNull()
    expect(screen.getByTestId('task-kinds-guide')).toBeTruthy()
    expect(screen.getByLabelText(/Who will do it/)).toBeTruthy()
  })

  it('related sows show their stage — a nursing sow says Lactating', async () => {
    breedings().mockResolvedValue([LACTATING_AYUN])
    withLang(<CreateTaskModal sows={[AYUN]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    fireEvent.click(screen.getByText(en('selectSowsPlaceholder')))
    const option = screen.getByTestId('sow-option-s1')
    await waitFor(() => expect(within(option).getByTestId('sow-stage-chip').getAttribute('data-stage')).toBe('lactating'))
  })
})

describe('Caretaker → New Task opened from a plan ("Assign to caretaker")', () => {
  it('the category, sow and plan are fixed; it goes to her caretaker', async () => {
    withLang(
      <CreateCaretakerTaskModal caretaker={MARIA} sows={[AYUN, BELLA]} preset={{ plan: PLAN }} onClose={vi.fn()} onCreated={vi.fn()} />,
    )
    // No category to pick — it's this plan's task.
    expect(screen.queryByLabelText('Category')).toBeNull()
    expect(screen.getByTestId('vax-task-sow-locked').textContent).toContain('AYUN')
    const option = screen.getByTestId('vax-plan-option-v1') as HTMLButtonElement
    expect(option.getAttribute('aria-checked')).toBe('true')
    expect(option.disabled).toBe(true)
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(formatDate('2026-12-04'))
    expect((screen.getByPlaceholderText(en('taskTitlePlaceholder')) as HTMLInputElement).value).toBe(
      'Give Mycoplasma Vaccine — AYUN',
    )

    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    await waitFor(() =>
      expect(create()).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'vaccination',
          sowId: 's1',
          assignedTo: 'c1',
          vaccinationRecordId: 'v1',
          dueDate: '2026-12-04',
        }),
      ),
    )
  })
})

describe('Give a plan to a caretaker (Vaccination & Care) — who is picked in the form', () => {
  const JUAN: Caretaker = { ...MARIA, id: 'c2', name: 'Juan Cruz', email: 'juan@farm.com' }

  it('one caretaker: already picked in the Who list — no locked box', async () => {
    withLang(<CreateCaretakerTaskModal chooseFrom={[MARIA]} sows={[AYUN, BELLA]} preset={{ plan: PLAN }} onClose={vi.fn()} onCreated={vi.fn()} />)
    expect(screen.getByText(en('heatWhoChoose'))).toBeTruthy()
    expect(screen.queryByTestId('vax-task-assignee')).toBeNull()
    expect(screen.queryByTestId('who-me')).toBeNull() // the plan is already yours
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    await waitFor(() => expect(create()).toHaveBeenCalledWith(expect.objectContaining({ assignedTo: 'c1', vaccinationRecordId: 'v1' })))
  })

  it('several caretakers: nobody picked — Create says to choose, in red', async () => {
    withLang(<CreateCaretakerTaskModal chooseFrom={[MARIA, JUAN]} sows={[AYUN, BELLA]} preset={{ plan: PLAN }} onClose={vi.fn()} onCreated={vi.fn()} />)
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('who-c2').getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    expect(screen.getByText(en('chooseWhoDoesIt'))).toBeTruthy()
    expect(create()).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('who-c2'))
    expect(screen.queryByText(en('chooseWhoDoesIt'))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    await waitFor(() => expect(create()).toHaveBeenCalledWith(expect.objectContaining({ assignedTo: 'c2', vaccinationRecordId: 'v1' })))
  })
})

describe('Edit Task — a plan task', () => {
  it("shows the plan; sow, category and due date can't change", () => {
    withLang(<EditTaskModal task={planTask()} sows={[AYUN]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />)
    expect(within(screen.getByTestId('vax-plan-task-locked')).getByText(/Mycoplasma Vaccine/)).toBeTruthy()
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(formatDate('2026-12-04'))
    expect(screen.queryByLabelText('Category')).toBeNull()
    expect((screen.getByLabelText(/Which sow/) as HTMLSelectElement).disabled).toBe(true)
  })
})

describe('Plan card on the Health page', () => {
  const card = (record: VaccinationRecord, extra: Partial<React.ComponentProps<typeof VaxRecordCard>> = {}) =>
    withLang(
      <VaxRecordCard
        record={record}
        busy={false}
        onComplete={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        {...extra}
      />,
    )

  it('says who the plan is assigned to', () => {
    card({
      ...PLAN,
      task: { id: 't1', assignedTo: 'c1', assigneeName: 'Maria Santos', completed: false, dueDate: '2026-12-04', title: 'x' },
    })
    expect(screen.getByTestId('vax-record-assigned').textContent).toBe(
      en('vaxRecordAssignedTo', { name: 'Maria Santos', date: formatDate('2026-12-04') }),
    )
  })

  it('"Assign to caretaker" is offered only for a dated, open plan with no task', () => {
    const onAssign = vi.fn()
    card(PLAN, { onAssign })
    fireEvent.click(screen.getByText('Mycoplasma Vaccine'))
    fireEvent.click(screen.getByTestId('vax-assign-to-caretaker'))
    expect(onAssign).toHaveBeenCalled()
    cleanup()

    card({ ...PLAN, task: { id: 't1', assignedTo: 'c1', assigneeName: 'M', completed: false, dueDate: null, title: 'x' } }, { onAssign })
    fireEvent.click(screen.getByText('Mycoplasma Vaccine'))
    expect(screen.queryByTestId('vax-assign-to-caretaker')).toBeNull()
    cleanup()

    card({ ...PLAN, scheduledDate: null }, { onAssign, awaitingFarrowing: true })
    fireEvent.click(screen.getByText('Mycoplasma Vaccine'))
    expect(screen.queryByTestId('vax-assign-to-caretaker')).toBeNull()
  })
})
