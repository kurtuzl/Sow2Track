// CaretakerDetailModal tests — Responsibilities panel (Sow Assignment is the
// single responsibility rule; the separate Farrowing Permission toggle was
// removed) and the Task History ordering. Same conventions as
// NotificationSettingsModal.test.tsx: vitest + @testing-library/react and the
// real LanguageContext `t` function (reading the actual EN translations).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { CaretakerDetailModal } from './CaretakerDetailModal'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import type { Caretaker, Sow, Task } from '../../lib/types'
import * as caretakersApi from '../../lib/api/caretakers'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// s1 is in a confirmed pregnancy (can be assessed); any other sow is Open.
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return {
    ...actual,
    breedingApi: {
      ...actual.breedingApi,
      list: vi.fn(async () => [
        {
          id: 'b1', sowId: 's1', sowNumber: 'S-001', breed: 'Yorkshire', breedingDate: '2026-08-01', gestationDays: 114,
          expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
        },
      ]),
    },
  }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, setCarePermission: vi.fn(), setPregnancyPermission: vi.fn() } }
})

const CARETAKER: Caretaker = {
  id: 'c1',
  farmId: 'farm-1',
  ownerId: 'owner-1',
  email: 'maria@example.com',
  name: 'Maria',
  status: 'active',
  leaveRequest: null,
  invitedAt: null,
  joinedAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
}

const ASSIGNED_SOW: Sow = {
  id: 's1',
  tagId: 'S-001',
  breed: 'Yorkshire',
  weight: '150kg',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo: 'c1',
  farmId: 'farm-1',
  createdAt: '2026-01-01T00:00:00.000Z',
}

function renderModal(
  overrides: Partial<Caretaker> = {},
  sows: Sow[] = [],
  tasks: Task[] = [],
  onCaretakerUpdated = vi.fn(),
) {
  const value = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  const onAssignSows = vi.fn()
  const utils = render(
    <LanguageContext.Provider value={value}>
      <CaretakerDetailModal
        caretaker={{ ...CARETAKER, ...overrides }}
        sows={sows}
        tasks={tasks}
        onClose={vi.fn()}
        onTaskChanged={vi.fn()}
        onTaskDeleted={vi.fn()}
        onAssignSows={onAssignSows}
        onAssignTask={vi.fn()}
        onCreateTask={vi.fn()}
        onRemove={vi.fn()}
        onCaretakerUpdated={onCaretakerUpdated}
      />
    </LanguageContext.Provider>,
    { wrapper: MemoryRouter },
  )
  return { ...utils, onAssignSows }
}

afterEach(() => {
  cleanup()
})

describe('CaretakerDetailModal — Responsibilities (Sow Assignment, no Farrowing Permission)', () => {
  it('explains that assigning a sow makes the caretaker responsible for gestation monitoring and farrowing', () => {
    renderModal({}, [ASSIGNED_SOW])

    expect(screen.getByText(translations.en.responsibilitiesLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.responsibilitiesIntro)).toBeTruthy()
    expect(screen.getByText(translations.en.gestationResponsibilityLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.farrowingResponsibilityLabel)).toBeTruthy()
    expect(screen.getAllByText(translations.en.assignedSowsScopeLabel)).toHaveLength(2)
  })

  it('has no Farrowing Permission toggle anymore — the switches are Care Planning and Decide Pregnancy', () => {
    renderModal({}, [ASSIGNED_SOW])

    const labels = screen.getAllByRole('switch').map((s) => s.getAttribute('aria-label'))
    expect(labels).toEqual([translations.en.carePlanningLabel, translations.en.decidePregnancyLabel])
    expect(screen.queryByText(/permission/i)).toBeNull()
  })

  it('Decide Pregnancy: off by default; turning it on saves it and updates the caretaker', async () => {
    const onUpdated = vi.fn()
    vi.mocked(caretakersApi.caretakerApi.setPregnancyPermission).mockResolvedValue({ ...CARETAKER, canDecidePregnancy: true })
    renderModal({}, [], [], onUpdated)
    const toggle = screen.getByTestId('decide-pregnancy-switch')
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(translations.en.decidePregnancyOffHelp)).toBeTruthy()
    fireEvent.click(toggle)
    await waitFor(() => expect(caretakersApi.caretakerApi.setPregnancyPermission).toHaveBeenCalledWith(CARETAKER.id, true))
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(expect.objectContaining({ canDecidePregnancy: true })))
  })

  it('Care Planning: off by default; turning it on saves it and updates the caretaker', async () => {
    const onUpdated = vi.fn()
    vi.mocked(caretakersApi.caretakerApi.setCarePermission).mockResolvedValue({ ...CARETAKER, canManageCare: true })
    renderModal({}, [], [], onUpdated)
    const toggle = screen.getByTestId('care-planning-switch')
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(translations.en.carePlanningOffHelp)).toBeTruthy()

    fireEvent.click(toggle)
    await waitFor(() => expect(caretakersApi.caretakerApi.setCarePermission).toHaveBeenCalledWith('c1', true))
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(expect.objectContaining({ canManageCare: true })))
  })

  it('Care Planning: shows on, and is disabled for a caretaker who is not active', () => {
    renderModal({ canManageCare: true })
    expect(screen.getByTestId('care-planning-switch').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(translations.en.carePlanningOnHelp)).toBeTruthy()
    cleanup()
    renderModal({ status: 'pending' })
    expect((screen.getByTestId('care-planning-switch') as HTMLButtonElement).disabled).toBe(true)
  })

  it('says what they can do at a glance, and follows the two switches', () => {
    renderModal()
    expect(screen.getByTestId('caretaker-rules-summary').textContent).toBe(
      'Checks health any time · Marks care done · Plans care: Off · Decides pregnancy: Off',
    )
    cleanup()
    renderModal({ canManageCare: true, canDecidePregnancy: true })
    expect(screen.getByTestId('caretaker-rules-summary').textContent).toBe(
      'Checks health any time · Marks care done · Plans care: On · Decides pregnancy: On',
    )
  })

  it('states that Task Assignment is independent from Sow Assignment', () => {
    renderModal()
    expect(screen.getByText(translations.en.tasksIndependentNote)).toBeTruthy()
  })

  it('still lists the caretaker\'s assigned sows', () => {
    renderModal({}, [ASSIGNED_SOW])
    expect(screen.getByText('S-001')).toBeTruthy()
  })

  it('does not display Assisted Farrowing anywhere', () => {
    renderModal()
    expect(screen.queryByText(/assisted farrowing/i)).toBeNull()
  })
})

function completedTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Task',
    description: '',
    category: 'general',
    sowId: null,
    dueDate: '2026-01-01',
    dueTime: '09:00',
    completed: true,
    completedAt: '2026-01-01T09:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    assignedTo: 'c1',
    completedByRole: 'owner',
    ...overrides,
  }
}

describe('CaretakerDetailModal — Task History ordering', () => {
  it('renders the most recently completed task first, proven with dueDate/completedAt deliberately reversed', () => {
    // Task A was completed LAST (most recent) despite having the EARLIER
    // due date; Task B was completed FIRST (older) despite having the LATER
    // due date. A dueDate-based (or creation-order-based) sort would render
    // them in the wrong order — this proves the actual rendered DOM list is
    // sorted by completedAt, not dueDate.
    const taskA = completedTask({
      id: 'a',
      title: 'Task A',
      dueDate: '2026-10-01',
      completedAt: '2026-10-05T12:00:00.000Z',
    })
    const taskB = completedTask({
      id: 'b',
      title: 'Task B',
      dueDate: '2026-10-05',
      completedAt: '2026-10-02T12:00:00.000Z',
    })

    // Passed in creation/array order B-then-A, so a naive "keep array order"
    // render would also get this wrong.
    renderModal({}, [], [taskB, taskA])

    const titles = screen.getAllByText(/^Task [AB]$/).map((el) => el.textContent)
    expect(titles).toEqual(['Task A', 'Task B'])
  })

  it('still sorts correctly with 3+ tasks completed on different dates', () => {
    const oldest = completedTask({ id: 'old', title: 'Oldest', completedAt: '2026-01-01T09:00:00.000Z' })
    const middle = completedTask({ id: 'mid', title: 'Middle', completedAt: '2026-01-15T09:00:00.000Z' })
    const newest = completedTask({ id: 'new', title: 'Newest', completedAt: '2026-01-20T09:00:00.000Z' })

    renderModal({}, [], [oldest, newest, middle])

    const titles = screen.getAllByText(/^(Oldest|Middle|Newest)$/).map((el) => el.textContent)
    expect(titles).toEqual(['Newest', 'Middle', 'Oldest'])
  })

  it('breaks SAME-DAY ties by time of day — the exact RETURN/POSTCORE/Ligo scenario', () => {
    // All three completed on 2026-10-05, at three different times.
    const returnTask = completedTask({ id: 'return', title: 'RETURN', completedAt: '2026-10-05T10:30:00.000Z' })
    const postcore = completedTask({ id: 'postcore', title: 'POSTCORE', completedAt: '2026-10-05T09:45:00.000Z' })
    const ligo = completedTask({ id: 'ligo', title: 'Ligo', completedAt: '2026-10-05T08:20:00.000Z' })

    // Passed in deliberately scrambled array order.
    renderModal({}, [], [postcore, returnTask, ligo])

    const titles = screen.getAllByText(/^(RETURN|POSTCORE|Ligo)$/).map((el) => el.textContent)
    expect(titles).toEqual(['RETURN', 'POSTCORE', 'Ligo'])
  })
})

describe('CaretakerDetailModal — focus from a task notification', () => {
  function renderFocused(tasks: Task[], focusTaskId: string) {
    const value = {
      language: 'en' as const,
      setLanguage: vi.fn(async () => {}),
      t: (key: TranslationKey, values?: Record<string, string | number>) => {
        const template = translations.en[key] ?? key
        return values ? formatTranslation(template, values) : template
      },
    }
    Element.prototype.scrollIntoView = vi.fn()
    return render(
      <LanguageContext.Provider value={value}>
        <CaretakerDetailModal
          caretaker={CARETAKER}
          sows={[]}
          tasks={tasks}
          onClose={vi.fn()}
          onTaskChanged={vi.fn()}
          onTaskDeleted={vi.fn()}
          onAssignSows={vi.fn()}
          onAssignTask={vi.fn()}
          onCreateTask={vi.fn()}
          onRemove={vi.fn()}
          initialFocusTaskId={focusTaskId}
        />
      </LanguageContext.Provider>,
      { wrapper: MemoryRouter },
    )
  }

  it('highlights the completed task in Task History', () => {
    renderFocused([completedTask({ id: 'tA', title: 'Health Assessment - AYUN', completedByRole: 'caretaker' })], 'tA')
    expect(document.getElementById('caretaker-task-tA')?.className).toContain('ring-emerald-400')
  })

  it('highlights an active task', () => {
    renderFocused([completedTask({ id: 'tB', completed: false, completedAt: null, dueDate: '2099-01-01' })], 'tB')
    expect(document.getElementById('caretaker-task-tB')?.className).toContain('ring-emerald-400')
  })
})

describe('CaretakerDetailModal — Health Assessment tasks', () => {
  it('an open Health Assessment task offers "Do Assessment" instead of Mark Done', async () => {
    const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
    renderModal({}, [ASSIGNED_SOW], [
      completedTask({
        id: 'ha1',
        title: 'Health Assessment - S-001',
        category: 'health-monitoring',
        action: 'health_assessment',
        sowId: 's1',
        dueDate: due,
        completed: false,
        completedAt: null,
        completedByRole: null,
      }),
      completedTask({ id: 'n1', title: 'Clean pen', dueDate: due, completed: false, completedAt: null, completedByRole: null }),
    ])
    expect(screen.getByTestId('do-assessment-ha1').textContent).toContain(translations.en.doAssessmentButton)
    // The ordinary task keeps its Mark Done; only one Mark Done in total.
    expect(screen.getAllByRole('button', { name: translations.en.markDoneButton })).toHaveLength(1)
  })
})

describe('CaretakerDetailModal — a Health Assessment task whose sow was archived', () => {
  it('offers Mark Done again (no assessment is possible)', async () => {
    const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
    const OPEN_SOW = { ...ASSIGNED_SOW, id: 's9', tagId: 'S-009', status: 'Open', archived: true } as Sow
    renderModal({}, [ASSIGNED_SOW, OPEN_SOW], [
      completedTask({
        id: 'ha9',
        title: 'Health Assessment - S-009',
        category: 'health-monitoring',
        action: 'health_assessment',
        sowId: 's9',
        dueDate: due,
        completed: false,
        completedAt: null,
        completedByRole: null,
      }),
    ])
    await waitFor(() => expect(screen.queryByTestId('do-assessment-ha9')).toBeNull())
    expect(screen.getAllByRole('button', { name: translations.en.markDoneButton })).toHaveLength(1)
  })
})
