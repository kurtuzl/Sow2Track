// Farrowing Day plan (e.g. Antibiotic Injection) on the Sow in Gestation card
// and the Record Farrowing checklist — always asked (planned + suggested).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { GestationCard } from './GestationCard'
import { FarrowingResultModal } from './FarrowingResultModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import {
  addDaysToDate,
  completableFromOf,
  isPenTransfer,
  penTransferStatus,
  waitsForFarrowingDay,
} from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, farrow: vi.fn() } }
})

const en = translations.en
afterEach(cleanup)

const BREEDING: Breeding = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'S-001',
  breed: 'Landrace',
  breedingDate: '2026-09-09',
  gestationDays: 114,
  expectedFarrowingDate: '2027-01-01',
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: false,
  createdAt: '2026-09-09T00:00:00.000Z',
}

// Farrowing today is Day 114 for this one (sows farrow Day 105–125).
const DUE_TODAY: Breeding = { ...BREEDING, breedingDate: addDaysToDate(getTodayString(), -114) }

const PLAN: VaccinationRecord = {
  id: 'ab',
  farmId: 'f',
  ownerId: 'o',
  sowId: 's1',
  breedingId: 'b1',
  type: 'sow',
  name: 'Antibiotic Injection',
  category: 'medication',
  notes: '',
  timingKey: 'farrowing',
  scheduledDate: null,
  completed: false,
  completedDate: null,
  completedBy: null,
  completionNotes: null,
  isAdHoc: false,
  createdAt: '',
  updatedAt: '',
} as VaccinationRecord

function withLanguage(ui: React.ReactNode) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  return render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>,
  )
}

describe('Sow in Gestation card', () => {
  it('"On farrowing day": shown in her last 7 days (Near Farrowing), not months before', () => {
    const near = { ...BREEDING, expectedFarrowingDate: addDaysToDate(getTodayString(), 5) }
    withLanguage(
      <GestationCard breeding={near} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} farrowingDayPlan={[PLAN]} />,
    )
    const line = screen.getByTestId('gestation-card-farrowing-plan')
    expect(line.textContent).toContain(en.farrowingDayPlanTitle)
    expect(line.textContent).toContain('Antibiotic Injection')
    cleanup()
    // Weeks away: not yet (it's in her care plan).
    const far = { ...BREEDING, expectedFarrowingDate: addDaysToDate(getTodayString(), 60) }
    withLanguage(
      <GestationCard breeding={far} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} farrowingDayPlan={[PLAN]} />,
    )
    expect(screen.queryByTestId('gestation-card-farrowing-plan')).toBeNull()
  })

  it('stays exactly as before when nothing is planned', () => {
    withLanguage(<GestationCard breeding={BREEDING} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} />)
    expect(screen.queryByTestId('gestation-card-farrowing-plan')).toBeNull()
    expect(screen.queryByText(en.farrowingDayPlanTitle)).toBeNull()
  })
})

describe('Record Farrowing — farrowing day checklist', () => {
  function fillCounts() {
    fireEvent.change(screen.getByLabelText(new RegExp(en.totalBorn)), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText(new RegExp(en.bornAlive)), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText(new RegExp(en.stillborn)), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText(new RegExp(en.mummified)), { target: { value: '0' } })
  }

  it('lists the plan; ticked items are sent to be marked done on the farrowing date', async () => {
    vi.mocked(breedingsApi.breedingApi.farrow).mockResolvedValue({ ...BREEDING, completed: true })
    const onSaved = vi.fn()
    withLanguage(<FarrowingResultModal breeding={DUE_TODAY} farrowingDayPlan={[PLAN]} onClose={vi.fn()} onSaved={onSaved} />)

    expect(screen.getByTestId('farrowing-day-plan')).toBeTruthy()
    // Says what happens to an item left unticked.
    expect(screen.getByTestId('farrowing-day-not-ticked').textContent).toBe(en.farrowingDayNotTickedNote)
    fireEvent.click(screen.getByLabelText(/Antibiotic Injection/))
    fillCounts()
    fireEvent.click(screen.getByRole('button', { name: en.saveFarrowingResult }))
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(breedingsApi.breedingApi.farrow).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ completeVaccinationIds: ['ab'] }),
    )
  })

  it('unticked: nothing is marked done (it stays open, dated on the farrowing day)', async () => {
    vi.mocked(breedingsApi.breedingApi.farrow).mockReset().mockResolvedValue({ ...BREEDING, completed: true })
    withLanguage(<FarrowingResultModal breeding={DUE_TODAY} farrowingDayPlan={[PLAN]} onClose={vi.fn()} onSaved={vi.fn()} />)
    fillCounts()
    fireEvent.click(screen.getByRole('button', { name: en.saveFarrowingResult }))
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.farrow).toHaveBeenCalled())
    expect(vi.mocked(breedingsApi.breedingApi.farrow).mock.calls[0][1].completeVaccinationIds).toBeUndefined()
  })

  it('planned: not suggested twice; marked "planned"', () => {
    withLanguage(<FarrowingResultModal breeding={DUE_TODAY} farrowingDayPlan={[PLAN]} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByTestId('farrowing-day-suggested')).toBeNull()
    expect(screen.getByTestId('farrowing-day-plan').textContent).toContain(en.farrowingDayPlannedTag)
  })

  it('no plan: still asked — the suggestion, unticked; ticked is sent to be recorded as given', async () => {
    vi.mocked(breedingsApi.breedingApi.farrow).mockReset().mockResolvedValue({ ...BREEDING, completed: true })
    withLanguage(<FarrowingResultModal breeding={DUE_TODAY} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByText(en.farrowingDayAskTitle)).toBeTruthy()
    const box = screen.getByLabelText(/Antibiotic Injection/) as HTMLInputElement
    expect(box.checked).toBe(false)
    expect(screen.getByTestId('farrowing-day-suggested').textContent).toContain(en.farrowingDaySuggestedTag)
    // Nothing planned: no "stays on her care list" note.
    expect(screen.queryByTestId('farrowing-day-not-ticked')).toBeNull()
    fireEvent.click(box)
    fillCounts()
    fireEvent.click(screen.getByRole('button', { name: en.saveFarrowingResult }))
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.farrow).toHaveBeenCalled())
    const sent = vi.mocked(breedingsApi.breedingApi.farrow).mock.calls[0][1]
    expect(sent.recordGivenNames).toEqual(['Antibiotic Injection'])
    expect(sent.completeVaccinationIds).toBeUndefined()
  })

  it('no plan, nothing ticked: nothing is recorded', async () => {
    vi.mocked(breedingsApi.breedingApi.farrow).mockReset().mockResolvedValue({ ...BREEDING, completed: true })
    withLanguage(<FarrowingResultModal breeding={DUE_TODAY} onClose={vi.fn()} onSaved={vi.fn()} />)
    fillCounts()
    fireEvent.click(screen.getByRole('button', { name: en.saveFarrowingResult }))
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.farrow).toHaveBeenCalled())
    expect(vi.mocked(breedingsApi.breedingApi.farrow).mock.calls[0][1].recordGivenNames).toBeUndefined()
  })

  it('editing a recorded farrowing: not asked', () => {
    withLanguage(<FarrowingResultModal breeding={{ ...BREEDING, completed: true, farrowingDate: '2026-12-30' }} editMode onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByTestId('farrowing-day-plan')).toBeNull()
  })

  it('waitsForFarrowingDay: kept off Tasks and the Calendar until she farrows — even an old plan saved with a date', () => {
    const old = { ...PLAN, scheduledDate: '2027-01-01' }
    expect(waitsForFarrowingDay(old, BREEDING)).toBe(true)
    expect(waitsForFarrowingDay(old, { ...BREEDING, completed: true, farrowingDate: '2026-12-30' })).toBe(false)
    expect(waitsForFarrowingDay({ ...old, timingKey: '2w-bf' }, BREEDING)).toBe(false)
    expect(waitsForFarrowingDay({ ...old, completed: true }, BREEDING)).toBe(false)
  })
})

describe('Sow in Gestation card — Transfer to Farrowing Pen', () => {
  const pen = (over: Partial<VaccinationRecord> = {}): VaccinationRecord =>
    ({ ...PLAN, id: 'pen', name: 'Transfer to Farrowing Pen', category: 'practice', timingKey: '7d-bf', scheduledDate: '2026-12-25', ...over }) as VaccinationRecord

  it('penTransferStatus: one day (7 days before) — markable from that day, overdue the day after', () => {
    const efd = '2027-01-01'
    expect(penTransferStatus(pen(), efd, '2026-12-01')).toMatchObject({
      state: 'upcoming',
      canMarkMoved: false,
      target: '2026-12-25',
      daysBeforeFarrowing: 7,
      daysUntil: 24,
    })
    // No early move: 3 days before the day it still can't be marked.
    expect(penTransferStatus(pen(), efd, '2026-12-22')).toMatchObject({ state: 'upcoming', canMarkMoved: false })
    expect(penTransferStatus(pen(), efd, '2026-12-25')).toMatchObject({ state: 'due', canMarkMoved: true, daysUntil: 0 })
    expect(penTransferStatus(pen(), efd, '2026-12-26')).toMatchObject({ state: 'overdue', overdueDays: 1 })
    expect(penTransferStatus(pen({ completed: true, completedDate: '2026-12-26' }), efd, '2027-01-03').state).toBe('done')
  })

  it('isPenTransfer matches by name + 7 Days Before; done from 7 days before like any record', () => {
    expect(isPenTransfer(pen())).toBe(true)
    expect(isPenTransfer(pen({ name: 'Deworming' }))).toBe(false)
    expect(completableFromOf(pen(), '2027-01-01')).toBe('2026-12-25')
    expect(completableFromOf(pen({ name: 'Deworming' }), '2027-01-01')).toBe('2026-12-25')
  })

  // Pins "today" (Philippine noon) for one state; only Date is faked.
  function at(iso: string) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${iso}T04:00:00Z`))
  }
  function card(record: VaccinationRecord = pen(), onMarkMoved = vi.fn(), onUndoMoved = vi.fn()) {
    withLanguage(
      <GestationCard
        breeding={BREEDING}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onFarrowed={vi.fn()}
        penTransfer={record}
        onMarkMoved={onMarkMoved}
        onUndoMoved={onUndoMoved}
      />,
    )
    return {
      head: screen.getByTestId('pen-transfer-head').textContent,
      button: screen.queryByTestId('pen-transfer-mark-moved'),
    }
  }
  afterEach(() => vi.useRealTimers())

  it('before the day: one short row with the day; "Mark as moved" is there but light grey and saves nothing', () => {
    at('2026-12-22')
    const onMarkMoved = vi.fn()
    const c = card(pen(), onMarkMoved)
    expect(screen.getByTestId('gestation-card-pen-transfer').textContent).toContain(en.penRowLabel)
    expect(c.head).toBe('Move her Dec 25 · in 3 days')
    const button = c.button as HTMLButtonElement
    expect(button.textContent).toBe(en.penTransferMarkMoved)
    expect(button.getAttribute('data-ready')).toBe('no')
    expect(button.className).toContain('text-neutral-400')
    // A tap only says from when — no confirmation, nothing saved.
    fireEvent.click(button)
    expect(screen.queryByTestId('pen-transfer-confirm')).toBeNull()
    expect(onMarkMoved).not.toHaveBeenCalled()
    cleanup()
    at('2026-12-24')
    expect(card().head).toBe('Move her tomorrow, Dec 25')
  })

  it('on the day: "Move her today"; Mark as moved asks first, then saves', () => {
    at('2026-12-25')
    const onMarkMoved = vi.fn()
    const c = card(pen(), onMarkMoved)
    expect(c.head).toBe(en.penRowToday)
    const button = c.button as HTMLButtonElement
    expect(button.disabled).toBe(false)
    expect(button.textContent).toBe(en.penTransferMarkMoved)

    // A click only opens the confirmation; Cancel saves nothing.
    fireEvent.click(button)
    expect(screen.getByTestId('pen-transfer-confirm').textContent).toContain('S-001')
    fireEvent.click(screen.getByRole('button', { name: en.cancel }))
    expect(screen.queryByTestId('pen-transfer-confirm')).toBeNull()
    expect(onMarkMoved).not.toHaveBeenCalled()

    fireEvent.click(button)
    fireEvent.click(screen.getByTestId('pen-transfer-confirm-yes'))
    expect(onMarkMoved).toHaveBeenCalledTimes(1)
  })

  it('farm with pens: her pen on the card; Mark as moved asks which pen (a farrowing pen picked first)', () => {
    at('2026-12-25')
    const onMarkMoved = vi.fn()
    withLanguage(
      <GestationCard
        breeding={BREEDING}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onFarrowed={vi.fn()}
        penTransfer={pen()}
        onMarkMoved={onMarkMoved}
        onUndoMoved={vi.fn()}
        pens={['Pen 2', 'Farrowing pen 1']}
        sowPen="Pen 2"
      />,
    )
    expect(screen.getByTestId('pen-tag').textContent).toBe('Pen 2')
    fireEvent.click(screen.getByTestId('pen-transfer-mark-moved'))
    expect(screen.getByText(en.penQNow)).toBeTruthy()
    expect(screen.getByTestId('pen-move-pick-select').textContent).toBe('Farrowing pen 1')
    fireEvent.click(screen.getByTestId('pen-transfer-confirm-yes'))
    expect(onMarkMoved).toHaveBeenCalledWith('Farrowing pen 1')
  })

  it('after the day: "N days late — was due …"', () => {
    at('2026-12-27')
    const c = card()
    expect(c.head).toBe('2 days late — was due Dec 25')
    expect(c.button).toBeTruthy()
  })

  it('done: "Moved {date}" with Undo; not planned: no line at all', () => {
    const onUndoMoved = vi.fn()
    const c = card(pen({ completed: true, completedDate: '2026-12-24' }), vi.fn(), onUndoMoved)
    expect(c.head).toBe('Moved Dec 24')
    expect(c.button).toBeNull()
    fireEvent.click(screen.getByTestId('pen-transfer-undo'))
    expect(onUndoMoved).toHaveBeenCalledTimes(1)
    cleanup()
    withLanguage(<GestationCard breeding={BREEDING} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} />)
    expect(screen.queryByTestId('gestation-card-pen-transfer')).toBeNull()
  })
})
