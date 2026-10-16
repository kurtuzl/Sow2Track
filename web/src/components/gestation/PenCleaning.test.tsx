// "Clean Farrowing Pen" — planned automatically with the pen move (10 days
// before farrowing). One row on her gestation card, like the pen move.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { GestationCard } from './GestationCard'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { addDaysToDate, isPenCleaning, penCleaningOf } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

const en = translations.en
afterEach(cleanup)
const today = getTodayString()
const plus = (n: number) => addDaysToDate(today, n)

// Farrowing in `days` days.
const breedingDueIn = (days: number): Breeding =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'S-001', breed: '', breedingDate: plus(days - 114), gestationDays: 114,
    expectedFarrowingDate: plus(days), boarId: '', notes: '', pregnancyStatus: 'confirmed',
    breedingAttempts: [], completed: false, createdAt: '',
  }) as Breeding
const plan = (b: Breeding, name: string, timingKey: string, before: number, over: Partial<VaccinationRecord> = {}) =>
  ({
    id: name, sowId: 's1', breedingId: b.id, type: 'sow', name, category: 'practice', timingKey,
    scheduledDate: addDaysToDate(b.expectedFarrowingDate, -before), completed: false, ...over,
  }) as VaccinationRecord
const pen = (b: Breeding, over: Partial<VaccinationRecord> = {}) => plan(b, 'Transfer to Farrowing Pen', '7d-bf', 7, over)
const cleaning = (b: Breeding, over: Partial<VaccinationRecord> = {}) => plan(b, 'Clean Farrowing Pen', '10d-bf', 10, over)

function withLanguage(ui: React.ReactNode) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  return render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>,
  )
}
const card = (b: Breeding, props: Partial<Parameters<typeof GestationCard>[0]> = {}) =>
  withLanguage(<GestationCard breeding={b} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} penTransfer={pen(b)} {...props} />)

describe('Pen cleaning on the gestation card', () => {
  it('planned: "Clean her pen <date> · in N days", above the pen move; Mark as cleaned only from its day', () => {
    const b = breedingDueIn(40)
    const onMark = vi.fn()
    card(b, { penCleaning: cleaning(b), onMarkCleaned: onMark })
    const row = screen.getByTestId('pen-cleaning')
    expect(row.dataset.state).toBe('upcoming')
    expect(screen.getByTestId('pen-cleaning-head').textContent).toContain('in 30 days')
    // Clean first, then move her in.
    expect(row.compareDocumentPosition(screen.getByTestId('gestation-card-pen-transfer')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(screen.getByTestId('pen-cleaning-mark'))
    expect(onMark).not.toHaveBeenCalled()
  })

  it('its day: Mark as cleaned works; done: "Cleaned" with Undo', () => {
    const b = breedingDueIn(10)
    const onMark = vi.fn()
    card(b, { penCleaning: cleaning(b), onMarkCleaned: onMark })
    expect(screen.getByTestId('pen-cleaning').dataset.state).toBe('today')
    fireEvent.click(screen.getByTestId('pen-cleaning-mark'))
    expect(onMark).toHaveBeenCalled()
    cleanup()
    card(b, { penCleaning: cleaning(b, { completed: true, completedDate: today }), onUndoCleaned: vi.fn() })
    expect(screen.getByTestId('pen-cleaning').dataset.state).toBe('done')
    expect(screen.getByTestId('pen-cleaning-undo')).toBeTruthy()
  })

  it('confirmed before it was automatic: "Not planned" with Add', () => {
    const b = breedingDueIn(40)
    const onAdd = vi.fn()
    card(b, { onAddPenCleaning: onAdd })
    expect(screen.getByTestId('pen-cleaning').dataset.state).toBe('none')
    fireEvent.click(screen.getByTestId('pen-cleaning-add'))
    expect(onAdd).toHaveBeenCalled()
  })

  it('she was moved without it: no row', () => {
    const b = breedingDueIn(5)
    withLanguage(
      <GestationCard
        breeding={b}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onFarrowed={vi.fn()}
        penTransfer={pen(b, { completed: true, completedDate: today })}
        penCleaning={cleaning(b)}
        onAddPenCleaning={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('pen-cleaning')).toBeNull()
  })
})

describe('isPenCleaning / penCleaningOf', () => {
  it('by name + the 10 Days Before column', () => {
    const b = breedingDueIn(40)
    expect(isPenCleaning({ type: 'sow', timingKey: '10d-bf', name: ' clean farrowing pen ' })).toBe(true)
    expect(isPenCleaning({ type: 'sow', timingKey: '7d-bf', name: 'Clean Farrowing Pen' })).toBe(false)
    expect(penCleaningOf([pen(b), cleaning(b)], 'b1')?.name).toBe('Clean Farrowing Pen')
    expect(penCleaningOf([pen(b)], 'b1')).toBeNull()
  })
})

describe('Who does the pen cleaning / pen move', () => {
  it('Vaccination & Care: locked — no Edit, Delete or Assign; says why', async () => {
    const { VaxRecordCard } = await import('../sowCondition/vaccination/VaxRecordCard')
    const b = breedingDueIn(40)
    withLanguage(
      <VaxRecordCard
        record={cleaning(b)}
        busy={false}
        onComplete={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onAssign={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('Clean Farrowing Pen'))
    expect(screen.getByTestId('vax-record-locked').textContent).toBe(en.penPrepLocked)
    expect(screen.queryByText(en.edit)).toBeNull()
    expect(screen.queryByText(en.delete)).toBeNull()
    expect(screen.queryByTestId('vax-assign-to-caretaker')).toBeNull()
  })

  it("Tasks page: a caretaker farrows her — not the Owner's work; the Owner farrows her — the Owner's", async () => {
    const { ownerPlanWork } = await import('../../lib/ownerWork')
    const b = breedingDueIn(10)
    const sow = { id: 's1', tagId: 'S-001', archived: false } as Parameters<typeof ownerPlanWork>[1][number]
    const records = [cleaning(b), plan(b, 'Deworming', '10d-bf', 10)]
    const handed = ownerPlanWork(records, [sow], [{ ...b, farrowingCaretakerId: 'c1' }], today)
    expect(handed.map((w) => w.record.name)).toEqual(['Deworming'])
    const mine = ownerPlanWork(records, [sow], [b], today)
    expect(mine.map((w) => w.record.name).sort()).toEqual(['Clean Farrowing Pen', 'Deworming'])
  })

  it('Mark as cleaned works from 14 days before farrowing', () => {
    const b = breedingDueIn(13)
    const onMark = vi.fn()
    card(b, { penCleaning: cleaning(b), onMarkCleaned: onMark })
    expect(screen.getByTestId('pen-cleaning-mark').dataset.ready).toBe('yes')
    fireEvent.click(screen.getByTestId('pen-cleaning-mark'))
    expect(onMark).toHaveBeenCalled()
  })

  it('Mark as moved before the pen is marked cleaned: a gentle word in the question', () => {
    const b = breedingDueIn(7)
    card(b, { penCleaning: cleaning(b), onMarkMoved: vi.fn() })
    fireEvent.click(screen.getByTestId('pen-transfer-mark-moved'))
    expect(screen.getByTestId('pen-transfer-not-cleaned').textContent).toBe(en.penMoveNotCleaned)
  })

  it('no pen move planned (deleted before it was locked): "Not planned · Add"', () => {
    const b = breedingDueIn(30)
    const onAdd = vi.fn()
    withLanguage(
      <GestationCard breeding={b} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} onAddPenTransfer={onAdd} onAddPenCleaning={vi.fn()} />,
    )
    fireEvent.click(screen.getByTestId('pen-transfer-add'))
    expect(onAdd).toHaveBeenCalled()
    expect(screen.getByTestId('pen-cleaning').dataset.state).toBe('none')
  })
})
