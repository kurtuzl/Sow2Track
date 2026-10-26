// Phase 2 (Vaccination & Medication Web UI) — VaccinationTab behavior tests.
// Same conventions as CaretakerDetailModal.test.tsx: vitest +
// @testing-library/react, the real LanguageContext `t` function, and
// vaccinationRecordApi mocked at the module boundary (no network/backend).
//
// Records placed in a real timeline slot (not the "Other Records" strip)
// need an explicit `timingKey` matching one of SOW_COLS/PIGLET_COLS exactly
// — matching is by key, not by date — so most fixtures below use
// `timingKey: 'farrowing'` / `'birth'` to land as a full, interactive
// VaxRecordCard (Mark Done/Undo/Edit are only on that card, not on an
// "Other Records" chip, which only offers Delete).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { VaccinationTab } from './VaccinationTab'
import { LanguageContext } from '../../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../../lib/i18n/translations'
import * as vaxApi from '../../../lib/api/vaccinationRecords'
import * as tasksApi from '../../../lib/api/tasks'
import * as breedingsApi from '../../../lib/api/breedings'
import type { Breeding, Sow, VaccinationRecord } from '../../../lib/types'
import { formatDate, formatShortDate, getTodayString } from '../../../lib/dates'
import { addDaysToDate, SOW_AFTER_COLS, SOW_GESTATION_COLS } from '../../../lib/vaccinationTimeline'
import { RECOMMENDED_SOW_SCHEDULE, RECOMMENDED_PIGLET_SCHEDULE } from '../../../lib/vaccinationRecommendations'

vi.mock('../../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, wean: vi.fn() } }
})
vi.mock('../../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, remove: vi.fn() } }
})
vi.mock('../../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/api/vaccinationRecords')>()
  return {
    ...actual,
    vaccinationRecordApi: {
      ...actual.vaccinationRecordApi,
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      complete: vi.fn(),
      undo: vi.fn(),
      remove: vi.fn(),
    },
  }
})

const SOW_WITH_CYCLE: Sow = {
  id: 's1',
  tagId: 'S-001',
  breed: 'Yorkshire',
  weight: '150kg',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const SOW_NO_CYCLE: Sow = {
  id: 's2',
  tagId: 'S-002',
  breed: 'Landrace',
  weight: '140kg',
  status: 'Open',
  notes: '',
  previousGestationDays: null,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const SOW_FARROWED: Sow = {
  id: 's3',
  tagId: 'S-003',
  breed: 'Duroc',
  weight: '160kg',
  status: 'Open',
  notes: '',
  previousGestationDays: null,
  archived: false,
  createdAt: '2025-10-01T00:00:00.000Z',
}

const BREEDING_ACTIVE: Breeding = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'S-001',
  breed: 'Yorkshire',
  breedingDate: '2026-01-01',
  gestationDays: 114,
  expectedFarrowingDate: '2026-04-25',
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const BREEDING_FARROWED: Breeding = {
  id: 'b2',
  sowId: 's3',
  sowNumber: 'S-003',
  breed: 'Duroc',
  breedingDate: '2025-10-01',
  gestationDays: 114,
  expectedFarrowingDate: '2026-01-23',
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: true,
  farrowingDate: '2026-01-20',
  totalBorn: 10,
  bornAlive: 9,
  stillborn: 1,
  mummified: 0,
  createdAt: '2025-10-01T00:00:00.000Z',
}

// A cycle whose dates are computed relative to the real "today" (rather than
// fixed 2026 dates) — used only by the completion-date validation tests
// below, so "is the scheduled date in the future" is deterministic
// regardless of which day the suite actually runs on.
// The same litter, but farrowed 5 days ago — the sow is LACTATING (within
// the 37-day window), so her after-farrowing and piglet records are writable.
const BREEDING_LACTATING: Breeding = {
  ...BREEDING_FARROWED,
  breedingDate: addDaysToDate(getTodayString(), -119),
  expectedFarrowingDate: addDaysToDate(getTodayString(), -5),
  farrowingDate: addDaysToDate(getTodayString(), -5),
}

const COMPLETION_FARROWING = addDaysToDate(getTodayString(), 40)
const COMPLETION_BREEDING_DATE = addDaysToDate(COMPLETION_FARROWING, -114)

const SOW_COMPLETION: Sow = {
  id: 's9',
  tagId: 'S-009',
  breed: 'Yorkshire',
  weight: '150kg',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const BREEDING_COMPLETION: Breeding = {
  id: 'b9',
  sowId: 's9',
  sowNumber: 'S-009',
  breed: 'Yorkshire',
  breedingDate: COMPLETION_BREEDING_DATE,
  gestationDays: 114,
  expectedFarrowingDate: COMPLETION_FARROWING,
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

// A sow IN gestation whose first timeline slot ("4 Wks Before Farr.",
// offset -28) starts exactly on `dateIso` — so that slot's "+ Add" opens the
// Add modal with `dateIso` as its default Scheduled Date. Used by the
// Add-modal tests now that a no-cycle sow (never "in gestation") no longer
// offers "Add Record".
function gestatingSowScheduledFor(dateIso: string): { sow: Sow; breeding: Breeding } {
  const farrowing = addDaysToDate(dateIso, 28)
  return {
    sow: {
      id: 's8',
      tagId: 'S-008',
      breed: 'Yorkshire',
      weight: '150kg',
      status: 'In Gestation',
      notes: '',
      previousGestationDays: null,
      archived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    breeding: {
      id: 'b8',
      sowId: 's8',
      sowNumber: 'S-008',
      breed: 'Yorkshire',
      breedingDate: addDaysToDate(farrowing, -114),
      gestationDays: 114,
      expectedFarrowingDate: farrowing,
      boarId: '',
      notes: '',
      pregnancyStatus: 'confirmed',
      breedingAttempts: [],
      completed: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  }
}

function vaxRecord(overrides: Partial<VaccinationRecord>): VaccinationRecord {
  return {
    id: 'v1',
    farmId: 'farm-1',
    ownerId: 'owner-1',
    sowId: 's1',
    breedingId: 'b1',
    type: 'sow',
    name: 'PRRS Vaccine',
    category: 'vaccine',
    notes: '',
    timingKey: 'farrowing',
    scheduledDate: '2026-04-25',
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

const AUTH_VALUE: AuthContextValue = {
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

/** The picked sow (Select Sow's value). */
function picker() {
  return {
    get value() {
      return screen.getByTestId('vax-sow-picker').getAttribute('data-value')
    },
  }
}

/** Picks a sow in Select Sow. */
function pickSow(id: string) {
  fireEvent.click(screen.getByTestId('vax-sow-picker'))
  fireEvent.click(screen.getByTestId(`vax-sow-option-${id}`))
}

function renderTab(
  sows: Sow[],
  breedings: Breeding[],
  initialSowId?: string,
  authUser: AuthContextValue['user'] = null,
  focused = false,
) {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <AuthContext.Provider value={{ ...AUTH_VALUE, user: authUser }}>
      <LanguageContext.Provider value={langValue}>
        <VaccinationTab sows={sows} breedings={breedings} initialSowId={initialSowId} focused={focused} />
      </LanguageContext.Provider>
    </AuthContext.Provider>,
  )
}

/** Opens the Add modal from a gestating sow's first slot, scheduled for
 *  `dateIso` by default. */
async function openSlotRecordScheduledFor(dateIso: string, authUser: AuthContextValue['user'] = null) {
  const { sow, breeding } = gestatingSowScheduledFor(dateIso)
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
  renderTab([sow], [breeding], sow.id, authUser)
  await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
  fireEvent.click(screen.getAllByRole('button', { name: translations.en.vaxAddShort })[0])
  await screen.findByLabelText(/Name/i)
}

beforeEach(() => {
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.create).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.update).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.complete).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.undo).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.remove).mockReset()
  // Each test starts without a remembered sow.
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** Pins "today" (Philippine noon) — for tests built on fixed-date fixtures
 *  like BREEDING_ACTIVE (farrowing 2026-04-25), whose windows must still be
 *  ahead to be plannable. Only Date is faked; timers stay real. */
function freezeToday(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${iso}T04:00:00Z`))
}

describe('VaccinationTab — loading records', () => {
  it('shows a loading state until the records fetch resolves', async () => {
    let resolveList: (records: VaccinationRecord[]) => void = () => {}
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve
      }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    expect(screen.getByText(translations.en.loadingVaxRecords)).toBeTruthy()

    resolveList([])
    await waitFor(() => expect(screen.queryByText(translations.en.loadingVaxRecords)).not.toBeTruthy())
  })
})

describe('VaccinationTab — default sow selection prefers an active cycle', () => {
  it('selects a sow with an active cycle over an alphabetically-earlier no-cycle sow', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    // SOW_NO_CYCLE ("S-002") sorts after SOW_WITH_CYCLE ("S-001") alphabetically,
    // but has no breeding at all; SOW_WITH_CYCLE has BREEDING_ACTIVE (not
    // completed) — it should be preferred as the initial selection with no
    // initialSowId supplied.
    renderTab([SOW_NO_CYCLE, SOW_WITH_CYCLE], [BREEDING_ACTIVE])
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = picker()
    expect(select.value).toBe('s1')
  })

  it('falls back to the first sow when no sow has an active cycle', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE, SOW_FARROWED], [BREEDING_FARROWED])
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = picker()
    // SOW_FARROWED ("S-003") sorts after SOW_NO_CYCLE ("S-002") — neither has
    // an active cycle (BREEDING_FARROWED is completed), so the first sow in
    // the (unchanged) alphabetical list wins.
    expect(select.value).toBe('s2')
  })

  it('never overrides an explicit initialSowId, even when a different sow has an active cycle', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE, SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = picker()
    expect(select.value).toBe('s2')
  })
})

describe('VaccinationTab — completed record card shows completion info without expanding', () => {
  it('shows completedDate and completedBy, plus the checkmark+name+category order, before any click', async () => {
    const completed = vaxRecord({
      id: 'v1',
      name: 'PRRS Vaccine',
      completed: true,
      completedDate: '2026-04-20',
      completedBy: 'Kurt Uzl • Owner',
    })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([completed])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    const name = await screen.findByText('PRRS Vaccine')
    const card = name.closest('[role="button"]') as HTMLElement
    // Visible immediately — the card has not been clicked/expanded yet.
    expect(within(card).getByText('Apr 20, 2026')).toBeTruthy()
    expect(within(card).getByText('Kurt Uzl • Owner')).toBeTruthy()
    expect(card.querySelector('.lucide-circle-check')).toBeTruthy()
  })
})

describe('VaccinationTab — sow with a breeding cycle', () => {

  it('care not on the schedule (no timingKey) shows under its section — Other care', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', name: 'Loose Practice', timingKey: null }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    const other = await screen.findByTestId('vax-other-care-before')
    await waitFor(() => expect(within(other).getByText('Loose Practice')).toBeTruthy())
    // Anyone who can edit this section can record care given here.
    expect(within(other).getByTestId('vax-record-given-before')).toBeTruthy()
  })

  it('Record care given: saved as already done, with no planning fields', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    fireEvent.click(await screen.findByTestId('vax-record-given-before'))
    expect(screen.getByText(translations.en.careRecordGivenTitle)).toBeTruthy()
    expect(screen.queryByTestId('vax-status-planned')).toBeNull()
    // Dated within this pregnancy: from her breeding date to today.
    expect(screen.getByTestId('vax-completed-range').textContent).toContain(formatShortDate(BREEDING_ACTIVE.breedingDate))
    // Medicine given when she needed it: no category to pick, a medicine example.
    expect(screen.queryByText(translations.en.categoryLabel)).toBeNull()
    expect(screen.getByPlaceholderText(translations.en.careGivenNamePlaceholder)).toBeTruthy()
    // One notes box (what was given), not the planning "instructions" one.
    expect(screen.getByPlaceholderText(translations.en.careGivenNotesPlaceholder)).toBeTruthy()
    expect(screen.queryByPlaceholderText(translations.en.recordNotesPlaceholder)).toBeNull()
  })
})

describe('VaccinationTab — Unassign a plan from its caretaker', () => {
  it('asks first, then removes the caretaker task; the plan stays and can be assigned again', async () => {
    vi.mocked(tasksApi.taskApi.remove).mockReset().mockResolvedValue(undefined)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({
        id: 'v9',
        name: 'E. coli Vaccine',
        timingKey: '2w-bf',
        task: { id: 't9', assignedTo: 'c1', assigneeName: 'Kurtaker', completed: false, dueDate: '2026-04-11', title: 'Give E. coli' },
      }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    // Collapsed: just who it's assigned to. Open the card for the button.
    expect(await screen.findByTestId('vax-record-assigned')).toBeTruthy()
    expect(screen.queryByTestId('vax-unassign')).toBeNull()
    fireEvent.click(screen.getByText('E. coli Vaccine'))
    const button = await screen.findByTestId('vax-unassign')
    expect(button.textContent).toBe(formatTranslation(translations.en.vaxUnassignName, { name: 'Kurtaker' }))
    fireEvent.click(button)
    const dialog = screen.getByTestId('vax-unassign-confirm')
    expect(dialog.textContent).toContain(formatTranslation(translations.en.vaxUnassignConfirmTitle, { name: 'Kurtaker' }))
    expect(tasksApi.taskApi.remove).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('vax-unassign-confirm-button'))
    await waitFor(() => expect(tasksApi.taskApi.remove).toHaveBeenCalledWith('t9'))
    await waitFor(() => expect(screen.queryByTestId('vax-record-assigned')).toBeNull())
    expect(screen.getByText('E. coli Vaccine')).toBeTruthy()
  })
})

describe('VaccinationTab — sow with NO breeding cycle', () => {
  it('shows the no-cycle notice and a flat scheduled-records list, not the timeline grid', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', sowId: 's2', breedingId: null, timingKey: undefined, scheduledDate: '2026-05-01', name: 'Deworming' }),
    ])
    renderTab([SOW_NO_CYCLE], [], 's2')

    expect(await screen.findByText('Deworming')).toBeTruthy()
    expect(screen.getByText(translations.en.vaxNoBreedingCycleNotice)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxScheduledRecordsSectionLabel)).toBeTruthy()
    // No timeline grid for a cycle-less sow.
    expect(screen.queryByText(translations.en.vaxLegendLabel)).not.toBeTruthy()
    expect(screen.queryByText(translations.en.vaxGestationHistoryLabel)).not.toBeTruthy()
  })
})

describe('VaccinationTab — Piglet view requires a breeding cycle', () => {
  it('hides the Piglets button during gestation (no piglets yet)', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(screen.queryByTestId('vax-piglets-button')).toBeNull()
    // One view only, so no Sow/Piglets tabs at all.
    expect(screen.queryByTestId('vax-sows-tab')).toBeNull()
  })

  it('hides the Piglets button for a sow with no breeding cycle at all', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE], [], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(screen.queryByTestId('vax-piglets-button')).toBeNull()
  })

})

describe('VaccinationTab — Mark Done / Undo', () => {
  it('marks a planned record done, then reverts it with Undo', async () => {
    // A before-farrowing record whose window has opened (Farrowing Day
    // records wait for the actual farrowing day).
    const planned = vaxRecord({ id: 'v1', name: 'PRRS Vaccine', completed: false, timingKey: '2w-bf', scheduledDate: '2026-04-11' })
    const completed = { ...planned, completed: true, completedDate: '2026-04-20', completedBy: 'Kurt • Owner' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([planned])
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue(completed)
    vi.mocked(vaxApi.vaccinationRecordApi.undo).mockResolvedValue(planned)

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)

    const markDoneButton = within(card).getByRole('button', { name: translations.en.markDone })
    fireEvent.click(markDoneButton)
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('v1'))

    const undoButton = await screen.findByRole('button', { name: translations.en.undoCompletion })
    fireEvent.click(undoButton)
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.undo).toHaveBeenCalledWith('v1'))
  })
})

describe('VaccinationTab — Edit / Delete', () => {
  it("edits a record's name through the Edit modal", async () => {
    const record = vaxRecord({ id: 'v1', name: 'PRRS Vaccine' })
    const updated = { ...record, name: 'PRRS Booster' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])
    vi.mocked(vaxApi.vaccinationRecordApi.update).mockResolvedValue(updated)

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.edit }))

    const nameInput = await screen.findByLabelText(/Name/i)
    fireEvent.change(nameInput, { target: { value: 'PRRS Booster' } })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.update).toHaveBeenCalledWith(
        'v1',
        expect.objectContaining({ name: 'PRRS Booster' }),
      ),
    )
    expect(await screen.findByText('PRRS Booster')).toBeTruthy()
  })

  it('deletes a record after confirming', async () => {
    const record = vaxRecord({ id: 'v1', name: 'PRRS Vaccine' })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])
    vi.mocked(vaxApi.vaccinationRecordApi.remove).mockResolvedValue(undefined)

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.delete }))

    const confirmHeading = await screen.findByText(translations.en.deleteRecordConfirmTitle)
    const dialog = confirmHeading.closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: translations.en.delete }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.remove).toHaveBeenCalledWith('v1'))
    await waitFor(() => expect(screen.queryByText('PRRS Vaccine')).not.toBeTruthy())
  })

  it('shows a fixed, read-only date (no editable field) when editing a timeline-linked record', async () => {
    const record = vaxRecord({ id: 'v1', name: 'PRRS Vaccine', timingKey: '7d-bf', scheduledDate: '2026-04-18' })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.edit }))

    await screen.findByLabelText(/Name/i)
    expect(screen.queryByLabelText(translations.en.scheduledDateLabel)).not.toBeTruthy()
    expect(screen.getByText('7 days before')).toBeTruthy()
    expect(screen.getByText(translations.en.vaxTimelineLinkedDateNote)).toBeTruthy()
  })

  it("a no-cycle sow's records are view-only (no Mark Done / Edit / Delete)", async () => {
    // A no-cycle sow's records are always custom (no timeline to link to) and
    // render as normal cards with an Edit action, unlike a cycle-linked sow's
    // untimed records, which render as delete-only chips.
    const record = vaxRecord({
      id: 'v2',
      sowId: 's2',
      breedingId: null,
      timingKey: null,
      scheduledDate: '2026-04-18',
      name: 'Iron Injection',
    })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])

    renderTab([SOW_NO_CYCLE], [], 's2')
    const card = (await screen.findByText('Iron Injection')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    for (const name of [translations.en.markDone, translations.en.edit, translations.en.delete]) {
      expect(within(card).queryByRole('button', { name })).toBeNull()
    }
    expect(screen.getByTestId('vax-view-only-note')).toBeTruthy()
  })
})

describe('VaccinationTab — creating records', () => {
  it('a no-cycle sow (never in gestation) keeps its notice and records list but offers no "Add Record"', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', sowId: 's2', breedingId: null, timingKey: null, scheduledDate: '2026-05-01', name: 'Deworming' }),
    ])
    renderTab([SOW_NO_CYCLE], [], 's2')

    expect(await screen.findByText('Deworming')).toBeTruthy()
    expect(screen.getByText(translations.en.vaxNoBreedingCycleNotice)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxScheduledRecordsSectionLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxViewOnlyNote)).toBeTruthy()
    expect(screen.queryByRole('button', { name: translations.en.vaxAddRecordButton })).not.toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
  })

  it('creates a record from a specific timeline slot, constrained to that slot\'s own date range', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-3', name: 'PRRS Vaccine', timingKey: '4w-bf', scheduledDate: '2026-03-30' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // The "4 Wks Before Farrowing" column (offset -28 from the 2026-04-25
    // expected farrowing date) is the first one — its own sub-range is
    // 2026-03-28..2026-04-03 (up to the day before the next column, "3 Wks
    // Before Farrowing", begins).
    const addButtons = screen.getAllByRole('button', { name: translations.en.vaxAddShort })
    fireEvent.click(addButtons[0])
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'PRRS Vaccine' } })

    // A slot-created record is no longer fully fixed to a single day — it's
    // an editable field, but narrowed to this slot's own sub-range (not the
    // full 4-week cycle window), and the modal says so.
    const dateInput = (await screen.findByLabelText(translations.en.scheduledDateLabel)) as HTMLInputElement
    expect(dateInput.value).toBe('03/28/2026')
    // Concise helper: "Choose a date from Mar 28 to Apr 3."
    expect(
      screen.getByText(translations.en.vaxDateRangeHelper.replace('{min}', 'Mar 28').replace('{max}', 'Apr 3')),
    ).toBeTruthy()
    expect(screen.queryByText(translations.en.vaxTimelineLinkedDateNote)).not.toBeTruthy()

    // A date inside the slot's own range is accepted.
    fireEvent.change(dateInput, { target: { value: '03/30/2026' } })
    expect(dateInput.value).toBe('03/30/2026')

    // A date outside the slot's own range (but still inside the wider
    // 4-week cycle window) is rejected — the underlying value stays at the
    // last valid pick, confirmed below via the submitted payload.
    fireEvent.change(dateInput, { target: { value: '04/10/2026' } })

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'PRRS Vaccine',
          timingKey: '4w-bf',
          scheduledDate: '2026-03-30',
          isAdHoc: false,
        }),
      ),
    )
  })
})

describe('VaccinationTab — In Gestation / Not in Gestation', () => {
  const SOW_PENDING: Sow = { ...SOW_NO_CYCLE, id: 's5', tagId: 'S-005' }
  const BREEDING_PENDING: Breeding = {
    ...BREEDING_ACTIVE,
    id: 'b5',
    sowId: 's5',
    sowNumber: 'S-005',
    pregnancyStatus: 'pending',
  }

  const IN = translations.en.vaxActiveSowsChip
  const NOT = translations.en.notInGestationSectionTitle
  // The sows Select Sow offers (opens the picker, reads it, closes it).
  const optionIds = () => {
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    const ids = screen.getAllByRole('option').map((o) => o.getAttribute('data-testid')!.replace('vax-sow-option-', ''))
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    return ids
  }
  const chip = (label: string, count: number) =>
    screen.getByRole('button', { name: `${label} (${count})` }) as HTMLButtonElement

  it('In Gestation & Lactating / Not in Gestation chips filter which sows Select Sow offers', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE, SOW_NO_CYCLE, SOW_FARROWED, SOW_PENDING], [BREEDING_ACTIVE, BREEDING_FARROWED, BREEDING_PENDING], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = picker()
    // Starts on the selected sow's own status.
    expect(chip(IN, 1).getAttribute('aria-pressed')).toBe('true')
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('false')
    // Two groups only: no separate Lactating chip.
    expect(screen.queryByTestId('vax-status-lactating')).toBeNull()
    expect(screen.queryByTestId('vax-status-gestation')).toBeNull()
    expect(optionIds()).toEqual(['s1'])
    expect(select.value).toBe('s1')

    // Switching jumps to that group's first sow.
    fireEvent.click(chip(NOT, 3))
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('true')
    // No cycle at all, farrowed/open, and bred-but-unconfirmed — alphabetical.
    expect(optionIds()).toEqual(['s2', 's3', 's5'])
    expect(select.value).toBe('s2')
    expect(screen.getByText(translations.en.vaxViewOnlyNote)).toBeTruthy()

    // Picking another sow inside the filter keeps the filter.
    pickSow('s3')
    expect(select.value).toBe('s3')
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('true')

    // And back again.
    fireEvent.click(chip(IN, 1))
    expect(select.value).toBe('s1')
    expect(screen.queryByText(translations.en.vaxViewOnlyNote)).not.toBeTruthy()
  })

  it('gestating and lactating sows share one group; each option says which stage', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE, SOW_FARROWED, SOW_NO_CYCLE], [BREEDING_ACTIVE, BREEDING_LACTATING], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    expect(chip(IN, 2).getAttribute('aria-pressed')).toBe('true')
    expect(chip(NOT, 1).getAttribute('aria-pressed')).toBe('false')
    // Grouped by stage: In Gestation, then After Farrowing.
    expect(optionIds()).toEqual(['s1', 's3'])
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    expect(screen.getByRole('listbox').textContent).toContain(translations.en.lactatingSectionTitle)
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    // Picking the lactating sow stays in the same group.
    pickSow('s3')
    expect(await screen.findByTestId('vax-stage-lactating')).toBeTruthy()
    expect(chip(IN, 2).getAttribute('aria-pressed')).toBe('true')
  })

  it('disables a chip with no sows', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE], [], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(chip(IN, 0).disabled).toBe(true)
    expect(chip(NOT, 1).getAttribute('aria-pressed')).toBe('true')
  })

  it('a bred-but-unconfirmed sow with no records shows the notice instead of an empty timeline', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_PENDING], [BREEDING_PENDING], 's5')
    expect(await screen.findByTestId('vax-awaiting-confirmation')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
  })

})

describe('VaccinationTab — Completion Date validation against the Scheduled Date', () => {
  function toMask(iso: string): string {
    const [y, m, d] = iso.split('-')
    return `${m}/${d}/${y}`
  }

  // Previously a no-cycle sow's "Add Record" with a typed date; that button
  // is gone (a no-cycle sow is never in gestation), so these now go through
  // a gestating sow's slot whose default Scheduled Date is `dateIso`.
  async function openNoCycleRecordScheduledFor(dateIso: string) {
    await openSlotRecordScheduledFor(dateIso)
    const scheduledInput = screen.getByLabelText(translations.en.scheduledDateLabel) as HTMLInputElement
    expect(scheduledInput.value).toBe(toMask(dateIso))
    return scheduledInput
  }

  it('disables the "Completed" status option and explains why when the scheduled date is in the future', async () => {
    await openNoCycleRecordScheduledFor(addDaysToDate(getTodayString(), 1))

    const completedButton = screen.getByRole('button', { name: translations.en.vaxStatusCompleted }) as HTMLButtonElement
    expect(completedButton.disabled).toBe(true)
    expect(screen.getByText(translations.en.vaxCannotCompleteBeforeScheduledNote)).toBeTruthy()
  })

  it('this bug\'s own repro: a slot whose default date is weeks in the future also disables "Completed"', async () => {
    // The cycle itself starts 40 days from now, so even "4 Wks Before
    // Farrowing" (the first column, offset -28) still lands ~12 days in
    // the future — the exact "impossible state" from the bug report.
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_COMPLETION], [BREEDING_COMPLETION], 's9')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const addButtons = screen.getAllByRole('button', { name: translations.en.vaxAddShort })
    fireEvent.click(addButtons[0])
    await screen.findByLabelText(/Name/i)

    const completedButton = screen.getByRole('button', { name: translations.en.vaxStatusCompleted }) as HTMLButtonElement
    expect(completedButton.disabled).toBe(true)
    expect(screen.getByText(translations.en.vaxCannotCompleteBeforeScheduledNote)).toBeTruthy()
  })

  it('allows selecting "Completed" once the scheduled date is today or earlier', async () => {
    await openNoCycleRecordScheduledFor(getTodayString())

    const completedButton = screen.getByRole('button', { name: translations.en.vaxStatusCompleted }) as HTMLButtonElement
    expect(completedButton.disabled).toBe(false)
    fireEvent.click(completedButton)
    expect(await screen.findByLabelText(translations.en.vaxCompletedDateLabel)).toBeTruthy()
  })

  it('rejects a completion date before the scheduled date', async () => {
    const today = getTodayString()
    await openNoCycleRecordScheduledFor(today)
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))
    const completedInput = (await screen.findByLabelText(translations.en.vaxCompletedDateLabel)) as HTMLInputElement

    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Dewormer' } })
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-9', sowId: 's2', breedingId: null, name: 'Dewormer', completed: true, isAdHoc: true, timingKey: null }),
    )

    // Rejected: the underlying value stays at the default (today), proven
    // by the submitted payload rather than the masked input's own text,
    // which still echoes whatever was typed (see DateField.test.tsx).
    fireEvent.change(completedInput, { target: { value: toMask(addDaysToDate(today, -1)) } })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(expect.objectContaining({ completedDate: today })),
    )
  })

  it('allows a completion date equal to the scheduled date', async () => {
    const today = getTodayString()
    await openNoCycleRecordScheduledFor(today)
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))
    const completedInput = (await screen.findByLabelText(translations.en.vaxCompletedDateLabel)) as HTMLInputElement

    fireEvent.change(completedInput, { target: { value: toMask(today) } })
    expect(completedInput.value).toBe(toMask(today))

    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Dewormer' } })
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-9', sowId: 's2', breedingId: null, name: 'Dewormer', completed: true, isAdHoc: true, timingKey: null }),
    )
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(expect.objectContaining({ completedDate: today })),
    )
  })

  it('allows a completion date after the scheduled date but not after today', async () => {
    const today = getTodayString()
    const yesterday = addDaysToDate(today, -1)
    // The slot's window opened yesterday: a plan defaults to today (never a
    // past day), and completion is allowed from the window's start.
    await openSlotRecordScheduledFor(yesterday)
    expect((screen.getByLabelText(translations.en.scheduledDateLabel) as HTMLInputElement).value).toBe(toMask(today))
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))
    const completedInput = (await screen.findByLabelText(translations.en.vaxCompletedDateLabel)) as HTMLInputElement

    fireEvent.change(completedInput, { target: { value: toMask(today) } })
    expect(completedInput.value).toBe(toMask(today))

    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Dewormer' } })
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-9', sowId: 's2', breedingId: null, name: 'Dewormer', completed: true, isAdHoc: true, timingKey: null }),
    )
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ completedDate: today }),
      ),
    )
  })

  it('a past day inside an open window cannot be planned: the picker starts at today', async () => {
    const today = getTodayString()
    await openSlotRecordScheduledFor(addDaysToDate(today, -3))
    const scheduledInput = screen.getByLabelText(translations.en.scheduledDateLabel) as HTMLInputElement
    expect(scheduledInput.value).toBe(toMask(today))
    // A typed past day is rejected; the saved plan keeps today.
    fireEvent.change(scheduledInput, { target: { value: toMask(addDaysToDate(today, -2)) } })
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Dewormer' } })
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(vaxRecord({ id: 'n1', name: 'Dewormer' }))
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ isAdHoc: false, scheduledDate: today }),
      ),
    )
  })

  it('a window that has fully passed cannot be planned — it can only be recorded as done', async () => {
    const today = getTodayString()
    await openSlotRecordScheduledFor(addDaysToDate(today, -10)) // "4 Wks Before" window ended 4 days ago
    expect(screen.queryByLabelText(translations.en.scheduledDateLabel)).not.toBeTruthy()
    expect((screen.getByTestId('vax-status-planned') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('vax-planning-closed')).toBeTruthy()
    expect(await screen.findByLabelText(translations.en.vaxCompletedDateLabel)).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Late Dewormer' } })
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'late', name: 'Late Dewormer', completed: true, isAdHoc: true }),
    )
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ isAdHoc: true, scheduledDate: undefined, completedDate: today }),
      ),
    )
  })

  it('caps the completion date at today, even if the cycle\'s own window extends further', async () => {
    // BREEDING_ACTIVE's farrowing-cycle window technically extends to
    // 2026-05-23, but Completion Date is never allowed in the future — its
    // real ceiling is always today, not the cycle window.
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // "4 Wks Before Farrowing" -> default Scheduled Date 2026-03-28.
    const addButtons = screen.getAllByRole('button', { name: translations.en.vaxAddShort })
    fireEvent.click(addButtons[0])
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxStatusCompleted }))
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Iron Injection' } })

    const completedInput = (await screen.findByLabelText(translations.en.vaxCompletedDateLabel)) as HTMLInputElement
    const today = getTodayString()
    const tomorrow = addDaysToDate(today, 1)

    fireEvent.change(completedInput, { target: { value: toMask(today) } })
    expect(completedInput.value).toBe(toMask(today))

    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({
        id: 'new-10',
        name: 'Iron Injection',
        completed: true,
        isAdHoc: true,
        timingKey: '4w-bf',
        completedDate: today,
      }),
    )
    // A future date is rejected even though BREEDING_ACTIVE's own window
    // would otherwise still be open.
    fireEvent.change(completedInput, { target: { value: toMask(tomorrow) } })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ completedDate: today }),
      ),
    )
  })

  it('preserves an existing completed record\'s valid completion date when editing', async () => {
    const record = vaxRecord({
      id: 'v1',
      name: 'PRRS Vaccine',
      completed: true,
      scheduledDate: '2026-04-25',
      completedDate: '2026-04-25',
      completedBy: 'Juan',
    })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])
    vi.mocked(vaxApi.vaccinationRecordApi.update).mockResolvedValue(record)

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.edit }))

    const completedInput = (await screen.findByLabelText(translations.en.vaxCompletedDateLabel)) as HTMLInputElement
    expect(completedInput.value).toBe('04/25/2026')

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.update).toHaveBeenCalledWith(
        'v1',
        expect.objectContaining({ completedDate: '2026-04-25' }),
      ),
    )
  })
})

describe('VaccinationTab — Status control and Completion Details (Add/Edit redesign)', () => {
  const TEST_USER = { displayName: 'Maria Santos', email: 'maria@example.com' } as AuthContextValue['user']

  it('defaults to Planned, hiding Completion Details entirely', async () => {
    await openSlotRecordScheduledFor(getTodayString())

    const plannedButton = screen.getByRole('button', { name: translations.en.vaxStatusPlanned })
    const completedButton = screen.getByRole('button', { name: translations.en.vaxStatusCompleted })
    expect(plannedButton).toBeTruthy()
    expect(completedButton).toBeTruthy()
    expect(screen.queryByLabelText(translations.en.vaxCompletedDateLabel)).not.toBeTruthy()
    expect(screen.queryByText(translations.en.vaxCompletedByLabel)).not.toBeTruthy()
    expect(screen.queryByText(translations.en.vaxCompletionNotesLabel)).not.toBeTruthy()
  })

  it('reveals Completion Details only after selecting Completed', async () => {
    await openSlotRecordScheduledFor(getTodayString())
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))

    expect(await screen.findByLabelText(translations.en.vaxCompletedDateLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxCompletedByLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxCompletionNotesLabel)).toBeTruthy()

    // Switching back to Planned hides it all again.
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusPlanned }))
    expect(screen.queryByLabelText(translations.en.vaxCompletedDateLabel)).not.toBeTruthy()
  })

  it('shows "Completed By: You" as fixed text, never an editable field', async () => {
    await openSlotRecordScheduledFor(getTodayString(), TEST_USER)
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))

    await screen.findByLabelText(translations.en.vaxCompletedDateLabel)
    expect(screen.getByText(translations.en.vaxCompletedByValue)).toBeTruthy()
    // Never rendered as a labeled input — just a static label/value row.
    expect(screen.queryByLabelText(translations.en.vaxCompletedByLabel)).not.toBeTruthy()
  })

  it('submits the authenticated user\'s own name as completedBy, regardless of what is displayed', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-11', sowId: 's2', breedingId: null, name: 'Dewormer', completed: true, isAdHoc: true, timingKey: null }),
    )
    await openSlotRecordScheduledFor(getTodayString(), TEST_USER)
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Dewormer' } })
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxStatusCompleted }))
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ completedBy: 'Maria Santos' }),
      ),
    )
  })

  it('submits the current session user as completedBy when editing an already-completed record, overwriting who originally completed it', async () => {
    const record = vaxRecord({
      id: 'v1',
      name: 'PRRS Vaccine',
      completed: true,
      scheduledDate: '2026-04-25',
      completedDate: '2026-04-25',
      completedBy: 'Juan',
    })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])
    vi.mocked(vaxApi.vaccinationRecordApi.update).mockResolvedValue(record)

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1', TEST_USER)
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.edit }))

    await screen.findByLabelText(translations.en.vaxCompletedDateLabel)
    expect(screen.getByText(translations.en.vaxCompletedByValue)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.update).toHaveBeenCalledWith(
        'v1',
        expect.objectContaining({ completedBy: 'Maria Santos' }),
      ),
    )
  })
})

describe('VaccinationTab — one layout: Before Farrowing · After Farrowing · Piglets', () => {
  // One section is shown at a time: pick it on the filter first if needed.
  const section = (key: string) => {
    if (!screen.queryByTestId(`vax-section-${key}`)) fireEvent.click(screen.getByTestId(`vax-filter-${key}`))
    return screen.getByTestId(`vax-section-${key}`)
  }
  const filterOrder = () =>
    [...screen.getByTestId('vax-section-filter').querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))
  const shownSections = () =>
    [...screen.getByTestId('vax-sections').querySelectorAll('section')].map((el) => el.getAttribute('data-testid'))
  const badge = (key: string) => within(section(key)).getByTestId(`vax-section-${key}-badge`).textContent
  const addsIn = (key: string) => within(section(key)).queryAllByRole('button', { name: translations.en.vaxAddShort })
  const GESTATION_RECS = RECOMMENDED_SOW_SCHEDULE.filter((i) => SOW_GESTATION_COLS.some((c) => c.key === i.timingKey))
  const AFTER_RECS = RECOMMENDED_SOW_SCHEDULE.filter((i) => SOW_AFTER_COLS.some((c) => c.key === i.timingKey))

  it('In Gestation: After Farrowing and Piglets have their own Other care — a note until she farrows, no button', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    // Before Farrowing: its own list, with the button.
    expect(within(section('before')).getByTestId('vax-record-given-before')).toBeTruthy()
    for (const key of ['after', 'piglets']) {
      const other = within(section(key)).getByTestId(`vax-other-care-${key}`)
      expect(within(other).getByText(translations.en.careOtherAfterFarrowing)).toBeTruthy()
      expect(within(other).queryByTestId(`vax-record-given-${key}`)).toBeNull()
    }
  })

  it('In Gestation: a filter of the same three sections — opens on Before Farrowing (Now); the others wait for farrowing', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    expect(filterOrder()).toEqual(['vax-filter-before', 'vax-filter-after', 'vax-filter-piglets'])
    // One section at a time, starting with the one that matters now.
    expect(shownSections()).toEqual(['vax-section-before'])
    expect(screen.getByTestId('vax-filter-before').getAttribute('aria-pressed')).toBe('true')
    expect(within(screen.getByTestId('vax-filter-before')).getByText(translations.en.vaxSectionNow)).toBeTruthy()
    expect(badge('before')).toBe(translations.en.vaxSectionNow)
    expect(badge('after')).toBe(translations.en.vaxDateAfterFarrowing)
    expect(badge('piglets')).toBe(translations.en.vaxDateAfterFarrowing)
    expect(screen.getByTestId('vax-stage-gestation')).toBeTruthy()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(screen.queryByText(translations.en.vaxGestationHistoryLabel)).toBeNull()

    // Before Farrowing: real dates; Farrowing Day waits for the actual day.
    expect(within(section('before')).getByText('Mar 28, 2026')).toBeTruthy()
    expect(within(section('before')).getByText(translations.en.vaxWhenSheFarrows)).toBeTruthy()
    expect(addsIn('before')).toHaveLength(6)
    // After Farrowing + Piglets: plannable, but no dates yet.
    expect(addsIn('after')).toHaveLength(5)
    expect(addsIn('piglets')).toHaveLength(10)
    // Piglets' Birth column is the farrowing day itself: it waits too.
    expect(within(section('piglets')).getByText(translations.en.vaxWhenSheFarrows)).toBeTruthy()
  })

  it('In Gestation: a piglet plan is saved on this cycle WITHOUT a date', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'pg', type: 'piglet', timingKey: 'd3', scheduledDate: null, name: 'Iron Injection' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(addsIn('piglets')[1]) // Day 3
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Iron Injection' } })
    expect(screen.getByTestId('vax-date-after-farrowing').textContent).toContain(
      translations.en.vaxDateAfterFarrowingNote.replace('{day}', '3'),
    )
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'piglet', breedingId: 'b1', timingKey: 'd3', scheduledDate: undefined, isAdHoc: false }),
      ),
    )
  })

  it('In Gestation: plans that wait for farrowing say so, and Mark Done waits too', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'ab', name: 'Antibiotic Injection', timingKey: 'farrowing', scheduledDate: null }),
      vaxRecord({ id: 'pg', type: 'piglet', name: 'Iron Injection', timingKey: 'd3', scheduledDate: null }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    for (const [name, key] of [
      ['Antibiotic Injection', 'before'],
      ['Iron Injection', 'piglets'],
    ]) {
      const card = within(section(key)).getByText(name).closest('[role="button"]') as HTMLElement
      expect(within(card).getByText(translations.en.vaxDateAfterFarrowing)).toBeTruthy()
      fireEvent.click(card)
      expect((within(card).getByTestId('vax-mark-done') as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('In Gestation, past the expected date: Farrowing Day shows how many days overdue', async () => {
    freezeToday('2026-04-28')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    expect(
      within(section('before')).getByText(
        translations.en.vaxExpectedOverdueLabel.replace('{date}', 'Apr 25, 2026').replace('{n}', '3'),
      ),
    ).toBeTruthy()
  })

  it('Lactating: opens on After Farrowing (Now); Piglets is Now too; Before Farrowing is Done ("1 done · 1 missed"), view only', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'bf1', sowId: 's3', breedingId: 'b2', timingKey: '2w-bf', name: 'E. coli Vaccine', completed: true }),
      vaxRecord({ id: 'bf2', sowId: 's3', breedingId: 'b2', timingKey: '7d-bf', name: 'Dewormer' }),
      vaxRecord({ id: 'af1', sowId: 's3', breedingId: 'b2', timingKey: '1w-af', name: 'Vitamin Shot' }),
    ])
    renderTab([SOW_FARROWED], [BREEDING_LACTATING], 's3')
    await screen.findByTestId('vax-sections')
    expect(screen.getByTestId('vax-stage-lactating')).toBeTruthy()
    expect(shownSections()).toEqual(['vax-section-after'])
    expect(badge('after')).toBe(translations.en.vaxSectionNow)
    expect(screen.getByText('Vitamin Shot')).toBeTruthy()
    expect(screen.queryByText('E. coli Vaccine')).toBeNull()
    expect(addsIn('after').length).toBeGreaterThan(0)
    // Filter: Before Farrowing shows its 1 open plan; Now on the others.
    expect(within(screen.getByTestId('vax-filter-before')).getByText('1')).toBeTruthy()
    expect(within(screen.getByTestId('vax-filter-piglets')).getByText(translations.en.vaxSectionNow)).toBeTruthy()
    expect(badge('piglets')).toBe(translations.en.vaxSectionNow)
    expect(addsIn('piglets').length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(screen.queryByText(/Read-only/)).toBeNull()

    // Before Farrowing: Done, the plan she never reached is "Missed", view only.
    expect(badge('before')).toBe(translations.en.vaxSectionDone)
    expect(within(section('before')).getByText('1 done · 1 missed')).toBeTruthy()
    expect(within(section('before')).getByText('E. coli Vaccine')).toBeTruthy()
    const card = within(section('before')).getByText('Dewormer').closest('[role="button"]') as HTMLElement
    expect(within(card).getByText(translations.en.vaxMissedStatus)).toBeTruthy()
    expect(addsIn('before')).toHaveLength(0)
  })

  it('past weaning: view only — the same three sections with counts; opens on the one with records', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'pv', sowId: 's3', breedingId: 'b2', type: 'piglet', timingKey: 'birth', name: 'Iron Injection' }),
    ])
    renderTab([SOW_FARROWED], [BREEDING_FARROWED], 's3')
    await screen.findByTestId('vax-sections')
    expect(screen.getByTestId('vax-view-only-note')).toBeTruthy()
    expect(filterOrder()).toEqual(['vax-filter-before', 'vax-filter-after', 'vax-filter-piglets'])
    expect(screen.getByTestId('vax-filter-piglets').textContent).toContain('1')
    // Opens on Piglets — the only section with records.
    expect(shownSections()).toEqual(['vax-section-piglets'])
    expect(badge('piglets')).toBe(translations.en.vaxViewOnlyTag)
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
    // An empty section says so instead of showing an empty grid.
    fireEvent.click(screen.getByTestId('vax-filter-before'))
    expect(screen.getByTestId('vax-section-empty-before').textContent).toBe(
      formatTranslation(translations.en.vaxSectionNothingRecorded, { section: translations.en.beforeFarrowingPhase }),
    )
    fireEvent.click(screen.getByTestId('vax-filter-piglets'))
    const card = within(section('piglets')).getByText('Iron Injection').closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    expect(within(card).queryByRole('button', { name: translations.en.markDone })).toBeNull()
  })

  it('bred but not confirmed: with no records, the awaiting notice instead of sections — said once', async () => {
    const pending: Breeding = { ...BREEDING_ACTIVE, pregnancyStatus: 'pending' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [pending], 's1')
    expect((await screen.findByTestId('vax-awaiting-confirmation')).textContent).toContain(
      translations.en.vaxAwaitingConfirmationNote,
    )
    expect(screen.queryByTestId('vax-view-only-note')).toBeNull()
    expect(screen.queryByTestId('vax-sections')).toBeNull()
  })

  it('the cycle row opens a past cycle view only (with the way back), in the same three sections', async () => {
    const past: Breeding = { ...BREEDING_FARROWED, id: 'b0', sowId: 's1', sowNumber: 'S-001' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'old', breedingId: 'b0', timingKey: '1w-af', name: 'Old Vitamin', completed: true }),
    ])
    freezeToday('2026-03-01')
    renderTab([SOW_WITH_CYCLE], [past, BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-stage-gestation')
    expect(screen.getByTestId('vax-cycle-current').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByTestId('vax-cycle-b0'))
    expect((await screen.findByTestId('vax-past-cycle-strip')).textContent).toContain('Cycle #1')
    // The sow picker stays.
    expect(screen.getByTestId('vax-sow-picker')).toBeTruthy()
    // Opens on After Farrowing — where this cycle's records are.
    expect(shownSections()).toEqual(['vax-section-after'])
    expect(badge('after')).toBe(translations.en.vaxViewOnlyTag)
    expect(within(section('after')).getByText('Old Vitamin')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
    fireEvent.click(screen.getByTestId('vax-back-to-current'))
    expect(await screen.findByTestId('vax-stage-gestation')).toBeTruthy()
    expect(screen.queryByTestId('vax-past-cycle-strip')).toBeNull()
  })

  it('a past cycle with nothing recorded: one message instead of empty sections', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_FARROWED], [BREEDING_FARROWED], 's3')
    const empty = await screen.findByTestId('vax-history-empty')
    expect(empty.textContent).toContain(translations.en.vaxCycleNothingRecorded.split('{n}')[0])
    expect(screen.queryByTestId('vax-sections')).toBeNull()
  })

  it('Recommended is per section: viewing lists only that section, nothing is created until applied', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    const view = within(section('before')).getByRole('button', {
      name: translations.en.vaxRecommendedCount.replace('{n}', String(GESTATION_RECS.length)),
    })
    fireEvent.click(view)
    const modal = (await screen.findByText(GESTATION_RECS[0].name)).closest('[role="dialog"]') as HTMLElement
    expect(within(modal).queryByText(translations.en.afterFarrowingPhase)).toBeNull()
    expect(vaxApi.vaccinationRecordApi.create).not.toHaveBeenCalled()
  })

  it('Apply all (Before Farrowing) asks first, then creates that section\'s suggestions as Planned, with dates', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({ id: `n-${input.timingKey}-${input.name}`, name: input.name, timingKey: input.timingKey ?? null, scheduledDate: input.scheduledDate ?? null, type: input.type }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(within(section('before')).getByRole('button', { name: translations.en.vaxApplyAll }))
    expect(await screen.findByText(translations.en.vaxApplyScheduleConfirmTitle)).toBeTruthy()
    expect(vaxApi.vaccinationRecordApi.create).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyScheduleButton }))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(GESTATION_RECS.length))
    for (const [input] of vi.mocked(vaxApi.vaccinationRecordApi.create).mock.calls) {
      expect(input.isAdHoc).toBe(false)
      expect(input.type).toBe('sow')
      if (input.timingKey === 'farrowing') expect(input.scheduledDate).toBeUndefined()
      else expect(input.scheduledDate).toBeTruthy()
    }
    // Everything applied: that section's Apply all is gone (no duplicates).
    await waitFor(() =>
      expect(within(section('before')).queryByRole('button', { name: translations.en.vaxApplyAll })).toBeNull(),
    )
  })

  it('Apply all in gestation (After Farrowing / Piglets): created without dates', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({ id: `n-${input.timingKey}-${input.name}`, name: input.name, timingKey: input.timingKey ?? null, scheduledDate: null, type: input.type }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(within(section('after')).getByRole('button', { name: translations.en.vaxApplyAll }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(AFTER_RECS.length))
    fireEvent.click(within(section('piglets')).getByRole('button', { name: translations.en.vaxApplyAll }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(AFTER_RECS.length + RECOMMENDED_PIGLET_SCHEDULE.length),
    )
    for (const [input] of vi.mocked(vaxApi.vaccinationRecordApi.create).mock.calls) {
      expect(input.scheduledDate).toBeUndefined()
    }
  })

  it('a recommendation row\'s own "+ Add" pre-fills the form and creates it Planned', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    const first = GESTATION_RECS[0]
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'n1', name: first.name, category: first.category, timingKey: first.timingKey, scheduledDate: '2026-03-30' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(
      within(section('before')).getByRole('button', {
        name: translations.en.vaxRecommendedCount.replace('{n}', String(GESTATION_RECS.length)),
      }),
    )
    const modal = (await screen.findByText(first.name)).closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(modal).getAllByRole('button', { name: translations.en.vaxAddShort })[0])
    expect(((await screen.findByLabelText(/Name/i)) as HTMLInputElement).value).toBe(first.name)
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: first.name, timingKey: first.timingKey, isAdHoc: false }),
      ),
    )
    expect(await screen.findByText(first.name)).toBeTruthy()
  })

  it('Recommended "+ Add" for After Farrowing in gestation saves it WITHOUT a date (no server refusal)', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    const first = AFTER_RECS[0]
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'n1', name: first.name, category: first.category, timingKey: first.timingKey, scheduledDate: null }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(
      within(section('after')).getByRole('button', {
        name: translations.en.vaxRecommendedCount.replace('{n}', String(AFTER_RECS.length)),
      }),
    )
    const modal = (await screen.findByText(first.name)).closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(modal).getAllByRole('button', { name: translations.en.vaxAddShort })[0])
    fireEvent.click(await screen.findByRole('button', { name: translations.en.save }))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(1))
    const [input] = vi.mocked(vaxApi.vaccinationRecordApi.create).mock.calls[0]
    expect(input).toMatchObject({ timingKey: first.timingKey, isAdHoc: false })
    expect(input.scheduledDate).toBeUndefined()
  })

  it('passed recommendations stay listed, only to "Record done"; Apply all skips them', async () => {
    // 9 days before farrowing: 4 / 3 / 2 weeks before have passed.
    freezeToday('2026-04-16')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    const passedKeys = ['4w-bf', '3w-bf', '2w-bf']
    const passed = GESTATION_RECS.filter((i) => passedKeys.includes(i.timingKey))
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({
        id: `n-${input.timingKey}-${input.name}`,
        name: input.name,
        timingKey: input.timingKey ?? null,
        scheduledDate: input.scheduledDate ?? null,
        completed: Boolean(input.isAdHoc),
      }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-sections')
    fireEvent.click(
      within(section('before')).getByRole('button', {
        name: translations.en.vaxRecommendedCount.replace('{n}', String(GESTATION_RECS.length)),
      }),
    )
    const passedGroup = await screen.findByTestId('vax-recommended-passed')
    expect(within(passedGroup).getAllByRole('button', { name: translations.en.vaxRecordDoneShort })).toHaveLength(
      passed.length,
    )
    expect(within(passedGroup).queryByRole('button', { name: translations.en.vaxAddShort })).toBeNull()

    // "Record done" opens the form already set to Completed.
    fireEvent.click(within(passedGroup).getAllByRole('button', { name: translations.en.vaxRecordDoneShort })[0])
    expect(await screen.findByText(translations.en.vaxPlanningClosedNote)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ timingKey: passed[0].timingKey, isAdHoc: true }),
      ),
    )

    // Apply all only plans what's still open.
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockClear()
    fireEvent.click(within(section('before')).getByRole('button', { name: translations.en.vaxApplyAll }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(GESTATION_RECS.length - passed.length),
    )
    for (const [input] of vi.mocked(vaxApi.vaccinationRecordApi.create).mock.calls) {
      expect(passedKeys).not.toContain(input.timingKey)
    }
  })
})

describe('VaccinationTab — cycle order', () => {
  it('numbers cycles by when they were entered (same as Sow Details) and lists them newest first, even with the same breeding date', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    const cycle = (id: string, breedingDate: string, createdAt: string): Breeding => ({
      ...BREEDING_FARROWED,
      id,
      breedingDate,
      createdAt,
    })
    // Entered in this order; #1 and #2 share a breeding date.
    const breedings = [
      cycle('c3', '2025-11-01', '2025-11-02T00:00:00.000Z'),
      cycle('c2', '2025-05-22', '2025-05-23T00:00:00.000Z'),
      cycle('c1', '2025-05-22', '2025-05-22T00:00:00.000Z'),
    ]
    renderTab([SOW_FARROWED], breedings, 's3')
    await screen.findByTestId('vax-cycle-row')
    const labels = screen
      .getAllByText(/^Cycle #\d+/)
      .map((el) => el.textContent?.match(/#(\d+)/)?.[1])
    expect(labels).toEqual(['3', '2', '1'])
  })
})

describe('VaccinationTab — Select Sow order: the sow that needs you soonest first', () => {
  const gestating = (id: string, tagId: string, bredDaysAgo: number): { sow: Sow; breeding: Breeding } => ({
    sow: { ...SOW_WITH_CYCLE, id, tagId },
    breeding: {
      ...BREEDING_ACTIVE,
      id: `b-${id}`,
      sowId: id,
      sowNumber: tagId,
      breedingDate: addDaysToDate(getTodayString(), -bredDaysAgo),
      expectedFarrowingDate: addDaysToDate(getTodayString(), 114 - bredDaysAgo),
    },
  })

  it('overdue care first, then the nearest to farrowing; the page opens on the top sow', async () => {
    const a = gestating('sa', 'A-AAA', 10)
    const b = gestating('sb', 'B-BBB', 60) // nearest to farrowing
    const c = gestating('sc', 'C-CCC', 30) // has overdue care
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'late', sowId: 'sc', breedingId: 'b-sc', completed: false, scheduledDate: addDaysToDate(getTodayString(), -2) }),
    ])
    renderTab([a.sow, b.sow, c.sow], [a.breeding, b.breeding, c.breeding])
    await waitFor(() => expect(picker().value).toBe('sc'))
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    const ids = screen.getAllByRole('option').map((o) => o.getAttribute('data-testid')!.replace('vax-sow-option-', ''))
    expect(ids).toEqual(['sc', 'sb', 'sa'])
    expect(screen.getByTestId('vax-sow-option-sc').textContent).toContain('1 overdue')
  })

  it('nothing due on the farm: no red / amber counts', async () => {
    const a = gestating('sa', 'A-AAA', 10)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([a.sow], [a.breeding])
    await screen.findByTestId('vax-stage-gestation')
    expect(screen.queryByTestId('vax-status-active-overdue')).toBeNull()
    expect(screen.queryByTestId('vax-status-active-due')).toBeNull()
  })

  it('focused (from her Sows in Gestation card): just her — no group tabs, no Select Sow', async () => {
    const a = gestating('sa', 'A-AAA', 10)
    const b = gestating('sb', 'B-BBB', 60)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([a.sow, b.sow], [a.breeding, b.breeding], 'sa', null, true)
    expect((await screen.findByTestId('vax-focused-sow')).textContent).toContain('A-AAA')
    expect(screen.queryByTestId('vax-sow-picker')).toBeNull()
    expect(screen.queryByTestId('vax-status-active')).toBeNull()
    // In gestation: Before Farrowing first.
    expect(await screen.findByTestId('vax-stage-gestation')).toBeTruthy()
  })

  it('a sow asked for (initialSowId) is never replaced by the top one', async () => {
    const a = gestating('sa', 'A-AAA', 10)
    const b = gestating('sb', 'B-BBB', 60)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([a.sow, b.sow], [a.breeding, b.breeding], 'sa')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await screen.findByTestId('vax-stage-gestation')
    expect(picker().value).toBe('sa')
  })

  // A: overdue, C: due this week, B: nothing due.
  const farm = () => {
    const a = gestating('sa', 'A-AAA', 10)
    const b = gestating('sb', 'B-BBB', 60)
    const c = gestating('sc', 'C-CCC', 30)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'late', sowId: 'sa', breedingId: 'b-sa', completed: false, scheduledDate: addDaysToDate(getTodayString(), -3) }),
      vaxRecord({ id: 'soon', sowId: 'sc', breedingId: 'b-sc', completed: false, scheduledDate: addDaysToDate(getTodayString(), 2) }),
    ])
    return renderTab([a.sow, b.sow, c.sow], [a.breeding, b.breeding, c.breeding])
  }
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(translations.en[key], values) : translations.en[key]
  const pickSow = (id: string) => {
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    fireEvent.click(screen.getByTestId(`vax-sow-option-${id}`))
  }

  it('red / amber counts on the tab (no separate care box — Select Sow already says who)', async () => {
    farm()
    await waitFor(() => expect(picker().value).toBe('sa'))
    expect(screen.getByTestId('vax-status-active-overdue').textContent).toBe('1')
    expect(screen.getByTestId('vax-status-active-due').textContent).toBe('1')
    expect(screen.queryByTestId('vax-care-due')).toBeNull()
    // Who needs care: Select Sow, most urgent first, with her own counts.
    fireEvent.click(screen.getByTestId('vax-sow-picker'))
    expect(screen.getByTestId('vax-sow-option-sc').textContent).toContain(t('vaxDueWeekCount', { n: 1 }))
  })

  it('nothing due for her: one click to the next sow that needs you', async () => {
    farm()
    await waitFor(() => expect(picker().value).toBe('sa'))
    // The top sow has care due: no hint.
    expect(screen.queryByTestId('vax-next-sow')).toBeNull()
    pickSow('sb')
    const hint = await screen.findByTestId('vax-next-sow')
    expect(hint.textContent).toContain('A-AAA')
    fireEvent.click(within(hint).getByRole('button'))
    await waitFor(() => expect(picker().value).toBe('sa'))
  })

  it('opens again on the sow you were on this session (not the top one)', async () => {
    const first = farm()
    await waitFor(() => expect(picker().value).toBe('sa'))
    pickSow('sb')
    await waitFor(() => expect(picker().value).toBe('sb'))
    first.unmount()
    farm()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    await screen.findByTestId('vax-stage-gestation')
    expect(picker().value).toBe('sb')
  })
})

describe('VaccinationTab — an ended cycle and her last litter', () => {
  const today = () => getTodayString()
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(translations.en[key], values) : translations.en[key]

  it("an ended cycle's open plan: grey \"Not done · cycle ended\", with Record as done (asks the date)", async () => {
    const oldLitter: Breeding = { ...BREEDING_FARROWED, farrowingDate: addDaysToDate(today(), -60), expectedFarrowingDate: addDaysToDate(today(), -60) }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'left', sowId: 's3', breedingId: 'b2', type: 'piglet', timingKey: 'd3', name: 'Iron Injection', scheduledDate: addDaysToDate(today(), -57) }),
    ])
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue(
      vaxRecord({ id: 'left', sowId: 's3', breedingId: 'b2', type: 'piglet', timingKey: 'd3', name: 'Iron Injection', completed: true }),
    )
    renderTab([SOW_FARROWED], [oldLitter], 's3')
    // No overdue badge for leftovers you can't do any more.
    await screen.findByTestId('vax-sow-picker')
    await waitFor(() => expect(screen.getByText('Iron Injection')).toBeTruthy())
    expect(screen.getByTestId('vax-sow-picker').textContent).not.toContain('overdue')
    expect(screen.getByText(translations.en.vaxNotDoneCycleEnded)).toBeTruthy()

    fireEvent.click(screen.getByText('Iron Injection'))
    fireEvent.click(screen.getByTestId('vax-record-done'))
    await screen.findByText(translations.en.vaxRecordAsDoneHint)
    fireEvent.click(screen.getAllByRole('button', { name: translations.en.vaxRecordAsDone }).pop()!)
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('left', { completedDate: addDaysToDate(today(), -57) }),
    )
  })

  it('bred again while her piglets still nurse: their care stays open until weaning', async () => {
    const litter: Breeding = { ...BREEDING_FARROWED, sowId: 's1', sowNumber: 'S-001', farrowingDate: addDaysToDate(today(), -20), expectedFarrowingDate: addDaysToDate(today(), -20) }
    const rebred: Breeding = { ...BREEDING_ACTIVE, breedingDate: addDaysToDate(today(), -2), expectedFarrowingDate: addDaysToDate(today(), 112), pregnancyStatus: 'pending' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'pig', sowId: 's1', breedingId: 'b2', type: 'piglet', timingKey: 'd21', name: 'PRRS Vaccine', scheduledDate: addDaysToDate(today(), 1) }),
    ])
    renderTab([SOW_WITH_CYCLE], [litter, rebred], 's1')
    // Her litter still nurses: she's with In Gestation & After Farrowing
    // (its due care counted on that tab).
    expect((await screen.findByTestId('vax-status-active-due')).textContent).toBe('1')
    // On her current cycle: a hint that the litter's care is still open.
    fireEvent.click(await screen.findByTestId('vax-open-litter-cycle'))
    expect((await screen.findByTestId('vax-past-cycle-strip')).textContent).toContain('weaning')
    // The piglet card can be marked done here.
    fireEvent.click(screen.getByText('PRRS Vaccine'))
    expect(screen.getByTestId('vax-mark-done')).toBeTruthy()
    // And it counts on the picker (due this week).
    expect(screen.getByTestId('vax-sow-picker').textContent).toContain('1 due this week')
    // Not "Open": her piglets still nurse.
    expect(screen.getByTestId('vax-sow-picker').textContent).toContain(translations.en.vaxPigletsNursing)
  })

  it('Weaning: Mark done opens her litter window (Weaned picked) — how many is asked, and it saves her litter', async () => {
    const litter: Breeding = { ...BREEDING_FARROWED, sowId: 's1', sowNumber: 'S-001', farrowingDate: addDaysToDate(today(), -24), expectedFarrowingDate: addDaysToDate(today(), -24), bornAlive: 9 }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'wean', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '30d-af', category: 'practice', name: 'Weaning', scheduledDate: addDaysToDate(today(), 6) }),
    ])
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue(
      vaxRecord({ id: 'wean', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '30d-af', category: 'practice', name: 'Weaning', completed: true }),
    )
    renderTab([SOW_WITH_CYCLE], [litter], 's1')
    // Her Weaning card (the name also shows elsewhere, e.g. in the stage line).
    fireEvent.click((await screen.findAllByText('Weaning')).pop()!)
    // Planned automatically, and locked like the pen plans (no Edit / Delete).
    expect(screen.getByTestId('vax-record-added-by').textContent).toBe(t('careAddedAuto'))
    expect(screen.getByTestId('vax-record-locked').textContent).toContain(t('weaningLocked'))
    expect(screen.queryByRole('button', { name: new RegExp(`^${t('delete')}$`) })).toBeNull()
    vi.mocked(breedingsApi.breedingApi.wean).mockResolvedValue({ ...litter, weanedOn: today(), litterEndReason: 'weaned' })
    fireEvent.click(screen.getByTestId('vax-mark-done'))
    // The same window as her After Farrowing card, Weaned already picked.
    expect(await screen.findByText(t('litterEndTitle', { sow: 'S-001' }))).toBeTruthy()
    expect(screen.getByTestId(`after-farrowing-reason-${litter.id}-weaned`).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(screen.getByTestId(`after-farrowing-count-${litter.id}`), { target: { value: '8' } })
    fireEvent.click(screen.getByTestId(`after-farrowing-wean-save-${litter.id}`))
    await waitFor(() =>
      expect(breedingsApi.breedingApi.wean).toHaveBeenCalledWith(
        litter.id,
        expect.objectContaining({ weanedOn: today(), reason: 'weaned', weanedCount: 8 }),
      ),
    )
    expect(vaxApi.vaccinationRecordApi.complete).not.toHaveBeenCalled()
  })

  it("bred again while nursing: her litter's care (hers and the piglets') is listed on her current cycle, Flushing not needed", async () => {
    const litter: Breeding = { ...BREEDING_FARROWED, sowId: 's1', sowNumber: 'S-001', farrowingDate: addDaysToDate(today(), -20), expectedFarrowingDate: addDaysToDate(today(), -20) }
    const rebred: Breeding = { ...BREEDING_ACTIVE, breedingDate: addDaysToDate(today(), -2), expectedFarrowingDate: addDaysToDate(today(), 112), pregnancyStatus: 'pending' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'own', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '2w-af', name: 'Deworming', scheduledDate: addDaysToDate(today(), -6) }),
      vaxRecord({ id: 'pig', sowId: 's1', breedingId: 'b2', type: 'piglet', timingKey: 'd21', name: 'PRRS Vaccine', scheduledDate: addDaysToDate(today(), 1) }),
      vaxRecord({ id: 'wean', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '30d-af', category: 'practice', name: 'Weaning', scheduledDate: addDaysToDate(today(), 10) }),
      vaxRecord({ id: 'flush', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '35d-af', category: 'practice', name: 'Flushing', scheduledDate: addDaysToDate(today(), 13) }),
    ])
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue(
      vaxRecord({ id: 'own', sowId: 's1', breedingId: 'b2', type: 'sow', timingKey: '2w-af', name: 'Deworming', completed: true }),
    )
    renderTab([SOW_WITH_CYCLE], [litter, rebred], 's1')
    const list = await screen.findByTestId('vax-litter-open-strip')
    // One weaning date: her Weaning task's.
    expect(list.textContent).toContain(t('vaxLitterStillOpen', { date: formatDate(addDaysToDate(today(), 10)) }))
    expect(within(list).getByTestId('vax-litter-row-own')).toBeTruthy()
    expect(within(list).getByTestId('vax-litter-row-pig')).toBeTruthy()
    expect(within(list).getByTestId('vax-litter-not-needed-flush').textContent).toContain(t('vaxNotNeededAlreadyBred'))
    // Her own after-farrowing care: Mark done right here.
    fireEvent.click(within(screen.getByTestId('vax-litter-row-own')).getByTestId('vax-litter-done'))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('own'))
    // Select Sow says both: nursing and bred again.
    expect(screen.getByTestId('vax-sow-picker').textContent).toContain(t('vaxBredAgainOn', { date: formatDate(rebred.breedingDate) }))
  })
})
