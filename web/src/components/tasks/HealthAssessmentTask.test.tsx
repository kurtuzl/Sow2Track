// Health Assessment tasks — Owner Web.
//   • Creating one through the existing Create Task forms (opt-in, Health
//     Monitoring only, sow must be the chosen caretaker's).
//   • Condition History showing the Task relationship (assigned to, task
//     created vs. completed timestamps), Undone entries kept read-only, and
//     the completed/updated/undone trail.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { CreateCaretakerTaskModal } from '../caretakers/CreateCaretakerTaskModal'
import { CreateTaskModal } from './CreateTaskModal'
import { AssessmentHistoryModal } from '../sowCondition/AssessmentHistoryModal'
import { formatDateTime } from '../../lib/dates'
import * as tasksApi from '../../lib/api/tasks'
import * as healthApi from '../../lib/api/healthAssessments'
import type { Caretaker, HealthAssessmentHistoryEntry, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// AYUN (s1) is in a confirmed pregnancy — the sow a Health Assessment task can be for.
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return {
    ...actual,
    breedingApi: {
      ...actual.breedingApi,
      list: vi.fn(async () => [
        {
          id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
          expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
        },
      ]),
    },
  }
})
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, create: vi.fn() } }
})
vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return {
    ...actual,
    healthAssessmentApi: { ...actual.healthAssessmentApi, history: vi.fn(), update: vi.fn(), remove: vi.fn() },
  }
})

function withLang(ui: React.ReactNode) {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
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
const BELLA = sow('s2', 'BELLA', 'c2')

const createdTask = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  title: 'Health Assessment - AYUN',
  description: '',
  category: 'health-monitoring',
  sowId: 's1',
  dueDate: '2026-10-08',
  dueTime: '14:00',
  completed: false,
  completedAt: null,
  createdAt: '2026-10-08T05:00:00.000Z',
  assignedTo: 'c1',
  action: 'health_assessment',
  ...over,
})

const create = () => vi.mocked(tasksApi.taskApi.create)

beforeEach(() => {
  create().mockReset().mockResolvedValue(createdTask())
  vi.mocked(healthApi.healthAssessmentApi.history).mockReset()
})
afterEach(() => cleanup())

describe('Owner creates a Health Assessment task (Caretaker card → Create Task)', () => {
  function open() {
    withLang(<CreateCaretakerTaskModal caretaker={MARIA} sows={[AYUN, BELLA]} onClose={vi.fn()} onCreated={vi.fn()} />)
  }

  it('the opt-in only appears for the Health Monitoring category', () => {
    open()
    expect(screen.queryByText('Health Risk Assessment task')).toBeNull()
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    expect(screen.getByText('Health Risk Assessment task')).toBeTruthy()
  })

  it('is on by default for Health Monitoring', () => {
    open()
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
  })

  it('creates it with action=health_assessment, the sow, the caretaker, and a default title', async () => {
    open()
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    fireEvent.change(screen.getByLabelText(/Which sow/), { target: { value: 's1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create()).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Health Assessment - AYUN',
        category: 'health-monitoring',
        sowId: 's1',
        assignedTo: 'c1',
        action: 'health_assessment',
      }),
    )
  })

  it("offers only this caretaker's sows, and the sow is required", async () => {
    open()
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    const select = screen.getByLabelText(/Which sow/) as HTMLSelectElement
    const values = [...select.options].map((o) => o.value)
    expect(values).toContain('s1')
    expect(values).not.toContain('s2') // BELLA is another caretaker's
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(create()).not.toHaveBeenCalled()
  })

  it('an ordinary Health Monitoring task is unchanged (no action sent)', async () => {
    open()
    fireEvent.change(screen.getByLabelText(/What to do/), { target: { value: 'Check temperature' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    fireEvent.click(screen.getByRole('checkbox')) // turn the (default) switch off
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create().mock.calls[0][0]).not.toHaveProperty('action')
  })
})

describe('Owner creates a Health Assessment task (Tasks page → Create Task)', () => {
  it('needs an assignee; then sends one health_assessment task for the selected sow', async () => {
    withLang(<CreateTaskModal sows={[AYUN, BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Select the sow to assess.')

    fireEvent.click(screen.getByTestId('who-c1'))
    // pick AYUN in the related-sows multi-select
    fireEvent.click(screen.getByText(/Select sows/i))
    fireEvent.click(screen.getByText('AYUN'))
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create()).toHaveBeenCalledWith(
      expect.objectContaining({ sowId: 's1', assignedTo: 'c1', action: 'health_assessment', title: 'Health Assessment - AYUN' }),
    )
  })

  it('the Owner may keep it (Me) — even for a caretaker sow; the sow is required', async () => {
    withLang(<CreateTaskModal sows={[AYUN, BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'health-monitoring' } })
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByText(/Select sows/i))
    fireEvent.click(screen.getByText('AYUN'))
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    await waitFor(() => expect(create()).toHaveBeenCalledTimes(1))
    expect(create()).toHaveBeenCalledWith(expect.objectContaining({ sowId: 's1', assignedTo: null, action: 'health_assessment' }))
  })
})

const historyEntry = (over: Partial<HealthAssessmentHistoryEntry>): HealthAssessmentHistoryEntry => ({
  id: 'a1',
  breedingId: 'b1',
  sowId: 's1',
  sowNumber: 'AYUN',
  assessmentDate: '2026-10-08',
  gestationDay: 68,
  appetite: 'normal',
  activityLevel: 'normal',
  movement: 'normal',
  physicalCondition: 'no-concern',
  behavior: 'normal',
  otherSigns: 'none',
  notes: '',
  photos: [],
  riskLevel: 'low',
  riskIndicators: [],
  recommendation: 'Keep going.',
  actionTaken: '',
  actionTakenBy: '',
  submittedBy: 'ct-uid-1',
  submittedByName: 'Maria Santos',
  createdAt: '2026-10-08T06:35:00.000Z',
  taskId: 't1',
  undone: false,
  undoneAt: null,
  undoneByName: null,
  completedAt: '2026-10-08T06:35:00.000Z',
  completedByName: 'Maria Santos',
  task: {
    id: 't1',
    title: 'Health Assessment - AYUN',
    createdAt: '2026-10-08T05:00:00.000Z',
    createdByName: 'Kurt',
    assignedToName: 'Maria Santos',
    dueDate: '2026-10-08',
    dueTime: '14:00',
  },
  activities: [{ action: 'completed', actorName: 'Maria Santos', at: '2026-10-08T06:35:00.000Z' }],
  ...over,
})

describe('Owner Condition History — Task relationship', () => {
  function openHistory(history: HealthAssessmentHistoryEntry[]) {
    vi.mocked(healthApi.healthAssessmentApi.history).mockResolvedValue(history)
    withLang(
      <AssessmentHistoryModal
        breedingId="b1"
        sowId="s1"
        sowNumber="AYUN"
        assessments={[]}
        onClose={vi.fn()}
        onChanged={vi.fn()}
        onDeleted={vi.fn()}
      />,
    )
  }

  it('shows the task, who it was assigned to, when it was created, and who completed it when', async () => {
    openHistory([historyEntry({})])
    fireEvent.click(await screen.findByText('Oct 8, 2026'))

    expect(screen.getByText('Task: Health Assessment - AYUN')).toBeTruthy()
    const row = (label: string) => screen.getByText(label).nextElementSibling?.textContent
    expect(row('Assigned to')).toBe('Maria Santos')
    expect(row('Task Created')).toBe(formatDateTime('2026-10-08T05:00:00.000Z'))
    expect(row('Completed by')).toBe('Maria Santos')
    expect(row('Completed')).toBe(formatDateTime('2026-10-08T06:35:00.000Z'))
    // Separate timestamps: task creation ≠ actual completion.
    expect(row('Task Created')).not.toBe(row('Completed'))
    expect(screen.getByText('Health Assessment Completed')).toBeTruthy()
    // A current (not undone) assessment keeps its normal actions.
    expect(screen.getByText('Edit Assessment')).toBeTruthy()
  })

  it('keeps an undone assessment in History: flagged, who/when, read-only, full trail', async () => {
    openHistory([
      historyEntry({ id: 'a2', createdAt: '2026-10-08T09:10:00.000Z', completedAt: '2026-10-08T09:10:00.000Z', assessmentDate: '2026-10-09' }),
      historyEntry({
        undone: true,
        undoneAt: '2026-10-08T08:20:00.000Z',
        undoneByName: 'Maria Santos',
        activities: [
          { action: 'completed', actorName: 'Maria Santos', at: '2026-10-08T06:35:00.000Z' },
          { action: 'updated', actorName: 'Maria Santos', at: '2026-10-08T07:00:00.000Z' },
          { action: 'undone', actorName: 'Maria Santos', at: '2026-10-08T08:20:00.000Z' },
        ],
      }),
    ])
    expect(await screen.findByText('Undone')).toBeTruthy()
    fireEvent.click(screen.getByText('Oct 8, 2026'))

    const card = screen.getByText('Undone').closest('div.overflow-hidden') as HTMLElement
    expect(within(card).getByText(`Undone by Maria Santos · ${formatDateTime('2026-10-08T08:20:00.000Z')}`)).toBeTruthy()
    expect(within(card).getByText('Health Assessment Completed')).toBeTruthy()
    expect(within(card).getByText('Health Assessment Updated')).toBeTruthy()
    expect(within(card).getByText('Health Assessment Undone')).toBeTruthy()
    // Read-only: no Edit / Delete / Action Taken edit on an undone assessment.
    expect(within(card).queryByText('Edit Assessment')).toBeNull()
    expect(within(card).queryByText('Delete')).toBeNull()
    expect(within(card).queryByText('Add')).toBeNull()
  })

  it('a normal (non-task) assessment shows no Task block', async () => {
    openHistory([historyEntry({ taskId: null, task: null, activities: [] })])
    fireEvent.click(await screen.findByText('Oct 8, 2026'))
    expect(screen.queryByText(/^Task:/)).toBeNull()
  })
})
