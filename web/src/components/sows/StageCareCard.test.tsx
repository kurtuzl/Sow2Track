// Sow Details care: the current stage's checklist (Mark done / Undo), each
// history cycle's care records, and the "Next" line on sow cards.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import { careCountsOf, careItemsOf, nextCareItem } from '../../lib/careSummary'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import { StageCareCard } from './StageCareCard'
import { CareRecordsModal } from './CareRecordsModal'
import { SowCard } from './SowCard'
import type { Breeding, Sow, VaccinationRecord } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...actual, vaccinationRecordApi: { ...actual.vaccinationRecordApi, complete: vi.fn(), undo: vi.fn() } }
})

const en = translations.en
const TODAY = getTodayString()
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>
    </MemoryRouter>,
  )

afterEach(cleanup)
beforeEach(() => {
  vi.mocked(vaxApi.vaccinationRecordApi.complete).mockReset()
  vi.mocked(vaxApi.vaccinationRecordApi.undo).mockReset()
})

// Farrowed 20 days ago: After Farrowing.
const FARROWED: Breeding = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'S-001',
  breed: 'Landrace',
  breedingDate: addDaysToDate(TODAY, -134),
  gestationDays: 114,
  expectedFarrowingDate: addDaysToDate(TODAY, -20),
  farrowingDate: addDaysToDate(TODAY, -20),
  completed: true,
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  boarId: '',
  notes: '',
} as unknown as Breeding

const rec = (over: Partial<VaccinationRecord>): VaccinationRecord => ({
  id: 'v',
  farmId: 'f',
  ownerId: 'o',
  sowId: 's1',
  breedingId: 'b1',
  type: 'sow',
  name: 'Plan',
  category: 'vaccine',
  notes: '',
  timingKey: null,
  scheduledDate: TODAY,
  completed: false,
  completedDate: null,
  completedBy: null,
  completionNotes: null,
  isAdHoc: false,
  createdAt: '',
  updatedAt: '',
  task: null,
  ...over,
})

const RECORDS = [
  rec({ id: 'bf', name: 'Deworming', timingKey: '10d-bf', scheduledDate: addDaysToDate(TODAY, -30) }), // missed
  rec({ id: 'af1', name: 'Mycoplasma Vaccine', timingKey: '1w-af', scheduledDate: addDaysToDate(TODAY, -13), completed: true, completedDate: addDaysToDate(TODAY, -13), completedBy: 'Kurtaker • Caretaker' }),
  rec({ id: 'af2', name: 'Parvo/Lepto Vaccine', timingKey: '2w-af', scheduledDate: addDaysToDate(TODAY, -6) }), // overdue
  rec({ id: 'pig', name: 'PRRS Vaccine', type: 'piglet', timingKey: 'd21', scheduledDate: addDaysToDate(TODAY, 1) }),
]

describe('careSummary', () => {
  it('groups by stage, counts done / missed / overdue, and finds what is next', () => {
    const items = careItemsOf(RECORDS, FARROWED, TODAY)
    expect(items.map((i) => [i.record.id, i.group, i.status.kind])).toEqual([
      ['bf', 'before', 'missed'],
      ['af1', 'after', 'done'],
      ['af2', 'after', 'overdue'],
      ['pig', 'piglets', 'dueSoon'],
    ])
    expect(careCountsOf(items)).toEqual({ total: 4, done: 1, missed: 1, overdue: 1 })
    expect(nextCareItem(items)?.record.id).toBe('af2')
  })

  it('care not on the schedule goes by its date: before or after the day she farrowed', () => {
    const items = careItemsOf(
      [
        rec({ id: 'early', name: 'Vitamins', timingKey: null, scheduledDate: null, completed: true, completedDate: addDaysToDate(TODAY, -40), isAdHoc: true }),
        rec({ id: 'late', name: 'Antibiotic', timingKey: null, scheduledDate: null, completed: true, completedDate: addDaysToDate(TODAY, -2), isAdHoc: true }),
      ],
      FARROWED,
      TODAY,
    )
    expect(items.map((i) => [i.record.id, i.group])).toEqual([
      ['early', 'before'],
      ['late', 'after'],
    ])
  })

  it('a past cycle: anything never done is Missed', () => {
    const items = careItemsOf(RECORDS, FARROWED, TODAY, { past: true })
    expect(items.find((i) => i.record.id === 'pig')!.status.kind).toBe('missed')
  })
})

describe('StageCareCard — After Farrowing', () => {
  const items = careItemsOf(RECORDS, FARROWED, TODAY).filter((i) => i.group !== 'before')

  it('lists Sow and Piglets care with status; Mark done marks the plan done', async () => {
    const onChanged = vi.fn()
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue({ ...RECORDS[2], completed: true })
    wrap(<StageCareCard sowId="s1" stage="lactating" stageLine="Day 20 of 37" items={items} onRecordChanged={onChanged} />)
    expect(screen.getByText(en.careAfterTitle)).toBeTruthy()
    expect(screen.getByText(en.careSowGroup)).toBeTruthy()
    expect(screen.getByText(en.vaxPigletViewLabel)).toBeTruthy()
    expect(screen.getByTestId('care-summary').textContent).toContain(t('careDoneCount', { done: 1, total: 3 }))
    expect(screen.getByTestId('care-summary').textContent).toContain(t('careOverdueCount', { n: 1 }))

    const row = screen.getByTestId('care-row-af2')
    fireEvent.click(within(row).getByRole('button', { name: en.markDone }))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('af2'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    // A done item can be undone.
    expect(within(screen.getByTestId('care-row-af1')).getByRole('button', { name: en.undoCompletion })).toBeTruthy()
  })

  it('folds: the whole card, and each group; a group with nothing left starts folded', () => {
    const allDone = [
      ...items.filter((i) => i.group === 'piglets'),
      ...careItemsOf([RECORDS[1]], FARROWED, TODAY),
    ]
    wrap(<StageCareCard sowId="s1" stage="lactating" stageLine="" items={allDone} onRecordChanged={vi.fn()} />)
    // Sow: only done items → folded; Piglets: open.
    expect(screen.getByTestId('care-group-after').getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('care-row-af1')).toBeNull()
    expect(screen.getByTestId('care-row-pig')).toBeTruthy()
    fireEvent.click(screen.getByTestId('care-group-after'))
    expect(screen.getByTestId('care-row-af1')).toBeTruthy()
    fireEvent.click(screen.getByTestId('care-group-piglets'))
    expect(screen.queryByTestId('care-row-pig')).toBeNull()

    // Card folded: only the summary stays.
    fireEvent.click(screen.getByTestId('care-card-toggle'))
    expect(screen.queryByTestId('care-group-after')).toBeNull()
    expect(screen.getByTestId('care-summary').textContent).toContain(t('careDoneCount', { done: 1, total: 2 }))
    fireEvent.click(screen.getByTestId('care-card-toggle'))
    expect(screen.getByTestId('care-group-after')).toBeTruthy()
  })

  it('says who planned each item: you, or which caretaker', () => {
    const mine = careItemsOf([rec({ id: 'o1', name: 'Owner Plan', timingKey: '2w-af', scheduledDate: TODAY })], FARROWED, TODAY)
    const theirs = careItemsOf(
      [rec({ id: 'c1', name: 'Caretaker Plan', timingKey: '2w-af', scheduledDate: TODAY, createdByUid: 'care-uid', createdByCaretakerName: 'Kurtaker' })],
      FARROWED,
      TODAY,
    )
    wrap(<StageCareCard sowId="s1" stage="lactating" stageLine="" items={[...mine, ...theirs]} onRecordChanged={vi.fn()} />)
    expect(screen.getByTestId('care-row-o1').textContent).toContain(en.careAddedByYou)
    expect(screen.getByTestId('care-row-c1').textContent).toContain(t('careAddedBy', { name: 'Kurtaker' }))
  })

  it('nothing planned: says so and links to the Health page', () => {
    wrap(<StageCareCard sowId="s1" stage="gestation" stageLine="" items={[]} onRecordChanged={vi.fn()} />)
    expect(screen.getByText(en.careNothingPlanned)).toBeTruthy()
    expect(screen.getByText(en.carePlanInHealth)).toBeTruthy()
  })
})

describe('CareRecordsModal — one cycle, view only', () => {
  it('groups the records and shows what was missed; no actions', () => {
    wrap(<CareRecordsModal cycleNumber={2} items={careItemsOf(RECORDS, FARROWED, TODAY, { past: true })} onClose={vi.fn()} />)
    const modal = screen.getByTestId('care-records-modal')
    expect(within(modal).getByText(en.beforeFarrowingPhase)).toBeTruthy()
    expect(within(modal).getByText(en.afterFarrowingPhase)).toBeTruthy()
    expect(within(modal).getByText(t('careMissedCount', { n: 3 }), { exact: false })).toBeTruthy()
    expect(within(modal).queryByRole('button', { name: en.markDone })).toBeNull()
  })
})

describe('SowCard — Next care line', () => {
  const SOW = { id: 's1', tagId: 'S-001', breed: 'Landrace', weight: '', status: 'Open', notes: '', createdAt: '' } as unknown as Sow

  it('After Farrowing: shows the next thing to do', () => {
    wrap(<SowCard sow={SOW} breedings={[FARROWED]} careRecords={RECORDS} />)
    const line = screen.getByTestId('sow-card-next-care')
    // The care's name, with its status in a coloured chip.
    expect(line.textContent).toContain('Parvo/Lepto Vaccine')
  })

  it('Open: no Next line', () => {
    wrap(<SowCard sow={SOW} breedings={[]} careRecords={RECORDS} />)
    expect(screen.queryByTestId('sow-card-next-care')).toBeNull()
  })
})

describe('SowCard — care overview (tap the care row)', () => {
  const SOW = { id: 's1', tagId: 'S-001', breed: 'Landrace', weight: '', status: 'Open', notes: '', createdAt: '' } as unknown as Sow

  it('shows her whole plan for this stage; the next one is marked; Mark done on what can be done now', async () => {
    vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue({
      ...RECORDS[2],
      completed: true,
      completedDate: TODAY,
    })
    const onCareChanged = vi.fn()
    wrap(<SowCard sow={SOW} breedings={[FARROWED]} careRecords={RECORDS} onCareChanged={onCareChanged} />)
    expect(screen.getByTestId('sow-card-care-dots').children.length).toBeGreaterThan(1)
    fireEvent.click(screen.getByTestId('sow-card-next-care'))
    const list = await screen.findByTestId('care-overview-list')
    // Done (crossed out), overdue (next, with Mark done), piglets.
    expect(within(list).getByText('Mycoplasma Vaccine')).toBeTruthy()
    expect(screen.getByTestId('care-overview-af2').getAttribute('data-next')).toBe('true')
    expect(screen.queryByTestId('care-overview-done-af1')).toBeNull() // already done
    fireEvent.click(screen.getByTestId('care-overview-done-af2'))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('af2'))
    await waitFor(() => expect(onCareChanged).toHaveBeenCalled())
    expect(screen.queryByTestId('care-overview-done-af2')).toBeNull()
  })
})
