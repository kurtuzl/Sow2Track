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
import type { Breeding, Sow, VaccinationRecord } from '../../../lib/types'
import { formatDate, getTodayString } from '../../../lib/dates'
import { addDaysToDate, SOW_AFTER_COLS } from '../../../lib/vaccinationTimeline'
import { RECOMMENDED_SOW_SCHEDULE, RECOMMENDED_PIGLET_SCHEDULE } from '../../../lib/vaccinationRecommendations'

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

/** Lactating, litter born today — every piglet window is still plannable. */
const BORN_TODAY: Breeding = {
  ...BREEDING_LACTATING,
  breedingDate: addDaysToDate(getTodayString(), -114),
  expectedFarrowingDate: getTodayString(),
  farrowingDate: getTodayString(),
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
}

function renderTab(
  sows: Sow[],
  breedings: Breeding[],
  initialSowId?: string,
  authUser: AuthContextValue['user'] = null,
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
        <VaccinationTab sows={sows} breedings={breedings} initialSowId={initialSowId} />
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

describe('VaccinationTab — Sow/Piglet toggle (icons + label)', () => {
  it('a lactating sow gets "Sow · After Farrowing" / "Piglets" tabs with their icons and counts', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_FARROWED], [BREEDING_LACTATING], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const sowsTab = screen.getByTestId('vax-sows-tab')
    expect(sowsTab.getAttribute('role')).toBe('tab')
    expect(sowsTab.getAttribute('aria-selected')).toBe('true')
    expect(sowsTab.textContent).toContain(translations.en.vaxSowAfterFarrowingTab)
    expect(sowsTab.querySelector('.lucide-activity')).toBeTruthy()
    const pigletsTab = screen.getByTestId('vax-piglets-button')
    expect(pigletsTab.textContent).toContain(translations.en.vaxPigletViewLabel)
    expect(pigletsTab.querySelector('.lucide-piggy-bank')).toBeTruthy()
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

    const select = screen.getByLabelText(translations.en.vaxSelectSowLabel) as HTMLSelectElement
    expect(select.value).toBe('s1')
  })

  it('falls back to the first sow when no sow has an active cycle', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE, SOW_FARROWED], [BREEDING_FARROWED])
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = screen.getByLabelText(translations.en.vaxSelectSowLabel) as HTMLSelectElement
    // SOW_FARROWED ("S-003") sorts after SOW_NO_CYCLE ("S-002") — neither has
    // an active cycle (BREEDING_FARROWED is completed), so the first sow in
    // the (unchanged) alphabetical list wins.
    expect(select.value).toBe('s2')
  })

  it('never overrides an explicit initialSowId, even when a different sow has an active cycle', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE, SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = screen.getByLabelText(translations.en.vaxSelectSowLabel) as HTMLSelectElement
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
    expect(within(card).getByText('04/20/2026')).toBeTruthy()
    expect(within(card).getByText('Kurt Uzl • Owner')).toBeTruthy()
    expect(card.querySelector('.lucide-circle-check')).toBeTruthy()
  })
})

describe('VaccinationTab — sow with a breeding cycle', () => {
  it('In Gestation: one stage header, Before Farrowing dated, After Farrowing planned without dates — no history card', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ id: 'v1' })])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    // Stage header (gestation day, expected farrowing) + its note.
    expect(await screen.findByTestId('vax-stage-gestation')).toBeTruthy()
    expect(screen.getByText(translations.en.vaxExpFarrowingLabel)).toBeTruthy()
    expect(screen.getByTestId('vax-gestation-note')).toBeTruthy()
    // A single relevant cycle: no Gestation History card.
    expect(screen.queryByText(translations.en.vaxGestationHistoryLabel)).not.toBeTruthy()
    // Before Farrowing + Farrowing Day timeline, with real dates.
    expect(screen.getAllByText(translations.en.vaxLegendLabel).length).toBe(2)
    expect(screen.getAllByText(new RegExp(translations.en.beforeFarrowingPhase)).length).toBeGreaterThan(0)
    // After Farrowing is there too, but its dates wait for the actual farrowing day.
    const after = screen.getByTestId('vax-after-farrowing-pending')
    expect(within(after).getByText(translations.en.vaxAfterFarrowingPendingHint)).toBeTruthy()
    expect(within(after).getByText('30 Days')).toBeTruthy()
    expect(within(after).getAllByText(translations.en.vaxDateAfterFarrowing).length).toBe(5)
    expect(within(after).getAllByRole('button', { name: translations.en.vaxAddShort }).length).toBe(5)
    expect(screen.getByText('PRRS Vaccine')).toBeTruthy()
    expect(screen.queryByText(translations.en.vaxNoBreedingCycleNotice)).not.toBeTruthy()
  })

  it('does not render an untimed (no timingKey) record anywhere in the timeline grid', async () => {
    // "Other Records" was removed: a cycle-linked sow/piglet can only ever
    // create a slot-linked record now, so an untimed record (e.g. one left
    // over from before that removal) simply has no column to land in.
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', name: 'Loose Practice', timingKey: null }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    expect(screen.queryByText('Loose Practice')).not.toBeTruthy()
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

  it('enables the Piglet toggle once the sow has a completed, farrowed breeding, and shows the Litter Info panel', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_FARROWED], [BREEDING_FARROWED], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const pigletButton = screen.getByTestId('vax-piglets-button')
    expect((pigletButton as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(pigletButton)

    expect(await screen.findByText(translations.en.vaxFarrowingDateLabel)).toBeTruthy()
    // "Birth" (translations.en.pigletBirthPhase) legitimately appears twice
    // — the phase band header AND the "birth" column's own label — so assert
    // on a phase band unique to the piglet timeline instead.
    expect(screen.getByText(translations.en.pigletEarlyPhase)).toBeTruthy()
  })
})

describe('VaccinationTab — Mark Done / Undo', () => {
  it('marks a planned record done, then reverts it with Undo', async () => {
    const planned = vaxRecord({ id: 'v1', name: 'PRRS Vaccine', completed: false })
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
    const dialog = confirmHeading.closest('div')!.parentElement as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: translations.en.delete }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.remove).toHaveBeenCalledWith('v1'))
    await waitFor(() => expect(screen.queryByText('PRRS Vaccine')).not.toBeTruthy())
  })

  it('shows a fixed, read-only date (no editable field) when editing a timeline-linked record', async () => {
    const record = vaxRecord({ id: 'v1', name: 'PRRS Vaccine', timingKey: 'farrowing', scheduledDate: '2026-04-25' })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([record])

    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    fireEvent.click(within(card).getByRole('button', { name: translations.en.edit }))

    await screen.findByLabelText(/Name/i)
    expect(screen.queryByLabelText(translations.en.scheduledDateLabel)).not.toBeTruthy()
    expect(screen.getByText('Farrowing Day')).toBeTruthy()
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

  const IN = translations.en.inGestationSectionTitle
  const NOT = translations.en.notInGestationSectionTitle
  const optionLabels = (select: HTMLSelectElement) =>
    Array.from(select.options).map((o) => o.textContent!.replace(/\s+/g, ' ').trim())
  const chip = (label: string, count: number) =>
    screen.getByRole('button', { name: `${label} (${count})` }) as HTMLButtonElement

  it('In Gestation / Lactating / Not in Gestation chips filter which sows Select Sow offers', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE, SOW_NO_CYCLE, SOW_FARROWED, SOW_PENDING], [BREEDING_ACTIVE, BREEDING_FARROWED, BREEDING_PENDING], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const select = screen.getByLabelText(translations.en.vaxSelectSowLabel) as HTMLSelectElement
    // Starts on the selected sow's own status.
    expect(chip(IN, 1).getAttribute('aria-pressed')).toBe('true')
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('false')
    // Farrowed back in January — long past weaning, so not Lactating.
    expect(chip(translations.en.lactatingSectionTitle, 0).disabled).toBe(true)
    expect(optionLabels(select)).toEqual(['S-001 · Yorkshire'])
    expect(select.value).toBe('s1')

    // Switching jumps to that group's first sow; options are tag · breed only.
    fireEvent.click(chip(NOT, 3))
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('true')
    // No cycle at all, farrowed/open, and bred-but-unconfirmed — alphabetical.
    expect(optionLabels(select)).toEqual(['S-002 · Landrace', 'S-003 · Duroc', 'S-005 · Landrace'])
    expect(select.value).toBe('s2')
    expect(screen.getByText(translations.en.vaxViewOnlyNote)).toBeTruthy()

    // Picking another sow inside the filter keeps the filter.
    fireEvent.change(select, { target: { value: 's3' } })
    expect(select.value).toBe('s3')
    expect(chip(NOT, 3).getAttribute('aria-pressed')).toBe('true')

    // And back again.
    fireEvent.click(chip(IN, 1))
    expect(select.value).toBe('s1')
    expect(screen.queryByText(translations.en.vaxViewOnlyNote)).not.toBeTruthy()
  })

  it('a lactating sow is in the Lactating section; her litter gets the Piglets button', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE, SOW_FARROWED], [BREEDING_ACTIVE, BREEDING_LACTATING], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    expect(chip(translations.en.lactatingSectionTitle, 1).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('vax-piglets-button')).toBeTruthy()
    expect(screen.getByTestId('vax-lactating-note').textContent).toContain(
      formatDate(addDaysToDate(BREEDING_LACTATING.farrowingDate!, 37)),
    )
  })

  it('disables a chip with no sows', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE], [], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(chip(IN, 0).disabled).toBe(true)
    expect(chip(NOT, 1).getAttribute('aria-pressed')).toBe('true')
  })

  it('a sow in gestation keeps the timeline "+ Add" actions and the Recommended Schedule', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(screen.getAllByRole('button', { name: translations.en.vaxAddShort }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })).toBeTruthy()
    expect(screen.queryByText(translations.en.vaxAddRequiresGestationNote)).not.toBeTruthy()
  })

  it('a bred-but-unconfirmed sow: records are view-only, with the awaiting-confirmation note', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v5', sowId: 's5', breedingId: 'b5', name: 'PRRS Vaccine' }),
    ])
    renderTab([SOW_PENDING], [BREEDING_PENDING], 's5')

    // Existing record is still shown, but nothing can be done to it.
    const card = (await screen.findByText('PRRS Vaccine')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    for (const name of [translations.en.markDone, translations.en.edit, translations.en.delete]) {
      expect(within(card).queryByRole('button', { name })).toBeNull()
    }

    expect(screen.getByText(translations.en.beforeFarrowingPhase)).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
    expect(screen.queryByText(translations.en.vaxRecommendedScheduleTitle)).not.toBeTruthy()
    expect(screen.getByText(translations.en.vaxAwaitingConfirmationNote)).toBeTruthy()
  })

  it('a bred-but-unconfirmed sow with no records shows the notice instead of an empty timeline', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_PENDING], [BREEDING_PENDING], 's5')
    expect(await screen.findByTestId('vax-awaiting-confirmation')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
  })

  it('a lactating sow can add after-farrowing sow records and litter records', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.useRealTimers()
    renderTab([SOW_FARROWED], [BORN_TODAY], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // Sows view: her lactating cycle is writable.
    expect((await screen.findAllByRole('button', { name: translations.en.vaxAddShort })).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByTestId('vax-piglets-button'))
    expect((await screen.findAllByRole('button', { name: translations.en.vaxAddShort })).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })).toBeTruthy()
  })

  it('past weaning (farrowed long ago): Sows and Piglets are view-only', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'pv', sowId: 's3', breedingId: 'b2', type: 'piglet', timingKey: 'birth', name: 'Iron Injection' }),
    ])
    renderTab([SOW_FARROWED], [BREEDING_FARROWED], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)

    fireEvent.click(screen.getByTestId('vax-piglets-button'))
    const card = (await screen.findByText('Iron Injection')).closest('[role="button"]') as HTMLElement
    fireEvent.click(card)
    expect(within(card).queryByRole('button', { name: translations.en.markDone })).toBeNull()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
    expect(screen.queryByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })).toBeNull()
  })
})

describe('VaccinationTab — stage layouts (Gestation / Lactating / view-only)', () => {
  it('Lactating: one header, After Farrowing only, and a collapsed view-only Before Farrowing summary', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'bf1', sowId: 's3', breedingId: 'b2', timingKey: '2w-bf', name: 'E. coli Vaccine', completed: true }),
      vaxRecord({ id: 'bf2', sowId: 's3', breedingId: 'b2', timingKey: '7d-bf', name: 'Dewormer' }),
      vaxRecord({ id: 'af1', sowId: 's3', breedingId: 'b2', timingKey: '1w-af', name: 'Vitamin Shot' }),
    ])
    renderTab([SOW_FARROWED], [BREEDING_LACTATING], 's3')

    const header = await screen.findByTestId('vax-stage-lactating')
    expect(within(header).getByText(translations.en.vaxLactationValueLabel.replace('{day}', '5').replace('{total}', '37'))).toBeTruthy()
    expect(within(header).getByTestId('vax-lactating-note')).toBeTruthy()
    // No history card and no "Completed · Read-only" banner for her own cycle.
    expect(screen.queryByText(translations.en.vaxGestationHistoryLabel)).not.toBeTruthy()
    expect(screen.queryByText(/Read-only/)).not.toBeTruthy()

    // The timeline shows After Farrowing (with its record); before-farrowing
    // records wait, collapsed, in a one-line summary.
    expect(await screen.findByText('Vitamin Shot')).toBeTruthy()
    expect(screen.queryByText('E. coli Vaccine')).not.toBeTruthy()
    const summary = screen.getByTestId('vax-before-farrowing-summary')
    expect(within(summary).getByText(translations.en.vaxDoneSummary.replace('{done}', '1').replace('{open}', '1'))).toBeTruthy()
    expect(within(summary).getByText(translations.en.vaxViewOnlyTag)).toBeTruthy()

    fireEvent.click(within(summary).getByRole('button', { expanded: false }))
    expect(within(summary).getByText('E. coli Vaccine')).toBeTruthy()
    // View-only inside: no "+ Add" in that section.
    expect(within(summary).queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)
  })

  it('a gestating sow with past cycles: "Past cycles" opens a past cycle view-only, by collapsible stage', async () => {
    const past: Breeding = { ...BREEDING_FARROWED, id: 'b0', sowId: 's1', sowNumber: 'S-001' }
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'old', breedingId: 'b0', timingKey: '1w-af', name: 'Old Vitamin', completed: true }),
    ])
    freezeToday('2026-03-01')
    renderTab([SOW_WITH_CYCLE], [past, BREEDING_ACTIVE], 's1')
    await screen.findByTestId('vax-stage-gestation')

    const picker = screen.getByTestId('vax-past-cycles') as HTMLSelectElement
    fireEvent.change(picker, { target: { value: 'b0' } })

    expect(await screen.findByTestId('vax-view-only-note')).toBeTruthy()
    expect(screen.getByText(translations.en.vaxPastCycleViewOnlyNote)).toBeTruthy()
    expect(screen.queryByTestId('vax-stage-gestation')).toBeNull()
    // Both stages of the past cycle, each a collapsible section.
    expect(screen.getByTestId('vax-history-gestation')).toBeTruthy()
    const after = screen.getByTestId('vax-history-after')
    expect(within(after).getByText('Old Vitamin')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(0)

    // Back to the current cycle via its pill.
    fireEvent.click(screen.getByText(translations.en.vaxCurrentCycleOption))
    expect(await screen.findByTestId('vax-stage-gestation')).toBeTruthy()
  })
})

describe('VaccinationTab — After Farrowing planned during gestation', () => {
  it('adding one: no date field (set from the actual farrowing day), Planned only, saved without a date', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'af', name: 'Iron Shot', timingKey: '1w-af', scheduledDate: null }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const after = await screen.findByTestId('vax-after-farrowing-pending')
    fireEvent.click(within(after).getAllByRole('button', { name: translations.en.vaxAddShort })[0])

    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Iron Shot' } })
    expect(screen.getByTestId('vax-date-after-farrowing').textContent).toContain(
      translations.en.vaxDateAfterFarrowingNote.replace('{day}', '7'),
    )
    expect(screen.queryByLabelText(translations.en.scheduledDateLabel)).not.toBeTruthy()
    const completed = screen.getByRole('button', { name: translations.en.vaxStatusCompleted }) as HTMLButtonElement
    expect(completed.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ timingKey: '1w-af', isAdHoc: false, scheduledDate: undefined }),
      ),
    )
  })

  it('its card says "Set after farrowing" and Mark Done waits for the farrowing', async () => {
    freezeToday('2026-03-01')
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'af', name: 'Iron Shot', timingKey: '1w-af', scheduledDate: null }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    const after = await screen.findByTestId('vax-after-farrowing-pending')
    const card = (await within(after).findByText('Iron Shot')).closest('[role="button"]') as HTMLElement
    expect(within(card).getByText(translations.en.vaxDateAfterFarrowing)).toBeTruthy()
    fireEvent.click(card)
    const markDone = within(card).getByTestId('vax-mark-done') as HTMLButtonElement
    expect(markDone.disabled).toBe(true)
    expect(markDone.textContent).toContain(translations.en.vaxDoneAfterFarrowingLabel)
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

describe('VaccinationTab — Recommended Schedule', () => {
  // BREEDING_ACTIVE's windows (from 2026-03-28) must still be ahead.
  beforeEach(() => freezeToday('2026-03-01'))
  it('shows the Recommended Health Schedule banner, with no recommendation content inside the timeline', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(await screen.findByText(translations.en.vaxRecommendedScheduleTitle)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxRecommendedScheduleHintSow)).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton })).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })).toBeTruthy()
    // The timeline itself shows no recommendation text at all until the
    // user opens "View Recommended Schedule" — the whole point of the
    // redesign is that the grid never mixes suggestions with real records.
    expect(screen.queryByText('E. coli Vaccine')).not.toBeTruthy()
  })

  it('"View Recommended Schedule" opens a modal listing every pending item grouped by phase', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))

    const modal = (await screen.findByText('E. coli Vaccine')).closest('[role="dialog"]') as HTMLElement
    expect(modal).toBeTruthy()
    expect(within(modal).getByText(translations.en.beforeFarrowingPhase)).toBeTruthy()
    expect(within(modal).getByText(translations.en.farrowingPhase)).toBeTruthy()
    // After Farrowing suggestions can be planned now too (dated at farrowing).
    expect(within(modal).getByText(translations.en.afterFarrowingPhase)).toBeTruthy()
    // "Farrowing Day" has only one pending item.
    expect(within(modal).getByText('Antibiotic Injection')).toBeTruthy()
  })

  it('does not create any record just by viewing the Recommended Schedule modal', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))
    await screen.findByText('E. coli Vaccine')
    expect(vaxApi.vaccinationRecordApi.create).not.toHaveBeenCalled()
  })

  it('a row\'s own "+ Add" pre-fills Name/Category, closes the schedule modal, and creates it Planned with the right timingKey', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-1', name: 'E. coli Vaccine', category: 'vaccine', timingKey: '4w-bf', scheduledDate: '2026-03-28' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))
    const nameCell = await screen.findByText('E. coli Vaccine')
    const row = nameCell.closest('.justify-between') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: translations.en.vaxAddShort }))

    const nameInput = (await screen.findByLabelText(/Name/i)) as HTMLInputElement
    expect(nameInput.value).toBe('E. coli Vaccine')
    // The schedule modal closed — only the Add modal's own dialog remains.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'E. coli Vaccine',
          category: 'vaccine',
          timingKey: '4w-bf',
          isAdHoc: false,
          scheduledDate: '2026-03-28',
        }),
      ),
    )
  })

  it('once added, the record appears in the main timeline like any normal saved record', async () => {
    const created = vaxRecord({
      id: 'new-1',
      name: 'E. coli Vaccine',
      category: 'vaccine',
      timingKey: '4w-bf',
      scheduledDate: '2026-03-28',
    })
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(created)
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))
    const nameCell = await screen.findByText('E. coli Vaccine')
    const row = nameCell.closest('.justify-between') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: translations.en.vaxAddShort }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.save }))

    // Now a real card in the timeline grid — same Edit/Delete affordances
    // as any manually-added record.
    const card = (await screen.findByText('E. coli Vaccine')).closest('[role="button"]') as HTMLElement
    expect(card).toBeTruthy()
    fireEvent.click(card)
    expect(within(card).getByRole('button', { name: translations.en.edit })).toBeTruthy()
    expect(within(card).getByRole('button', { name: translations.en.delete })).toBeTruthy()
  })

  it('"Apply Recommended Schedule" shows a confirmation before creating anything, then bulk-creates every pending item as Planned', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({
        id: `new-${input.timingKey}-${input.name}`,
        name: input.name,
        category: input.category,
        timingKey: input.timingKey ?? null,
        scheduledDate: input.scheduledDate ?? null,
        type: input.type,
      }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton }))

    // Nothing created yet — only the confirmation dialog appeared.
    expect(await screen.findByText(translations.en.vaxApplyScheduleConfirmTitle)).toBeTruthy()
    expect(vaxApi.vaccinationRecordApi.create).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyScheduleButton }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(RECOMMENDED_SOW_SCHEDULE.length),
    )
    // Every created record is Planned, never silently completed; After
    // Farrowing ones have no date yet (set from the actual farrowing day).
    for (const call of vi.mocked(vaxApi.vaccinationRecordApi.create).mock.calls) {
      expect(call[0].isAdHoc).toBe(false)
      if (SOW_AFTER_COLS.some((c) => c.key === call[0].timingKey)) {
        expect(call[0].scheduledDate).toBeUndefined()
      } else {
        expect(call[0].scheduledDate).toBeTruthy()
      }
    }
    // All recommendations now have a matching real record -> banner hides.
    await waitFor(() => expect(screen.queryByText(translations.en.vaxRecommendedScheduleTitle)).not.toBeTruthy())
  })

  it('does not create a duplicate for a recommendation that already has a matching record', async () => {
    // Seed every sow recommendation except the first ("E. coli Vaccine")
    // as already-existing records.
    const alreadyApplied = RECOMMENDED_SOW_SCHEDULE.slice(1).map((item, i) =>
      vaxRecord({
        id: `existing-${i}`,
        name: item.name,
        category: item.category,
        timingKey: item.timingKey,
        type: item.type,
      }),
    )
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue(alreadyApplied)
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-1', name: 'E. coli Vaccine', category: 'vaccine', timingKey: '4w-bf' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // Only the one missing recommendation still shows in the schedule modal
    // — the other 11 already exist as real records in the timeline.
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))
    const modal = (await screen.findByText('E. coli Vaccine')).closest('[role="dialog"]') as HTMLElement
    expect(within(modal).getAllByRole('button', { name: translations.en.vaxAddShort })).toHaveLength(1)
    fireEvent.click(screen.getByLabelText('Close'))

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))

    await waitFor(() => expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(1))
    expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'E. coli Vaccine', timingKey: '4w-bf' }),
    )
  })

  it('applying the schedule twice in a row does not create duplicates the second time', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({
        id: `new-${input.timingKey}-${input.name}`,
        name: input.name,
        category: input.category,
        timingKey: input.timingKey ?? null,
        scheduledDate: input.scheduledDate ?? null,
        type: input.type,
      }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))
    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(RECOMMENDED_SOW_SCHEDULE.length),
    )

    // The banner (and with it, the "Apply" button) is gone — there is
    // nothing left to re-apply, so a second click can't happen at all.
    expect(screen.queryByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })).not.toBeTruthy()
  })

  it('shows Piglet recommendations in the schedule modal once the piglet timeline is unlocked', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.useRealTimers()
    renderTab([SOW_FARROWED], [BORN_TODAY], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByTestId('vax-piglets-button'))
    expect(await screen.findByText(translations.en.vaxRecommendedScheduleHintPiglet)).toBeTruthy()
    // Nothing shows in the timeline itself until the modal is opened.
    expect(screen.queryByText('Teeth Cutting')).not.toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxViewRecommendedScheduleButton }))
    // "Birth / Day 0" -> two recommended items in the same slot.
    expect(await screen.findByText('Teeth Cutting')).toBeTruthy()
    expect(screen.getByText('Tail Docking')).toBeTruthy()
  })

  it('bulk-applies the Piglet recommended schedule', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockImplementation(async (input) =>
      vaxRecord({
        id: `new-${input.timingKey}-${input.name}`,
        name: input.name,
        category: input.category,
        timingKey: input.timingKey ?? null,
        scheduledDate: input.scheduledDate ?? null,
        type: input.type,
      }),
    )
    vi.useRealTimers()
    renderTab([SOW_FARROWED], [BORN_TODAY], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('vax-piglets-button'))
    await screen.findByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton })

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxApplyRecommendedScheduleButton }))
    fireEvent.click(await screen.findByRole('button', { name: translations.en.vaxApplyScheduleButton }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledTimes(RECOMMENDED_PIGLET_SCHEDULE.length),
    )
    expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ breedingId: 'b2', type: 'piglet', name: 'Teeth Cutting', timingKey: 'birth' }),
    )
  })
})
