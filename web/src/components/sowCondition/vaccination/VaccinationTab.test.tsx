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

function renderTab(sows: Sow[], breedings: Breeding[], initialSowId?: string) {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <AuthContext.Provider value={AUTH_VALUE}>
      <LanguageContext.Provider value={langValue}>
        <VaccinationTab sows={sows} breedings={breedings} initialSowId={initialSowId} />
      </LanguageContext.Provider>
    </AuthContext.Provider>,
  )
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
})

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
  it('shows "Sows" (not "Sow") with an Activity icon, and Piglets with a pig-related icon', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    const { container } = renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const sowsButton = screen.getByRole('button', { name: /Sows/ })
    expect(sowsButton.textContent).toContain('Sows')
    expect(sowsButton.querySelector('.lucide-activity')).toBeTruthy()
    const pigletsButton = screen.getByRole('button', { name: translations.en.vaxPigletViewLabel })
    expect(pigletsButton.querySelector('.lucide-piggy-bank')).toBeTruthy()
    expect(container.querySelector('.lucide-activity')).toBeTruthy()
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
  it('renders the Gestation History, Gestation Summary, and the real timeline grid', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([vaxRecord({ id: 'v1' })])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    // Gestation History pill row.
    expect(await screen.findByText(translations.en.vaxGestationHistoryLabel)).toBeTruthy()
    expect(screen.getByText('Cycle #1')).toBeTruthy()
    // Gestation Summary panel.
    expect(screen.getByText(translations.en.vaxSowIdLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.vaxGestationLabel)).toBeTruthy()
    // The real timeline: legend + phase header bands + the record itself.
    expect(screen.getByText(translations.en.vaxLegendLabel)).toBeTruthy()
    expect(screen.getByText(translations.en.beforeFarrowingPhase)).toBeTruthy()
    expect(screen.getByText(translations.en.afterFarrowingPhase)).toBeTruthy()
    expect(screen.getByText('PRRS Vaccine')).toBeTruthy()
    expect(screen.queryByText(translations.en.vaxNoBreedingCycleNotice)).not.toBeTruthy()
  })

  it('shows untimed records in the "Other Records" strip, not a timeline column', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      vaxRecord({ id: 'v2', name: 'Loose Practice', timingKey: null }),
    ])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')

    expect(await screen.findByText(translations.en.vaxOtherRecordsLabel)).toBeTruthy()
    expect(screen.getByText('Loose Practice')).toBeTruthy()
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
  it('disables the Piglet toggle for a sow with no farrowed cycle', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const pigletButton = screen.getByRole('button', { name: translations.en.vaxPigletViewLabel })
    expect((pigletButton as HTMLButtonElement).disabled).toBe(true)
  })

  it('disables the Piglet toggle for a sow with no breeding cycle at all', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_NO_CYCLE], [], 's2')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    expect(
      (screen.getByRole('button', { name: translations.en.vaxPigletViewLabel }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('enables the Piglet toggle once the sow has a completed, farrowed breeding, and shows the Litter Info panel', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    renderTab([SOW_FARROWED], [BREEDING_FARROWED], 's3')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    const pigletButton = screen.getByRole('button', { name: translations.en.vaxPigletViewLabel })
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
})

describe('VaccinationTab — creating records via "Add Custom"', () => {
  it('creates an ad-hoc (already-completed) record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-1', name: 'Iron Injection', completed: true, isAdHoc: true, timingKey: null }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxAddCustomButton }))
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'Iron Injection' } })
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Iron Injection', isAdHoc: true, sowId: 's1', breedingId: 'b1' }),
      ),
    )
  })

  it('creates a scheduled (not yet completed) record', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-2', name: 'PRRS Vaccine', timingKey: null, scheduledDate: '2026-04-25' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaxAddCustomButton }))
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'PRRS Vaccine' } })
    fireEvent.change(screen.getByLabelText(translations.en.scheduledDateLabel), {
      target: { value: '04/25/2026' },
    })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'PRRS Vaccine',
          scheduledDate: '2026-04-25',
          isAdHoc: false,
        }),
      ),
    )
  })

  it('creates a record from a specific timeline slot, pre-filling its timingKey/date', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
    vi.mocked(vaxApi.vaccinationRecordApi.create).mockResolvedValue(
      vaxRecord({ id: 'new-3', name: 'PRRS Vaccine', timingKey: 'farrowing', scheduledDate: '2026-04-25' }),
    )
    renderTab([SOW_WITH_CYCLE], [BREEDING_ACTIVE], 's1')
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())

    // Every column has its own "+ Add" — grab the first one (any slot proves
    // the pre-fill wiring).
    const addButtons = screen.getAllByRole('button', { name: translations.en.vaxAddShort })
    fireEvent.click(addButtons[0])
    fireEvent.change(await screen.findByLabelText(/Name/i), { target: { value: 'PRRS Vaccine' } })

    // A slot-created record never shows an editable date field — its date is
    // the slot's own, shown as fixed header context instead (checked before
    // submitting, while the modal is still open).
    expect(screen.queryByLabelText(translations.en.scheduledDateLabel)).not.toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'PRRS Vaccine', timingKey: expect.any(String), isAdHoc: false }),
      ),
    )
  })
})
