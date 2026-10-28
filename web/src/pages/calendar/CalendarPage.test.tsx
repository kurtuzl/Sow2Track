// Calendar / Vaccination & Medication integration — every data API mocked
// at the module boundary (no network/backend), same conventions as
// SowConditionPage.test.tsx / CaretakerDetailModal.test.tsx. Dates are
// computed relative to the real "today" (via getManilaNow/toISODate)
// rather than hardcoded, so the suite is deterministic regardless of which
// day it actually runs on and events land inside the Calendar's default
// (current-month) view without needing to navigate.
//
// An event scheduled for today legitimately renders twice at once (the
// day-grid cell's chip AND the "Upcoming Events" sidebar card) — both are
// built from the same CalEvent and share an onClick, so presence checks use
// getAllByText/length>0 rather than getByText, and a click targets
// getAllByText(...)[0] (either occurrence opens the same modal). The
// event-detail modal itself has no `role="dialog"` and its own category
// label text (e.g. "Medication") is NOT unique on the page either — it also
// appears in the legend and the filter tab — so it's located via its
// unique `.z-50` wrapper class (the only element on this page with that
// exact class; the delete-confirm overlay uses the different `z-[60]`).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CalendarPage } from './CalendarPage'
import { LanguageContext } from '../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as sowsApi from '../../lib/api/sows'
import * as breedingsApi from '../../lib/api/breedings'
import * as tasksApi from '../../lib/api/tasks'
import * as caretakersApi from '../../lib/api/caretakers'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import { getManilaNow, toISODate, formatDate } from '../../lib/dates'
import { addDaysToDate, daysBetween, timingLabelOf, SOW_COLS } from '../../lib/vaccinationTimeline'
import type { Breeding, Caretaker, Sow, Task, VaccinationRecord } from '../../lib/types'

vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn(), remove: vi.fn() } }
})
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return {
    ...actual,
    taskApi: { ...actual.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn(), complete: vi.fn(), reopen: vi.fn() },
  }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return {
    ...actual,
    vaccinationRecordApi: {
      ...actual.vaccinationRecordApi,
      list: vi.fn(),
      update: vi.fn(),
      complete: vi.fn(),
      undo: vi.fn(),
      remove: vi.fn(),
    },
  }
})

const TODAY = toISODate(getManilaNow())

const SOW: Sow = {
  id: 's1',
  tagId: 'SW-001',
  breed: 'Landrace',
  weight: '150kg',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function vaxRecord(overrides: Partial<VaccinationRecord>): VaccinationRecord {
  return {
    id: 'v1',
    farmId: 'farm-1',
    ownerId: 'owner-1',
    sowId: 's1',
    breedingId: null,
    type: 'sow',
    name: 'E. coli Vaccine',
    category: 'vaccine',
    notes: '',
    timingKey: null,
    scheduledDate: TODAY,
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
    createdAt: '2026-01-05T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
    ...overrides,
  }
}

function task(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Clean pens',
    description: '',
    category: 'cleaning',
    sowId: null,
    dueDate: TODAY,
    dueTime: '',
    completed: false,
    completedAt: null,
    createdAt: '2026-01-05T00:00:00.000Z',
    assignedTo: null,
    ...overrides,
  }
}

function breeding(overrides: Partial<Breeding>): Breeding {
  return {
    id: 'b1',
    sowId: 's1',
    sowNumber: 'SW-001',
    breed: 'Landrace',
    breedingDate: '2026-01-01',
    gestationDays: 114,
    expectedFarrowingDate: TODAY,
    boarId: '',
    notes: '',
    pregnancyStatus: 'confirmed',
    breedingAttempts: [],
    completed: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function renderPage() {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  // AddEditVaxRecordModal (opened by the vaccination modal's Edit action)
  // calls useAuth() internally, so an AuthContext is required even though
  // most of these tests never open it.
  const authValue: AuthContextValue = {
    user: null,
    initializing: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    sendReset: vi.fn(),
    signOutUser: vi.fn(),
    updateDisplayName: vi.fn(),
    changePassword: vi.fn(),
    updateEmail: vi.fn(),
        sendVerification: vi.fn(),
        checkVerified: vi.fn(),
        deleteAccount: vi.fn(),
  }
  return render(
    <AuthContext.Provider value={authValue}>
      <LanguageContext.Provider value={langValue}>
        <CalendarPage />
      </LanguageContext.Provider>
    </AuthContext.Provider>,
    // "Do Assessment" navigates to Health.
    { wrapper: MemoryRouter },
  )
}

/** "Show done" — done counts on the grid only when ticked. */
async function showDone() {
  fireEvent.click(await screen.findByTestId('cal-show-done'))
}

/** The event-detail modal's unique wrapper — see file header comment. */
/** Completed items are hidden from the month grid; open one through its
 *  day's "N done" marker, which selects the day — the Selected Day panel
 *  still lists completed items. */
async function openCompleted(dateStr: string, name: string) {
  await showDone()
  fireEvent.click(await screen.findByTestId(`day-done-${dateStr}`))
  // The panel card shows the event's primary line (the sow tag for a
  // sow-linked task) with a "Completed" badge — match by name, else take
  // the day's completed card.
  const cards = within(screen.getByTestId('upcoming-panel')).getAllByRole('button')
  const card =
    cards.find((c) => c.textContent?.includes(name)) ??
    cards.find((c) => c.textContent?.includes(translations.en.filterCompleted))
  if (!card) throw new Error(`no completed card for ${name} on ${dateStr}`)
  fireEvent.click(card)
}

function findEventModal(): HTMLElement {
  const modal = document.querySelector('.z-50')
  if (!modal) throw new Error('Event detail modal not found')
  return modal as HTMLElement
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([SOW])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([])
  vi.mocked(tasksApi.taskApi.list).mockReset().mockResolvedValue([])
  vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockReset().mockResolvedValue([])
  vi.mocked(caretakersApi.caretakerApi.list).mockReset().mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.update).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.complete).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.undo).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.remove).mockReset()
})

afterEach(() => {
  cleanup()
})

describe('CalendarPage — vaccination event conversion', () => {
  it('shows a Vaccine record on its scheduledDate', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({})])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('SW-001')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('E. coli Vaccine').length).toBeGreaterThan(0)
  })

  it('shows a Medication record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', name: 'Deworming', category: 'medication' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('Deworming')).length).toBeGreaterThan(0)
  })

  it('shows a Practice record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v3', name: 'Transfer to Farrowing Pen', category: 'practice' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('Transfer to Farrowing Pen')).length).toBeGreaterThan(0)
  })

  it('excludes a record with no scheduledDate (ad-hoc, nothing to place on the calendar)', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v4', name: 'No-Date Record', scheduledDate: null }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText(translations.en.upcomingEvents)).toBeTruthy())

    expect(screen.queryByText('No-Date Record')).not.toBeTruthy()
  })

  it('shows nothing when no vaccination records exist yet (Recommended Schedule suggestions are never in this list)', async () => {
    // Recommended Schedule items never reach vaccinationRecordApi.list() at
    // all until applied (they're pure frontend config) — an empty response
    // here is exactly what "nothing applied yet" looks like.
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(screen.getByText(translations.en.noEventsToShow)).toBeTruthy()
  })

  it('applying a recommendation (a new real record appearing in the list) makes it show up on the Calendar', async () => {
    // Simulates the state right after VaccinationTab applies a
    // recommendation: the record now exists via the same API this page
    // already consumes.
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v5', name: 'Hog Cholera Vaccine', category: 'vaccine' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('Hog Cholera Vaccine')).length).toBeGreaterThan(0)
  })
})

describe('CalendarPage — sow and piglet display', () => {
  it('shows just the sow tag for a sow-type record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ type: 'sow' })])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('SW-001')).length).toBeGreaterThan(0)
    expect(screen.queryByText(`SW-001 · ${translations.en.vaxPigletViewLabel}`)).not.toBeTruthy()
  })

  it('clearly marks a piglet-type record as "Piglets", associated with the parent sow', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v6', type: 'piglet', breedingId: null, name: 'Iron Injection', category: 'medication' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText(`SW-001 · ${translations.en.vaxPigletViewLabel}`)).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Iron Injection').length).toBeGreaterThan(0)
  })
})

describe('CalendarPage — vaccination detail modal', () => {
  // The record's sow is IN GESTATION on b1, so its records are actionable
  // (Vaccination lifecycle rules — view-only otherwise).
  beforeEach(() => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({})])
  })

  it('opens an actionable detail modal showing category, name, sow+breed, scheduled date, and Planned status', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ breedingId: 'b1', })])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])

    const modal = findEventModal()
    // The header names her and what it is (Vaccine · E. coli Vaccine).
    expect(within(modal).getByText('E. coli Vaccine')).toBeTruthy()
    expect(within(modal).getByText(translations.en.vaccineCategory)).toBeTruthy()
    expect(within(modal).getByText('SW-001 · Landrace')).toBeTruthy()
    expect(within(modal).getAllByText(formatDate(TODAY)).length).toBeGreaterThan(0)
    // Shared status words (same as the Vaccination card) — open, not done.
    expect(within(modal).getByTestId('calendar-vax-status').textContent).not.toMatch(/^Done/)
    // Actionable — Edit, Mark Done, Delete, Close all present; Undo is not
    // (only shown once completed).
    expect(within(modal).getByRole('button', { name: translations.en.close })).toBeTruthy()
    expect(within(modal).getByRole('button', { name: translations.en.edit })).toBeTruthy()
    expect(within(modal).getByRole('button', { name: translations.en.markDone })).toBeTruthy()
    expect(within(modal).getByRole('button', { name: translations.en.delete })).toBeTruthy()
    expect(within(modal).queryByRole('button', { name: translations.en.undoCompletion })).not.toBeTruthy()
  })

  it('shows completion details for a Completed record, still on its scheduledDate', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ breedingId: 'b1', 
        id: 'v7',
        name: 'Deworming',
        category: 'medication',
        completed: true,
        completedDate: TODAY,
        completedBy: 'Kurt',
        completionNotes: 'Done during the morning round.',
      }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // Completed: hidden from the grid and from Upcoming/All Events — opened
    // via the day's "done" marker → Selected Day panel.
    await openCompleted(TODAY, 'Deworming')

    const modal = findEventModal()
    expect(within(modal).getByTestId('calendar-vax-status').textContent).toMatch(/^Done · /)
    expect(within(modal).getAllByText(formatDate(TODAY)).length).toBeGreaterThan(0)
    expect(within(modal).getByText('Kurt')).toBeTruthy()
    expect(within(modal).getByText('Done during the morning round.')).toBeTruthy()
    // Completed -> Undo shown, Mark Done is not.
    expect(within(modal).getByRole('button', { name: translations.en.undoCompletion })).toBeTruthy()
    expect(within(modal).queryByRole('button', { name: translations.en.markDone })).not.toBeTruthy()
  })

  it('shows the Piglets indicator (not breed) in the detail modal for a piglet-type record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v8', type: 'piglet', breedingId: null, name: 'Teeth Cutting', category: 'practice' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('Teeth Cutting'))[0])

    const modal = findEventModal()
    expect(within(modal).getByText(`SW-001 · ${translations.en.vaxPigletViewLabel}`)).toBeTruthy()
    expect(within(modal).queryByText('SW-001 · Landrace')).not.toBeTruthy()
  })
})

describe('CalendarPage — completed vaccination records', () => {
  it('excludes a completed vaccination record from Upcoming/All Events, matching Task behavior', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v9', name: 'Completed Vaccine', completed: true, completedDate: TODAY, completedBy: 'Kurt' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText(translations.en.noEventsToShow)).toBeTruthy())

    // Hidden from the grid too — the day shows a "1 done" marker instead.
    expect(screen.queryAllByText('Completed Vaccine').length).toBe(0)
    await showDone()
    expect(screen.getByTestId(`day-done-${TODAY}`).textContent).toBe('1 done')
  })
})

describe('CalendarPage — filtering', () => {
  async function renderWithThreeCategories() {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v-vac', name: 'E. coli Vaccine', category: 'vaccine' }),
      vaxRecord({ id: 'v-med', name: 'Deworming', category: 'medication' }),
      vaxRecord({ id: 'v-prac', name: 'Transfer to Farrowing Pen', category: 'practice' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await screen.findAllByText('E. coli Vaccine')
  }

  it('"All" shows every vaccination category at once', async () => {
    await renderWithThreeCategories()
    expect(screen.getAllByText('E. coli Vaccine').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Deworming').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Transfer to Farrowing Pen').length).toBeGreaterThan(0)
  })

  it('Vaccine, Medication and Practice are ONE tab: "Vaccination, Medication & Practice"', async () => {
    await renderWithThreeCategories()
    expect(screen.queryByRole('button', { name: translations.en.vaccineCategory })).toBeNull()
    expect(screen.queryByRole('button', { name: translations.en.medicationCategory })).toBeNull()
    expect(screen.queryByRole('button', { name: translations.en.practiceCategory })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: translations.en.kindCare }))
    expect(screen.getAllByText('E. coli Vaccine').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Deworming').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Transfer to Farrowing Pen').length).toBeGreaterThan(0)
  })

  it('another tab hides them', async () => {
    await renderWithThreeCategories()
    fireEvent.click(screen.getByRole('button', { name: translations.en.kindFarmTasks }))
    expect(screen.queryByText('E. coli Vaccine')).not.toBeTruthy()
    expect(screen.queryByText('Deworming')).not.toBeTruthy()
  })

  it('a plan handed to a caretaker shows ONCE — as the plan, saying who has it', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({
        id: 'v-vac',
        name: 'E. coli Vaccine',
        task: { id: 't-plan', assignedTo: 'c1', assigneeName: 'Maria Santos', completed: false, dueDate: TODAY, title: 'x' },
      }),
    ])
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([
      task({
        id: 't-plan',
        title: 'Give E. coli Vaccine — S-001',
        category: 'vaccination',
        sowId: 's1',
        assignedTo: 'c1',
        action: 'vaccination_record',
        vaccinationRecordId: 'v-vac',
      }),
    ])
    renderPage()
    await screen.findAllByText('E. coli Vaccine')
    expect(screen.queryByText('Give E. coli Vaccine — S-001')).toBeNull()
    expect(screen.getAllByText(translations.en.assignedToLine.replace('{name}', 'Maria Santos')).length).toBeGreaterThan(0)
  })
})

describe('CalendarPage — caretaker-created / caretaker-assigned task details', () => {
  const CARETAKER: Caretaker = {
    id: 'c1',
    farmId: 'farm-1',
    ownerId: 'owner-1',
    email: 'juan@farm.com',
    name: 'Juan',
    status: 'active',
    leaveRequest: null,
    invitedAt: null,
    joinedAt: null,
    createdAt: null,
  }

  async function openTask(t: Task) {
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([t])
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([CARETAKER])
    renderPage()
    if (t.completed) await openCompleted(t.dueDate, t.title)
    else fireEvent.click((await screen.findAllByText(t.title))[0])
    return findEventModal()
  }

  it('a caretaker-created task still assigned to that caretaker shows only "Created By"', async () => {
    const modal = await openTask(
      task({ id: 't9', title: 'Check water', assignedTo: 'c1', createdBy: 'uid-juan', createdByRole: 'caretaker', createdByName: 'Juan' }),
    )

    const createdBox = within(modal).getByText(translations.en.createdByHeading).parentElement as HTMLElement
    expect(within(createdBox).getByText('Juan')).toBeTruthy()
    // Same person — "Assigned To" would only repeat it.
    expect(within(modal).queryByText(translations.en.assignedToHeading)).not.toBeTruthy()
    // Consistent with Caretaker → View Details: the Owner may complete it.
    expect(within(modal).getByRole('button', { name: translations.en.markDone })).toBeTruthy()
  })

  it('shows title + status, task facts, description, and completion notes as separate sections — no empty fields', async () => {
    const modal = await openTask(
      task({
        id: 't15',
        title: 'Deworm litter',
        description: 'Use the 5 ml dose.',
        sowId: 's1',
        assignedTo: 'c1',
        createdByRole: 'owner',
        completed: true,
        completedAt: `${TODAY}T08:00:00.000Z`,
        completedBy: 'uid-juan',
        completedByRole: 'caretaker',
        completedByName: 'Juan',
        completionNotes: 'All piglets done.',
      }),
    )

    expect(within(modal).getByText('Deworm litter')).toBeTruthy()
    expect(within(modal).getByLabelText(translations.en.statusLabel).textContent).toContain(
      translations.en.filterCompleted,
    )
    expect(within(modal).getByText(translations.en.relatedSow)).toBeTruthy()
    // Description and completion notes are both shown, each under its own label.
    const descBox = within(modal).getByText(translations.en.descriptionLabel).parentElement as HTMLElement
    expect(within(descBox).getByText('Use the 5 ml dose.')).toBeTruthy()
    const notesBox = within(modal).getByText(translations.en.completionNotesLabel).parentElement as HTMLElement
    expect(within(notesBox).getByText('All piglets done.')).toBeTruthy()
  })

  it('omits Description and Related Sow when the task has neither', async () => {
    const modal = await openTask(task({ id: 't16', title: 'Quick check', assignedTo: 'c1', createdByRole: 'owner' }))

    expect(within(modal).queryByText(translations.en.descriptionLabel)).not.toBeTruthy()
    expect(within(modal).queryByText(translations.en.relatedSow)).not.toBeTruthy()
    expect(within(modal).queryByText(translations.en.completionNotesLabel)).not.toBeTruthy()
    expect(within(modal).queryByText(translations.en.createdByHeading)).not.toBeTruthy()
  })

  it('a caretaker-created task reassigned to a different caretaker shows both "Created By" and "Assigned To"', async () => {
    const modal = await openTask(
      task({ id: 't13', title: 'Fix gate', assignedTo: 'c1', createdBy: 'uid-ana', createdByRole: 'caretaker', createdByName: 'Ana' }),
    )

    const createdBox = within(modal).getByText(translations.en.createdByHeading).parentElement as HTMLElement
    expect(within(createdBox).getByText('Ana')).toBeTruthy()
    const assignedBox = within(modal).getByText(translations.en.assignedToHeading).parentElement as HTMLElement
    expect(within(assignedBox).getByText('Juan')).toBeTruthy()
  })

  it('a completed caretaker-created task shows "Created By" and "Completed By", without repeating the assignee', async () => {
    const modal = await openTask(
      task({
        id: 't14',
        title: 'Sweep aisle',
        assignedTo: 'c1',
        createdBy: 'uid-juan',
        createdByRole: 'caretaker',
        createdByName: 'Juan',
        completed: true,
        completedAt: `${TODAY}T08:00:00.000Z`,
        completedBy: 'uid-juan',
        completedByRole: 'caretaker',
        completedByName: 'Juan',
      }),
    )

    expect(within(modal).getByText(translations.en.createdByHeading)).toBeTruthy()
    expect(within(modal).queryByText(translations.en.assignedToHeading)).not.toBeTruthy()
    const completedBox = within(modal).getByText(translations.en.completedByHeading).parentElement as HTMLElement
    expect(within(completedBox).getByText('Juan')).toBeTruthy()
  })

  it('an Owner-created task assigned to a caretaker has no "Created By" box', async () => {
    const modal = await openTask(
      task({ id: 't10', title: 'Weigh piglets', assignedTo: 'c1', createdBy: 'owner-1', createdByRole: 'owner' }),
    )

    expect(within(modal).queryByText(translations.en.createdByHeading)).not.toBeTruthy()
    expect(within(modal).getByText(translations.en.assignedToHeading)).toBeTruthy()
  })

  it('Owner completing a caretaker-assigned task keeps "Assigned To" and records the Owner as completer', async () => {
    const open = task({ id: 't11', title: 'Clean feeders', assignedTo: 'c1', createdByRole: 'owner' })
    const done: Task = { ...open, completed: true, completedAt: `${TODAY}T08:00:00.000Z`, completedByRole: 'owner', completedByName: 'Kurt' }
    vi.mocked(tasksApi.taskApi.complete).mockReset().mockResolvedValue(done)
    const modal = await openTask(open)

    fireEvent.click(within(modal).getByRole('button', { name: translations.en.markDone }))
    await waitFor(() => expect(tasksApi.taskApi.complete).toHaveBeenCalledWith('t11'))

    // Re-open it (now hidden from the grid → via the day's "done" marker):
    // still assigned to Juan, completed by "You", and the Owner (the actual
    // completer) can Undo.
    await openCompleted(open.dueDate, 'Clean feeders')
    const reopened = findEventModal()
    const assignedBox = within(reopened).getByText(translations.en.assignedToHeading).parentElement as HTMLElement
    expect(within(assignedBox).getByText('Juan')).toBeTruthy()
    const completedBox = within(reopened).getByText(translations.en.completedByHeading).parentElement as HTMLElement
    expect(within(completedBox).getByText(translations.en.youLabel)).toBeTruthy()
    expect(within(reopened).getByRole('button', { name: translations.en.reopenTaskButton })).toBeTruthy()
  })

  it('a caretaker-completed task shows the caretaker as completer and offers no Undo', async () => {
    const modal = await openTask(
      task({
        id: 't12',
        title: 'Spray pens',
        assignedTo: 'c1',
        completed: true,
        completedAt: `${TODAY}T08:00:00.000Z`,
        completedBy: 'uid-juan',
        completedByRole: 'caretaker',
        completedByName: 'Juan',
      }),
    )

    const completedBox = within(modal).getByText(translations.en.completedByHeading).parentElement as HTMLElement
    expect(within(completedBox).getByText('Juan')).toBeTruthy()
    expect(within(modal).queryByRole('button', { name: translations.en.reopenTaskButton })).not.toBeTruthy()
    expect(within(modal).queryByRole('button', { name: translations.en.markDone })).not.toBeTruthy()
  })
})

describe('CalendarPage — existing Task and Farrowing behavior stays intact', () => {
  it('still shows an existing Task event and opens its own Task Details modal', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task({})])
    renderPage()
    await waitFor(() => expect(tasksApi.taskApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('Clean pens'))[0])

    const modal = findEventModal()
    // Same layout as every calendar window — its date and status strip.
    expect(within(modal).getByTestId('calendar-detail-when')).toBeTruthy()
  })

  it('still shows an existing Farrowing event and opens its own Expected Farrowing modal', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({})])
    renderPage()
    await waitFor(() => expect(breedingsApi.breedingApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('SW-001'))[0])

    const modal = findEventModal()
    // The same layout as every calendar window: her name, then what it is.
    expect(within(modal).getByText(translations.en.expectedFarrowingTitle)).toBeTruthy()
    expect(within(modal).getByText('SW-001', { selector: 'h3' })).toBeTruthy()
  })

  it('"Farrowing" (expected-farrowing) filter still isolates breeding events only', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({})])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({})])
    renderPage()
    await waitFor(() => expect(breedingsApi.breedingApi.list).toHaveBeenCalled())
    await screen.findAllByText('E. coli Vaccine')

    fireEvent.click(screen.getByRole('button', { name: translations.en.expectedFarrowingTitle }))

    expect(screen.queryByText('E. coli Vaccine')).not.toBeTruthy()
  })

  it('mixed "All" view shows Farrowing, Task, and vaccination events together', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({})])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task({})])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({})])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect((await screen.findAllByText('Clean pens')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('E. coli Vaccine').length).toBeGreaterThan(0)
    // SW-001 appears for both the farrowing event and the vaccination event.
    expect(screen.getAllByText('SW-001').length).toBeGreaterThan(1)
  })
})

describe('CalendarPage — gestation and timing context in the vaccination modal', () => {
  it('shows live gestation day/week, days-to-farrowing, phase, and expected farrowing for an active cycle', async () => {
    // breedingDate -27 days -> gestation day 27, week 4 (ceil(27/7)); +87
    // days to the expected farrowing date — the exact numbers from the
    // brief's own mockup.
    const activeBreeding: Breeding = {
      id: 'b2',
      sowId: 's1',
      sowNumber: 'SW-001',
      breed: 'Landrace',
      breedingDate: addDaysToDate(TODAY, -27),
      gestationDays: 114,
      expectedFarrowingDate: addDaysToDate(TODAY, 87),
      boarId: '',
      notes: '',
      pregnancyStatus: 'confirmed',
      breedingAttempts: [],
      completed: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    }
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([activeBreeding])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v10', breedingId: 'b2', timingKey: '4w-bf' }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    const modal = findEventModal()

    expect(within(modal).getByText(translations.en.vaxGestationValueLabel.replace('{day}', '27').replace('{total}', '114').replace('{week}', '4'))).toBeTruthy()
    expect(within(modal).getByText(translations.en.vaxDaysCountLabel.replace('{n}', '87'))).toBeTruthy()
    expect(within(modal).getByText(translations.en.beforeFarrowingPhase)).toBeTruthy()
    expect(within(modal).getByText(formatDate(activeBreeding.expectedFarrowingDate))).toBeTruthy()
    // Timing — the "4 Wks Before Farrowing" slot's own existing label.
    expect(within(modal).getByText(timingLabelOf(SOW_COLS, '4w-bf')!)).toBeTruthy()
  })

  it('shows actual farrowing/gestation (not a today-relative day count) for a farrowed cycle', async () => {
    // Farrowed 10 days ago and nursing: her care is open (shown); the cycle
    // itself is a completed one.
    const farrowed = addDaysToDate(TODAY, -10)
    const bred = addDaysToDate(farrowed, -114)
    const historicalBreeding = breeding({ id: 'b3', breedingDate: bred, completed: true, farrowingDate: farrowed })
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([historicalBreeding])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v11', breedingId: 'b3', name: 'Antibiotic Injection', category: 'medication', scheduledDate: TODAY }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('Antibiotic Injection'))[0])
    const modal = findEventModal()

    expect(within(modal).getByText(translations.en.vaxActualFarrowingLabel)).toBeTruthy()
    expect(within(modal).getByText(formatDate(farrowed))).toBeTruthy()
    expect(within(modal).getByText(translations.en.vaxDaysCountLabel.replace('{n}', String(daysBetween(bred, farrowed))))).toBeTruthy()
    // Never a today-relative "Day X of 114" for a cycle that already ended.
    expect(within(modal).queryByText(translations.en.vaxGestationLabel)).not.toBeTruthy()
  })

  it("an ended cycle's open plan stays off the calendar (it's history on Vaccination & Care)", async () => {
    const old = breeding({ id: 'b9', completed: true, farrowingDate: addDaysToDate(TODAY, -60) })
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([old])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v12', breedingId: 'b9', name: 'Forgotten Vitamin', scheduledDate: TODAY }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText('Forgotten Vitamin')).toBeNull()
  })

  it('shows piglet age and the piglet timing label for a piglet-type record', async () => {
    const farrowedBreeding = breeding({
      id: 'b4',
      completed: true,
      farrowingDate: addDaysToDate(TODAY, -10),
    })
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([farrowedBreeding])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({
        id: 'v12',
        type: 'piglet',
        breedingId: 'b4',
        name: 'Iron Injection',
        category: 'medication',
        timingKey: 'd10',
      }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('Iron Injection'))[0])
    const modal = findEventModal()

    expect(within(modal).getByText(translations.en.vaxPigletAgeValueLabel.replace('{day}', '10').replace('{week}', '1'))).toBeTruthy()
    expect(within(modal).getByText(formatDate(farrowedBreeding.farrowingDate))).toBeTruthy()
    expect(within(modal).getByText('Day 10')).toBeTruthy()
  })

  it('omits the gestation/timing sections entirely for a no-cycle sow record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v13', breedingId: null, timingKey: null }),
    ])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    const modal = findEventModal()

    expect(within(modal).queryByText(translations.en.vaxGestationLabel)).not.toBeTruthy()
    expect(within(modal).queryByText(translations.en.vaxTimingLabel)).not.toBeTruthy()
  })
})

describe('CalendarPage — vaccination modal actions', () => {
  // The record's sow is IN GESTATION on b1, so its records are actionable
  // (Vaccination lifecycle rules — view-only otherwise).
  beforeEach(() => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({})])
  })

  it('Edit closes the detail modal and opens the existing Add/Edit Vax Record modal, prefilled', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ breedingId: 'b1', })])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    const modal = findEventModal()
    fireEvent.click(within(modal).getByRole('button', { name: translations.en.edit }))

    // The read-only detail modal closed — its own "Status" field is gone —
    // and the Add/Edit form is open instead, prefilled.
    expect(screen.queryByText(translations.en.statusLabel)).not.toBeTruthy()
    const nameInput = (await screen.findByLabelText(/Name/i)) as HTMLInputElement
    expect(nameInput.value).toBe('E. coli Vaccine')
  })

  it('refreshes the calendar after an edit is saved', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ breedingId: 'b1', })])
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    fireEvent.click(within(findEventModal()).getByRole('button', { name: translations.en.edit }))

    const nameInput = await screen.findByLabelText(/Name/i)
    fireEvent.change(nameInput, { target: { value: 'E. coli Vaccine (Renamed)' } })
    vi.mocked(vaxApi.vaccinationRecordApi.update).mockResolvedValue(
      vaxRecord({ breedingId: 'b1',  name: 'E. coli Vaccine (Renamed)' }),
    )
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    expect((await screen.findAllByText('E. coli Vaccine (Renamed)')).length).toBeGreaterThan(0)
  })

  it('Mark Done completes the record, keeps the modal open showing Completed, and keeps its scheduledDate', async () => {
    const planned = vaxRecord({ breedingId: 'b1', })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([planned])
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue({
      ...planned,
      completed: true,
      completedDate: TODAY,
      completedBy: 'Kurt',
    })
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    fireEvent.click(within(findEventModal()).getByRole('button', { name: translations.en.markDone }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('v1'))
    // Modal stays open and now shows Completed, with Undo in place of Mark Done.
    const modal = findEventModal()
    expect(within(modal).getByTestId('calendar-vax-status').textContent).toMatch(/^Done · /)
    expect(within(modal).getByRole('button', { name: translations.en.undoCompletion })).toBeTruthy()
    // Scheduled Date is unchanged — still showing (alongside the new
    // Completion Date, which happens to be the same day in this fixture).
    expect(within(modal).getAllByText(formatDate(TODAY)).length).toBeGreaterThanOrEqual(2)
  })

  it('Undo reverts a completed record to Planned, keeping its scheduledDate', async () => {
    const completed = vaxRecord({ breedingId: 'b1',  completed: true, completedDate: TODAY, completedBy: 'Kurt' })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([completed])
    vi.mocked(vaxApi.vaccinationRecordApi.undo).mockResolvedValue(
      vaxRecord({ breedingId: 'b1',  completed: false, completedDate: null, completedBy: null }),
    )
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    await openCompleted(TODAY, 'E. coli Vaccine')
    fireEvent.click(within(findEventModal()).getByRole('button', { name: translations.en.undoCompletion }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.undo).toHaveBeenCalledWith('v1'))
    const modal = findEventModal()
    // Shared status words (same as the Vaccination card) — open, not done.
    expect(within(modal).getByTestId('calendar-vax-status').textContent).not.toMatch(/^Done/)
    expect(within(modal).getByRole('button', { name: translations.en.markDone })).toBeTruthy()
  })

  it('Delete asks for confirmation, then removes the record and closes the modal', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ breedingId: 'b1', })])
    vi.mocked(vaxApi.vaccinationRecordApi.remove).mockResolvedValue(undefined)
    renderPage()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click((await screen.findAllByText('E. coli Vaccine'))[0])
    fireEvent.click(within(findEventModal()).getByRole('button', { name: translations.en.delete }))

    // Confirmation dialog — nothing deleted yet.
    const confirmHeading = await screen.findByText(translations.en.deleteRecordConfirmTitle)
    expect(vaxApi.vaccinationRecordApi.remove).not.toHaveBeenCalled()

    const confirmDialog = confirmHeading.closest('.z-\\[60\\]') as HTMLElement
    fireEvent.click(within(confirmDialog).getByRole('button', { name: translations.en.delete }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.remove).toHaveBeenCalledWith('v1'))
    expect(document.querySelector('.z-50')).not.toBeTruthy()
    expect(screen.queryByText('E. coli Vaccine')).not.toBeTruthy()
  })
})

describe('CalendarPage — completed items in the month grid', () => {
  it('hides completed tasks from the day cell, keeps open ones, and shows a "N done" marker', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task({ id: 'open', title: 'Open chore' }),
      task({ id: 'd1', title: 'Done chore A', completed: true, completedAt: `${TODAY}T08:00:00.000Z` }),
      task({ id: 'd2', title: 'Done chore B', completed: true, completedAt: `${TODAY}T09:00:00.000Z` }),
    ])
    renderPage()
    await screen.findAllByText('Open chore')
    // Hidden until "Show done" is ticked.
    expect(screen.queryByTestId(`day-done-${TODAY}`)).toBeNull()
    await showDone()
    const marker = await screen.findByTestId(`day-done-${TODAY}`)
    expect(marker.textContent).toBe('2 done')
    expect(screen.queryByText('Done chore A')).toBeNull()
    expect(screen.queryByText('Done chore B')).toBeNull()
    expect(screen.getAllByText('Open chore').length).toBeGreaterThan(0)
  })

  it('the marker selects the day; the Selected Day panel still lists the completed tasks', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task({ id: 'd1', title: 'Done chore A', completed: true, completedAt: `${TODAY}T08:00:00.000Z` }),
    ])
    renderPage()
    await showDone()
    fireEvent.click(await screen.findByTestId(`day-done-${TODAY}`))
    const panel = screen.getByTestId('upcoming-panel')
    expect(within(panel).getByText(translations.en.selectedDayLabel)).toBeTruthy()
    expect(within(panel).getByText('Done chore A')).toBeTruthy()
    expect(within(panel).getByText(translations.en.filterCompleted)).toBeTruthy()
  })

  it('a day with no completed items has no marker', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task({ id: 'open', title: 'Open chore' })])
    renderPage()
    await screen.findAllByText('Open chore')
    expect(screen.queryByTestId(`day-done-${TODAY}`)).toBeNull()
  })
})

describe('CalendarPage — Upcoming Events panel size', () => {
  it('always matches the calendar card height (stretched row, panel fills its slot, list scrolls)', async () => {
    renderPage()
    const panel = await screen.findByTestId('upcoming-panel')
    expect(panel.className).toContain('absolute')
    expect(panel.className).toContain('inset-0')
    expect(panel.getAttribute('style')).toBeNull() // no fixed max-height any more
    const slot = panel.parentElement as HTMLElement
    expect(slot.className).toContain('relative')
    expect((slot.parentElement as HTMLElement).className).toContain('items-stretch')
    expect(panel.querySelector('.overflow-y-auto')).toBeTruthy()
  })
})

describe('CalendarPage — Upcoming Events panel switching', () => {
  it('a selected day with no events shows only the empty message — nothing from the previous list', async () => {
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      task({ id: 'd1', title: 'Done chore A', completed: true, completedAt: `${TODAY}T08:00:00.000Z` }),
      task({ id: 'o1', title: 'Later chore', dueDate: '2099-01-01' }),
    ])
    renderPage()
    // First the day with a completed task, then an empty day.
    await showDone()
    fireEvent.click(await screen.findByTestId(`day-done-${TODAY}`))
    const firstBody = screen.getByTestId('upcoming-panel-body')
    expect(within(firstBody).getByText('Done chore A')).toBeTruthy()

    const emptyDay = Array.from(document.querySelectorAll('.grid.grid-cols-7 > div')).find(
      (cell) => cell.className.includes('cursor-pointer') && !cell.textContent?.match(/chore|done/i),
    ) as HTMLElement
    fireEvent.click(emptyDay)

    const body = screen.getByTestId('upcoming-panel-body')
    expect(body).not.toBe(firstBody) // a fresh scroll box, not the reused one
    expect(within(body).getByText(translations.en.noEventsForDayFull)).toBeTruthy()
    expect(within(body).queryByText('Done chore A')).toBeNull()
    expect(within(body).queryAllByRole('button')).toHaveLength(0)
  })
})

describe('CalendarPage — vaccination lifecycle rules in the detail modal', () => {
  it('a record of a sow that is not in gestation / lactating is view-only', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ name: 'Old Vaccine' })])
    renderPage()
    fireEvent.click((await screen.findAllByText('Old Vaccine'))[0])
    const modal = findEventModal()
    expect(within(modal).getByTestId('vax-calendar-view-only').textContent).toBe(translations.en.vaxViewOnlyNote)
    for (const name of [translations.en.markDone, translations.en.edit, translations.en.delete]) {
      expect(within(modal).queryByRole('button', { name })).toBeNull()
    }
  })

  it("Mark Done waits for the record's timing window", async () => {
    // In gestation, farrowing in 30 days: a "2 Wks Before" record opens 16 days from now.
    const efd = addDaysToDate(TODAY, 30)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding({ expectedFarrowingDate: efd })])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ breedingId: 'b1', timingKey: '2w-bf', scheduledDate: addDaysToDate(efd, -14), name: 'Later Vaccine' }),
    ])
    renderPage()
    // Opened from the Upcoming Events list (it lists every open event).
    const panel = await screen.findByTestId('upcoming-panel')
    fireEvent.click((await within(panel).findAllByText('Later Vaccine'))[0])
    // Mark done waits; the reason is said under the buttons.
    const modal = findEventModal()
    const button = within(modal).getByRole('button', { name: translations.en.markDone }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(within(modal).getByTestId('cal-vax-completable-from').textContent).toBe(
      `Can be done from ${formatDate(addDaysToDate(efd, -14))}`,
    )
  })
})

describe('Heat check windows — one bar over the days, listed once', () => {
  it('a bred sow waiting: one yellow bar across her window; Upcoming lists it once', async () => {
    const bred = addDaysToDate(TODAY, -20) // window: Day 18–24 = 2 days ago … 4 days ahead
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding({
        pregnancyStatus: 'pending',
        breedingDate: bred,
        expectedFarrowingDate: addDaysToDate(bred, 114),
        breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }],
      }),
    ])
    renderPage()
    const from = addDaysToDate(bred, 18)
    const to = addDaysToDate(bred, 24)
    // One piece per week row it crosses (named by its first day there) —
    // not one per day; none starts after the window ends.
    const pieces = await screen.findAllByTestId(/^heat-bar-b1-1-/)
    expect(pieces.length).toBeLessThanOrEqual(2)
    expect(pieces[0].textContent).toContain(translations.en.heatRowFirst)
    expect(screen.queryByTestId(`heat-bar-b1-1-${addDaysToDate(to, 1)}`)).toBeNull()
    expect(pieces[0].className).toContain('amber')
    // Upcoming: each window once (1st, and the 2nd later) — not every day.
    const panel = screen.getByTestId('upcoming-panel')
    expect(within(panel).getAllByText(/1st heat check · Check any day/).length).toBe(1)
    expect(within(panel).getAllByText(/2nd heat check · Check any day/).length).toBe(1)
    expect(from <= TODAY && TODAY <= to).toBe(true)
  })
})

describe('Record heat check from the calendar — for that sow, right here', () => {
  it('heat window → Record heat check opens the form for THIS sow (no jump to another page)', async () => {
    const bred = addDaysToDate(TODAY, -20)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding({
        pregnancyStatus: 'pending',
        breedingDate: bred,
        expectedFarrowingDate: addDaysToDate(bred, 114),
        breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }],
      }),
    ])
    renderPage()
    fireEvent.click((await screen.findAllByTestId(/^heat-bar-b1-1-/))[0])
    fireEvent.click(await screen.findByTestId('cal-heat-record'))
    const form = await screen.findByTestId('heat-check-form')
    expect(form).toBeTruthy()
    // Her name and day are on the form.
    expect(screen.getByText(/^SW-001 · 1st heat check · Day 20/)).toBeTruthy()
  })
})

describe('Calendar — late things say so', () => {
  it('a late vaccine / care plan shows OVERDUE like a late task', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'late', name: 'Tail Docking', scheduledDate: addDaysToDate(TODAY, -3) }),
    ])
    renderPage()
    const panel = await screen.findByTestId('upcoming-panel')
    const card = (await within(panel).findByText('Tail Docking')).closest('button') as HTMLElement
    expect(within(card).getByText(translations.en.overdueBadge)).toBeTruthy()
  })

  it('confirmed, past her expected date, not farrowed: "Past due · not farrowed"', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding({ expectedFarrowingDate: addDaysToDate(TODAY, -2), breedingDate: addDaysToDate(TODAY, -116) }),
    ])
    renderPage()
    const panel = await screen.findByTestId('upcoming-panel')
    expect(await within(panel).findByText(translations.en.farrowingPastDueBadge)).toBeTruthy()
  })

  it('an open heat window says nobody has been given the check yet', async () => {
    const bred = addDaysToDate(TODAY, -20)
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([
      { id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker,
    ])
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ ...SOW, assignedTo: 'c1' }])
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding({
        pregnancyStatus: 'pending',
        breedingDate: bred,
        expectedFarrowingDate: addDaysToDate(bred, 114),
        breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }],
      }),
    ])
    renderPage()
    fireEvent.click((await screen.findAllByTestId(/^heat-bar-b1-1-/))[0])
    expect(await screen.findByText(translations.en.heatWhoNobody)).toBeTruthy()
    expect(screen.queryByText(/Who checks her: Kurtaker/)).toBeNull()
  })
})

describe('Calendar windows — one layout for every kind', () => {
  it('vaccine, task, heat check and expected farrowing: same frame (who · what · when + status · list · buttons)', async () => {
    const bred = addDaysToDate(TODAY, -20)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding({
        pregnancyStatus: 'pending',
        breedingDate: bred,
        expectedFarrowingDate: addDaysToDate(bred, 114),
        breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }],
      }),
    ])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([task({ id: 'tt', title: 'Clean pens' })])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ id: 'vv', name: 'E. coli Vaccine' })])
    renderPage()
    const panel = await screen.findByTestId('upcoming-panel')

    for (const name of ['E. coli Vaccine', 'Clean pens']) {
      fireEvent.click((await within(panel).findAllByText(name))[0])
      const modal = screen.getByTestId('calendar-detail')
      expect(within(modal).getByTestId('calendar-detail-when')).toBeTruthy()
      expect(within(modal).getByRole('button', { name: translations.en.close })).toBeTruthy()
      fireEvent.click(within(modal).getByRole('button', { name: translations.en.close }))
    }

    fireEvent.click((await screen.findAllByTestId(/^heat-bar-b1-1-/))[0])
    let modal = screen.getByTestId('calendar-detail')
    expect(within(modal).getByText('SW-001', { selector: 'h3' })).toBeTruthy()
    expect(within(modal).getByTestId('calendar-detail-when')).toBeTruthy()
    fireEvent.click(within(modal).getByRole('button', { name: translations.en.close }))

    fireEvent.click(within(panel).getAllByText(translations.en.expectedFarrowingIfPregnant)[0])
    modal = screen.getByTestId('calendar-detail')
    expect(within(modal).getByText('SW-001', { selector: 'h3' })).toBeTruthy()
    expect(within(modal).getByTestId('calendar-detail-when')).toBeTruthy()
  })

  it('"Show work for: Everyone · Me · Caretakers" (when the farm has caretakers)', async () => {
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker])
    renderPage()
    const filter = await screen.findByTestId('cal-who-filter')
    // A small switch, labelled "Show work for", in the one filter row with "Kind of work" and "Show done".
    expect(filter.textContent).toBe(
      `${translations.en.calWhoAll}${translations.en.calWhoMine}${translations.en.calWhoCaretakers}`,
    )
    const panel = screen.getByTestId('cal-filters')
    expect(panel.contains(filter)).toBe(true)
    expect(within(panel).getByTestId('cal-kind-filter').getAttribute('aria-label')).toBe(translations.en.calFilterKind)
    expect(within(panel).getByTestId('cal-show-done')).toBeTruthy()
    expect(filter.getAttribute('aria-label')).toBe(translations.en.calShowWorkFor)
    expect(translations.en.calWhoCaretakers).toBe('Caretakers')
  })
})
