// Vaccination lifecycle on Web (same rules as the server): In Gestation /
// Lactating (≤ 37 days after farrowing, not rebred) / view-only, and Mark
// Done only once the record's timing window has opened.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { VaxRecordCard } from './VaxRecordCard'
import { LanguageContext } from '../../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../../lib/i18n/translations'
import { addDaysToDate, completableFromOf, planDateOf, SOW_COLS, sowLifecycleOf } from '../../../lib/vaccinationTimeline'
import { formatDate, getTodayString } from '../../../lib/dates'
import type { VaccinationRecord } from '../../../lib/types'

const en = translations.en
const TODAY = getTodayString()
const plus = (n: number) => addDaysToDate(TODAY, n)

afterEach(cleanup)

const breeding = (over: Record<string, unknown>) => ({
  id: 'b1',
  completed: false,
  pregnancyStatus: 'confirmed',
  farrowingDate: null as string | null,
  ...over,
})

describe('sowLifecycleOf', () => {
  it('confirmed active = gestation; pending / unsuccessful = none', () => {
    expect(sowLifecycleOf([breeding({})], TODAY).status).toBe('gestation')
    expect(sowLifecycleOf([breeding({ pregnancyStatus: 'pending' })], TODAY).status).toBe('none')
    expect(sowLifecycleOf([breeding({ pregnancyStatus: 'unsuccessful' })], TODAY).status).toBe('none')
    expect(sowLifecycleOf([], TODAY).status).toBe('none')
  })

  it('lactating from farrowing day to day 37; day 38 = none; rebred = none', () => {
    for (const d of [0, 37]) {
      expect(sowLifecycleOf([breeding({ completed: true, farrowingDate: plus(-d) })], TODAY).status).toBe('lactating')
    }
    expect(sowLifecycleOf([breeding({ completed: true, farrowingDate: plus(-38) })], TODAY).status).toBe('none')
    expect(
      sowLifecycleOf(
        [breeding({ completed: true, farrowingDate: plus(-5) }), breeding({ id: 'b2', pregnancyStatus: 'pending' })],
        TODAY,
      ).status,
    ).toBe('none')
  })
})

describe('completableFromOf', () => {
  it("is the timing column's window start (early in the window is fine), else the scheduled date", () => {
    // "2 Wks Before" of a 2026-04-15 farrowing covers 04-01..04-04.
    expect(completableFromOf({ type: 'sow', timingKey: '2w-bf', scheduledDate: '2026-04-03' }, '2026-04-15')).toBe('2026-04-01')
    // "Day 3" piglet column covers 04-16..04-18.
    expect(completableFromOf({ type: 'piglet', timingKey: 'd3', scheduledDate: '2026-04-18' }, '2026-04-15')).toBe('2026-04-16')
    expect(completableFromOf({ type: 'sow', timingKey: null, scheduledDate: '2026-05-01' }, '2026-04-15')).toBe('2026-05-01')
  })
})

describe('VaxRecordCard', () => {
  const record: VaccinationRecord = {
    id: 'v1',
    farmId: 'f',
    ownerId: 'o',
    sowId: 's1',
    breedingId: 'b1',
    type: 'sow',
    name: 'PRRS Vaccine',
    category: 'vaccine',
    notes: '',
    timingKey: '2w-bf',
    scheduledDate: plus(10),
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
    createdAt: '',
    updatedAt: '',
  } as VaccinationRecord

  function renderCard(props: Partial<Parameters<typeof VaxRecordCard>[0]>) {
    const t = (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    }
    const onComplete = vi.fn()
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <VaxRecordCard
          record={record}
          busy={false}
          onComplete={onComplete}
          onUndo={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          {...props}
        />
      </LanguageContext.Provider>,
    )
    fireEvent.click(screen.getByText('PRRS Vaccine'))
    return onComplete
  }

  it('before its window opens, Mark Done is disabled and says when it can be done', () => {
    const onComplete = renderCard({ completableFrom: plus(7) })
    const button = screen.getByTestId('vax-mark-done') as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe(`Can be done from ${formatDate(plus(7))}`)
    fireEvent.click(button)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('once the window is open, Mark Done works', () => {
    const onComplete = renderCard({ completableFrom: TODAY })
    const button = screen.getByTestId('vax-mark-done') as HTMLButtonElement
    expect(button.disabled).toBe(false)
    expect(button.textContent).toBe(en.markDone)
    fireEvent.click(button)
    expect(onComplete).toHaveBeenCalled()
  })

  it('read-only: no Mark Done, Undo, Edit or Delete', () => {
    renderCard({ readOnly: true, completableFrom: TODAY })
    for (const name of [en.markDone, en.undoCompletion, en.edit, en.delete]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
  })
})

describe('planDateOf — planned dates are today or later', () => {
  const ref = '2026-04-15' // 2w-bf window 04-01..04-04, column date 04-01
  it('uses the column date while it is still ahead', () => {
    expect(planDateOf(SOW_COLS, '2w-bf', ref, '2026-03-20')).toBe('2026-04-01')
  })
  it('uses today once the column date passed but the window is open', () => {
    expect(planDateOf(SOW_COLS, '2w-bf', ref, '2026-04-03')).toBe('2026-04-03')
  })
  it('returns null once the whole window has passed', () => {
    expect(planDateOf(SOW_COLS, '2w-bf', ref, '2026-04-05')).toBeNull()
    expect(planDateOf(SOW_COLS, 'farrowing', ref, '2026-04-16')).toBeNull()
  })
})
