// Vaccination lifecycle on Web (same rules as the server): In Gestation /
// Lactating (≤ 37 days after farrowing, not rebred) / view-only, and Mark
// Done only once the record's timing window has opened.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { VaxRecordCard } from './VaxRecordCard'
import { LanguageContext } from '../../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../../lib/i18n/translations'
import { addDaysToDate, completableFromOf, planDateOf, SOW_COLS, sowLifecycleOf, sowStageOf, vaxRecordStatus } from '../../../lib/vaccinationTimeline'
import { formatDate, getTodayString } from '../../../lib/dates'
import type { Breeding, VaccinationRecord } from '../../../lib/types'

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
  it('is its planned day — never early; not planned yet: its column window start', () => {
    // "2 Wks Before" of a 2026-04-15 farrowing covers 04-01..04-04 — planned 04-03: from 04-03.
    expect(completableFromOf({ type: 'sow', timingKey: '2w-bf', scheduledDate: '2026-04-03' }, '2026-04-15')).toBe('2026-04-03')
    // "Day 3" piglet column (04-16..04-18), planned 04-18: from 04-18.
    expect(completableFromOf({ type: 'piglet', timingKey: 'd3', scheduledDate: '2026-04-18' }, '2026-04-15')).toBe('2026-04-18')
    expect(completableFromOf({ type: 'sow', timingKey: null, scheduledDate: '2026-05-01' }, '2026-04-15')).toBe('2026-05-01')
    // Not planned yet (no date): the window start.
    expect(completableFromOf({ type: 'sow', timingKey: '2w-bf', scheduledDate: null }, '2026-04-15')).toBe('2026-04-01')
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

describe('VaxRecordCard — one status vocabulary', () => {
  const base = {
    id: 'v9',
    farmId: 'f',
    ownerId: 'o',
    sowId: 's1',
    breedingId: 'b1',
    type: 'sow',
    name: 'Dewormer',
    category: 'medication',
    notes: '',
    timingKey: '2w-bf',
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
    createdAt: '',
    updatedAt: '',
  } as const
  function card(scheduledDate: string, extra: Record<string, unknown> = {}, recordExtra: Record<string, unknown> = {}) {
    const t = (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    }
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <VaxRecordCard
          record={{ ...base, scheduledDate, ...recordExtra } as unknown as VaccinationRecord}
          busy={false}
          onComplete={vi.fn()}
          onUndo={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          {...extra}
        />
      </LanguageContext.Provider>,
    )
  }

  it.each([
    [plus(10), 'Planned · in 10 days'],
    [plus(3), 'Due in 3 days'],
    [plus(1), 'Due tomorrow'],
    [TODAY, 'Today'],
    [plus(-1), '1 day overdue'],
    [plus(-4), '4 days overdue'],
  ])('%s → "%s"', (date, text) => {
    card(date)
    expect(screen.getByText(text)).toBeTruthy()
  })

  it('"Can do early · since …" when it can be done before its planned day (says since when)', () => {
    card(plus(3), { completableFrom: plus(-1) })
    expect(screen.getByTestId('vax-can-do-early').textContent).toBe(
      formatTranslation(en.vaxCanDoEarlySince, { date: formatDate(plus(-1)) }),
    )
  })

  it('no "Can do early" before it can be done, or on/after its day', () => {
    card(plus(3), { completableFrom: plus(1) })
    expect(screen.queryByTestId('vax-can-do-early')).toBeNull()
    cleanup()
    card(TODAY, { completableFrom: plus(-3) })
    expect(screen.queryByTestId('vax-can-do-early')).toBeNull()
  })

  it('waiting for the farrowing: "Waits for farrowing"', () => {
    card(null as unknown as string, { awaitingFarrowing: true })
    expect(screen.getByText(en.vaxDateAfterFarrowing)).toBeTruthy()
    // Not a farrowing-day plan: no "tick it on the form" line.
    expect(screen.queryByTestId('vax-farrowing-form-hint')).toBeNull()
  })

  it('farrowing-day plan waiting: says where it gets done (the Farrowing Result form)', () => {
    card(null as unknown as string, { awaitingFarrowing: true }, { timingKey: 'farrowing' })
    expect(screen.getByTestId('vax-farrowing-form-hint').textContent).toBe(en.farrowingDayFormHint)
  })
})

describe('vaxRecordStatus — the one shared status', () => {
  const rec = (scheduledDate: string | null, completed = false) => ({
    completed,
    completedDate: completed ? '2026-12-24' : null,
    scheduledDate,
  })
  it('kind + words for every case', () => {
    const at = (r: ReturnType<typeof rec>, extra = {}) => vaxRecordStatus(r, { today: TODAY, ...extra })
    expect(at(rec(plus(10))).label).toEqual({ key: 'vaxStatusPlannedIn', values: { n: 10 } })
    expect(at(rec(plus(3))).kind).toBe('dueSoon')
    expect(at(rec(plus(1))).label.key).toBe('vaxStatusDueTomorrow')
    expect(at(rec(TODAY)).kind).toBe('today')
    expect(at(rec(plus(-1))).label.key).toBe('vaxStatusOverdueOne')
    expect(at(rec(plus(-4))).label).toEqual({ key: 'vaxStatusOverdue', values: { n: 4 } })
    expect(at(rec(plus(5), true)).kind).toBe('done')
    expect(at(rec(plus(-9)), { missed: true }).kind).toBe('missed')
    expect(at(rec(null), { awaitingFarrowing: true })).toMatchObject({
      kind: 'waiting',
      blockedReason: { key: 'vaxDoneAfterFarrowingLabel' },
    })
  })
  it('"Can do early" vs blocked: decided by when it can be done', () => {
    expect(vaxRecordStatus(rec(plus(3)), { today: TODAY, completableFrom: plus(-1) })).toMatchObject({
      canDoEarly: true,
      blockedReason: null,
    })
    const blocked = vaxRecordStatus(rec(plus(3)), { today: TODAY, completableFrom: plus(1) })
    expect(blocked.canDoEarly).toBe(false)
    expect(blocked.blockedReason?.key).toBe('vaxCompletableFromLabel')
  })
})

describe('sowStageOf — one stage for a sow everywhere', () => {
  it('In Gestation / Lactating / Awaiting Check / Not in Gestation', () => {
    const asB = (x: ReturnType<typeof breeding>) => x as unknown as Breeding
    expect(sowStageOf([asB(breeding({}))], TODAY)).toBe('gestation')
    expect(sowStageOf([asB(breeding({ completed: true, farrowingDate: plus(-5) }))], TODAY)).toBe('lactating')
    expect(sowStageOf([asB(breeding({ pregnancyStatus: 'pending' }))], TODAY)).toBe('awaiting')
    expect(sowStageOf([asB(breeding({ pregnancyStatus: 'unsuccessful' }))], TODAY)).toBe('none')
    expect(sowStageOf([asB(breeding({ completed: true, farrowingDate: plus(-60) }))], TODAY)).toBe('none')
    expect(sowStageOf([], TODAY)).toBe('none')
  })
})
