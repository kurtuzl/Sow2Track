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

const pickCategory = () =>
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'vaccination' } })

describe('Create Task (Caretaker card) — Vaccination, Medication & Practice', () => {
  function open(sows = [AYUN, BELLA]) {
    withLang(<CreateCaretakerTaskModal caretaker={MARIA} sows={sows} onClose={vi.fn()} onCreated={vi.fn()} />)
  }

  it("lists only this caretaker's sows that have planned care, then that sow's plans", async () => {
    // BELLA is Maria's too, but has nothing planned; CORA has a plan but another caretaker.
    linkable().mockResolvedValue([PLAN, { ...PLAN, id: 'v9', sowId: 's3' }])
    open([AYUN, BELLA, sow('s3', 'CORA', 'c9')])
    pickCategory()
    const select = (await screen.findByLabelText(/^Sow/)) as HTMLSelectElement
    expect(linkable()).toHaveBeenCalledWith()
    expect([...select.options].map((o) => o.value)).toEqual(['', 's1'])
    // The single "Related Sow" field is replaced by this one.
    expect(screen.queryByLabelText(/Which sow/)).toBeNull()
    // No plan until a sow is picked; the due date waits for the plan.
    expect(screen.queryByTestId('vax-plan-option-v1')).toBeNull()
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(en('vaxTaskPickPlanFirst'))

    fireEvent.change(select, { target: { value: 's1' } })
    const option = screen.getByTestId('vax-plan-option-v1')
    expect(option.textContent).toContain('Mycoplasma Vaccine')
    expect(option.textContent).toContain(formatDate('2026-12-04'))
    expect(screen.getByTestId('vax-task-assignee').textContent).toContain('Maria Santos')
    // A locked 'Assigned to' field under Sow, with why; the header names the caretaker, not their email.
    expect(screen.getByTestId('vax-task-assignee').textContent).toContain(en('vaxTaskAssignedToLabel'))
    expect(screen.getByTestId('vax-task-assignee').textContent).toContain(en('vaxTaskAssignedToHint', { sow: 'AYUN' }))
    expect(screen.getByText(en('createTaskForCaretakerTitle', { name: 'Maria Santos' }))).toBeTruthy()
    expect(screen.queryByText('maria@farm.com')).toBeNull()
  })

  it('picking a plan names the task, fixes the due date and creates it for that plan', async () => {
    open()
    pickCategory()
    fireEvent.change(await screen.findByLabelText(/^Sow/), { target: { value: 's1' } })
    fireEvent.click(screen.getByTestId('vax-plan-option-v1'))

    expect((screen.getByPlaceholderText(en('taskTitlePlaceholder')) as HTMLInputElement).value).toBe(
      'Give Mycoplasma Vaccine — AYUN',
    )
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(formatDate('2026-12-04'))

    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    await waitFor(() =>
      expect(create()).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Give Mycoplasma Vaccine — AYUN',
          category: 'vaccination',
          sowId: 's1',
          assignedTo: 'c1',
          action: 'vaccination_record',
          vaccinationRecordId: 'v1',
          dueDate: '2026-12-04',
        }),
      ),
    )
  })

  it('several plans: one task per plan, each named after it and due on its date', async () => {
    const DEWORM = { ...PLAN, id: 'v2', name: 'Deworming', timingKey: '10d-bf', scheduledDate: '2026-12-15' }
    const WAITING = { ...PLAN, id: 'pig', name: 'Teeth Cutting', type: 'piglet' as const, timingKey: 'birth', scheduledDate: null }
    linkable().mockResolvedValue([PLAN, DEWORM, WAITING])
    open()
    pickCategory()
    fireEvent.change(await screen.findByLabelText(/^Sow/), { target: { value: 's1' } })

    // Select all ticks every plan that can be assigned (not the waiting one).
    fireEvent.click(screen.getByTestId('vax-plan-select-all'))
    expect(screen.getByTestId('vax-plan-option-v1').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('vax-plan-option-v2').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('vax-plan-option-pig').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('vax-plan-select-all').textContent).toBe(en('vaxTaskClearAll'))
    // Titles and dates follow each plan.
    expect(screen.getByTestId('vax-many-titles').textContent).toContain(en('vaxTaskTitlesFollowPlans', { n: 2 }))
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(en('vaxTaskEachOwnDate'))

    fireEvent.click(screen.getByRole('button', { name: en('vaxTaskCreateN', { n: 2 }) }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(2))
    expect(create()).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Give Mycoplasma Vaccine — AYUN', vaccinationRecordId: 'v1', dueDate: '2026-12-04', assignedTo: 'c1' }),
    )
    expect(create()).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Give Deworming — AYUN', vaccinationRecordId: 'v2', dueDate: '2026-12-15', assignedTo: 'c1' }),
    )
  })

  it('unticking back to one plan brings back the editable title', async () => {
    linkable().mockResolvedValue([PLAN, { ...PLAN, id: 'v2', name: 'Deworming', scheduledDate: '2026-12-15' }])
    open()
    pickCategory()
    fireEvent.change(await screen.findByLabelText(/^Sow/), { target: { value: 's1' } })
    fireEvent.click(screen.getByTestId('vax-plan-option-v1'))
    fireEvent.click(screen.getByTestId('vax-plan-option-v2'))
    expect(screen.queryByPlaceholderText(en('taskTitlePlaceholder'))).toBeNull()
    fireEvent.click(screen.getByTestId('vax-plan-option-v1'))
    expect((screen.getByPlaceholderText(en('taskTitlePlaceholder')) as HTMLInputElement).value).toBe('Give Deworming — AYUN')
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(formatDate('2026-12-15'))
  })

  it("can't be created without a plan", async () => {
    open()
    pickCategory()
    fireEvent.change(await screen.findByLabelText(/^Sow/), { target: { value: 's1' } })
    fireEvent.change(screen.getByPlaceholderText(en('taskTitlePlaceholder')), { target: { value: 'Vaccinate' } })
    fireEvent.click(screen.getByRole('button', { name: en('createTask') }))
    expect(await screen.findByText(en('vaxTaskChoosePlan'))).toBeTruthy()
    expect(create()).not.toHaveBeenCalled()
  })

  it('says so when none of her sows has planned care', async () => {
    linkable().mockResolvedValue([])
    open()
    pickCategory()
    expect((await screen.findByTestId('vax-task-no-sows')).textContent).toBe(en('vaxTaskNoSowsForCaretaker'))
  })
})

describe('Create Task (Tasks page) — the Owner\'s own tasks', () => {
  it('has no Vaccination, Medication & Practice category (that care is on the Health page)', () => {
    withLang(<CreateTaskModal sows={[AYUN]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    const category = screen.getByLabelText('Category') as HTMLSelectElement
    expect([...category.options].map((o) => o.value)).not.toContain('vaccination')
    fireEvent.change(category, { target: { value: 'health-monitoring' } })
    expect(screen.queryByTestId('vax-plan-fields')).toBeNull()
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

describe('Caretaker → New Task — sow stages, waiting and overdue plans', () => {
  const open = () =>
    withLang(<CreateCaretakerTaskModal caretaker={MARIA} sows={[AYUN]} onClose={vi.fn()} onCreated={vi.fn()} />)

  it('each sow says her stage — "After Farrowing" for a nursing sow', async () => {
    breedings().mockResolvedValue([LACTATING_AYUN])
    open()
    pickCategory()
    const select = (await screen.findByLabelText(/^Sow/)) as HTMLSelectElement
    await waitFor(() =>
      expect([...select.options].find((o) => o.value === 's1')!.textContent).toContain(en('lactatingSectionTitle')),
    )
  })

  it("a sow whose plans all wait for farrowing is listed but can't be picked yet", async () => {
    linkable().mockResolvedValue([{ ...PLAN, type: 'piglet', timingKey: 'birth', scheduledDate: null }])
    open()
    pickCategory()
    const select = (await screen.findByLabelText(/^Sow/)) as HTMLSelectElement
    const ayun = [...select.options].find((o) => o.value === 's1')!
    expect(ayun.disabled).toBe(true)
    expect(ayun.textContent).toContain(en('vaxTaskSowOnlyWaiting'))
    expect(screen.getByTestId('vax-task-none-ready').textContent).toBe(en('vaxTaskNoneReady'))
  })

  it('waiting plans are shown greyed ("after she farrows"); overdue ones are marked', async () => {
    linkable().mockResolvedValue([
      { ...PLAN, id: 'late', name: 'Dewormer', scheduledDate: '2020-01-01' },
      { ...PLAN, id: 'pig', name: 'Teeth Cutting', type: 'piglet', timingKey: 'birth', scheduledDate: null },
    ])
    open()
    pickCategory()
    fireEvent.change(await screen.findByLabelText(/^Sow/), { target: { value: 's1' } })
    const waiting = screen.getByTestId('vax-plan-option-pig') as HTMLButtonElement
    expect(waiting.disabled).toBe(true)
    expect(waiting.textContent).toContain(en('vaxTaskAfterFarrowing'))
    const late = screen.getByTestId('vax-plan-option-late') as HTMLButtonElement
    expect(late.disabled).toBe(false)
    expect(late.textContent).toContain(en('vaxTaskOverdueTag'))
  })
})

describe('Caretaker → New Task opened from a plan ("Assign to caretaker")', () => {
  it('the category, sow and plan are fixed; it goes to her caretaker', async () => {
    withLang(
      <CreateCaretakerTaskModal caretaker={MARIA} sows={[AYUN, BELLA]} preset={{ plan: PLAN }} onClose={vi.fn()} onCreated={vi.fn()} />,
    )
    const category = screen.getByLabelText('Category') as HTMLSelectElement
    expect(category.value).toBe('vaccination')
    expect([...category.options].map((o) => o.value)).toEqual(['vaccination'])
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

describe('Edit Task — a plan task', () => {
  it("shows the plan; sow, category and due date can't change", () => {
    withLang(<EditTaskModal task={planTask()} sows={[AYUN]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={vi.fn()} />)
    expect(within(screen.getByTestId('vax-plan-task-locked')).getByText(/Mycoplasma Vaccine/)).toBeTruthy()
    expect(screen.getByTestId('vax-plan-due-date').textContent).toContain(formatDate('2026-12-04'))
    expect((screen.getByLabelText('Category') as HTMLSelectElement).disabled).toBe(true)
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
