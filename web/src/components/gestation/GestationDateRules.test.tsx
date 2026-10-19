// Gestation date rules on Web (same as Mobile + the server): the overdue
// countdown ("Overdue · N days") with progress text capped at the cycle
// length, no confirming a breeding whose date hasn't arrived yet, and date
// pickers bounded to Philippine "today" (and to the breeding / unsuccessful
// attempt date where relevant).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { GestationCard } from './GestationCard'
import { PendingBreedingCard } from './PendingBreedingCard'
import { BreedingFormModal } from './BreedingFormModal'
import { EditBreedingModal } from './EditBreedingModal'
import { FarrowingResultModal } from './FarrowingResultModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { formatDisplayDate, getTodayString, parseISODate, toISODate } from '../../lib/dates'
import { cappedGestationDay, farrowingCountdownLabel } from '../../lib/gestation'
import type { Breeding } from '../../lib/types'

// Capture the props each DateField is rendered with (label → min/max).
const dateFieldProps = vi.hoisted(() => [] as { label?: string; minDate?: string; maxDate?: string }[])
vi.mock('../ui/DateField', () => ({
  DateField: (props: { label?: string; minDate?: string; maxDate?: string }) => {
    dateFieldProps.push(props)
    return <div data-testid="date-field">{props.label}</div>
  },
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}

function plusDays(n: number): string {
  const d = parseISODate(getTodayString())
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

const breeding = (over: Partial<Breeding> = {}): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'SOW-01',
    breed: 'Landrace',
    breedingDate: plusDays(-132),
    gestationDays: 114,
    expectedFarrowingDate: plusDays(-18),
    boarId: 'bo1',
    notes: '',
    pregnancyStatus: 'confirmed',
    breedingAttempts: [],
    completed: false,
    ...over,
  }) as Breeding

function renderWithLang(ui: React.ReactNode) {
  const lang = { language: 'en' as const, setLanguage: vi.fn(async () => {}), t }
  return render(<LanguageContext.Provider value={lang}>{ui}</LanguageContext.Provider>)
}

const lastField = (label: string) => [...dateFieldProps].reverse().find((p) => p.label === label)!

afterEach(() => {
  cleanup()
  dateFieldProps.length = 0
})

describe('gestation helpers', () => {
  it('farrowingCountdownLabel: days left, due today, overdue by N days', () => {
    expect(farrowingCountdownLabel(84, t)).toBe('84 days left')
    expect(farrowingCountdownLabel(0, t)).toBe(en.dueToday)
    expect(farrowingCountdownLabel(-1, t)).toBe('Overdue · 1 day')
    expect(farrowingCountdownLabel(-18, t)).toBe('Overdue · 18 days')
  })

  it('cappedGestationDay: never past the cycle length or below 0', () => {
    expect(cappedGestationDay(30, 114)).toBe(30)
    expect(cappedGestationDay(132, 114)).toBe(114)
    expect(cappedGestationDay(-5, 114)).toBe(0)
  })
})

describe('GestationCard — overdue pregnancy', () => {
  it('shows "18 days late", a 100% bar and capped "114 of 114 days · Week 17 of 17"', () => {
    renderWithLang(<GestationCard breeding={breeding()} onEdit={vi.fn()} onDelete={vi.fn()} onFarrowed={vi.fn()} />)
    expect(screen.getByTestId('farrowing-countdown-pill').textContent).toBe('18 days late — not farrowed yet')
    expect(screen.getByText('100%')).toBeTruthy()
    const main = screen.getByTestId('gestation-card-main').textContent
    expect(main).toContain('114 of 114 days · Week 17 of 17')
    expect(main).not.toContain('132 of 114 days')
  })

  it('"Who will farrow her?" is the first row of the list right after the big number', () => {
    renderWithLang(
      <GestationCard
        breeding={breeding({ breedingDate: plusDays(-30), expectedFarrowingDate: plusDays(84) })}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onFarrowed={vi.fn()}
        caretakerSlot={<span>switch-line</span>}
      />,
    )
    const row = screen.getByTestId('gestation-card-caretaker')
    expect(row.textContent).toBe('switch-line')
    // Not in the header next to the pill: first row of the list after the big number.
    const rows = screen.getByTestId('gestation-card-rows')
    expect(rows.firstElementChild).toBe(row)
    expect(rows.previousElementSibling).toBe(screen.getByTestId('gestation-card-main'))
  })

  it('a normal pregnancy still shows days left and the real day', () => {
    renderWithLang(
      <GestationCard
        breeding={breeding({ breedingDate: plusDays(-30), expectedFarrowingDate: plusDays(84) })}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onFarrowed={vi.fn()}
      />,
    )
    // One big number (same as the Sows & Boars card) and her real day.
    expect(screen.getByTestId('farrowing-countdown-pill').textContent).toBe('84 days to farrow')
    expect(screen.getByTestId('gestation-card-main').textContent).toContain('30 of 114 days')
    // Breed only — her farrowings are on her sow card.
    expect(screen.getByTestId('gestation-card-subtitle').textContent).toBe('Landrace')
  })
})

describe('PendingBreedingCard — confirm + rebreed date rules', () => {
  const props = {
    busy: false,
    availableBoars: [],
    onUnsuccessful: vi.fn(),
    onRebreed: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
  }

  it('disables Confirm, with a hint, while the breeding date is in the future', () => {
    const onConfirm = vi.fn()
    const future = plusDays(5)
    renderWithLang(
      <PendingBreedingCard
        {...props}
        onConfirm={onConfirm}
        breeding={breeding({ breedingDate: future, pregnancyStatus: 'pending' })}
      />,
    )
    const confirm = screen.getByRole('button', { name: en.confirmPregnant }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(confirm)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByTestId('confirm-available-from').textContent).toBe(
      `Pregnancy can be confirmed from ${formatDisplayDate(future, 'en')}.`,
    )
  })

  it('before Day 18: Confirm waits, saying from when (nobody can tell before the first heat check)', () => {
    renderWithLang(
      <PendingBreedingCard
        {...props}
        onConfirm={vi.fn()}
        breeding={breeding({ breedingDate: plusDays(-5), pregnancyStatus: 'pending' })}
      />,
    )
    expect((screen.getByRole('button', { name: en.confirmPregnant }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('confirm-from-day').textContent).toBe(
      t('confirmFromDay', { date: formatDisplayDate(plusDays(13), 'en') }),
    )
    // Not pregnant waits too (unless heat was recorded) — nobody can tell yet.
    expect((screen.getByRole('button', { name: en.notPregnantButton }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('enables Confirm (no hint) from Day 18', () => {
    renderWithLang(
      <PendingBreedingCard
        {...props}
        onConfirm={vi.fn()}
        breeding={breeding({ breedingDate: plusDays(-18), pregnancyStatus: 'pending' })}
      />,
    )
    expect((screen.getByRole('button', { name: en.confirmPregnant }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByTestId('confirm-available-from')).toBeNull()
    expect(screen.queryByTestId('confirm-from-day')).toBeNull()
  })

  it('rebreed date picker runs from the unsuccessful attempt to today', () => {
    const failed = plusDays(-10)
    renderWithLang(
      <PendingBreedingCard
        {...props}
        onConfirm={vi.fn()}
        breeding={breeding({
          breedingDate: failed,
          pregnancyStatus: 'unsuccessful',
          breedingAttempts: [{ date: failed, boarId: 'bo1', result: 'unsuccessful' }],
        })}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: en.rebreedSow }))
    const field = lastField(en.newBreedingDate)
    expect(field.minDate).toBe(failed)
    expect(field.maxDate).toBe(getTodayString())
  })
})

describe('breeding + farrowing date pickers', () => {
  it('new breeding: no future dates', () => {
    renderWithLang(<BreedingFormModal open onClose={vi.fn()} onCreated={vi.fn()} availableSows={[]} availableBoars={[]} />)
    expect(lastField(en.breedingDate).maxDate).toBe(getTodayString())
  })

  it('edit breeding: from the previous failed attempt to today', () => {
    renderWithLang(
      <EditBreedingModal
        breeding={breeding({
          breedingDate: plusDays(-20),
          breedingAttempts: [
            { date: plusDays(-40), boarId: 'bo0', result: 'unsuccessful' },
            { date: plusDays(-20), boarId: 'bo1', result: 'confirmed' },
          ],
        })}
        boars={[]}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    )
    const field = lastField(en.breedingDate)
    expect(field.minDate).toBe(plusDays(-40))
    expect(field.maxDate).toBe(getTodayString())
  })

  it('farrowing result: only Day 105–125 after breeding, never after today', () => {
    renderWithLang(
      <FarrowingResultModal breeding={breeding({ breedingDate: plusDays(-115) })} onClose={vi.fn()} onSaved={vi.fn()} />,
    )
    const field = lastField(en.farrowingDate)
    expect(field.minDate).toBe(plusDays(-10))
    expect(field.maxDate).toBe(getTodayString())
  })
})
