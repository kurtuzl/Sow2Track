// Rebreed form: return-to-heat indicator (informational only). Days elapsed
// are counted from the unsuccessful breeding to TODAY in Philippine time —
// separate from the selected rebreeding date's own "N days after" line.
// Same behavior and wording as Mobile, in English and Tagalog.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { PendingBreedingCard } from './PendingBreedingCard'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type Language, type TranslationKey } from '../../lib/i18n/translations'
import { formatReadableDate, getTodayString, parseISODate, toISODate } from '../../lib/dates'
import { returnToHeatStatus } from '../../lib/gestation'
import type { Breeding } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

function shift(date: string, n: number): string {
  const d = parseISODate(date)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// ── Pure helper ──────────────────────────────────────────────────────────

describe('returnToHeatStatus', () => {
  const failed = '2026-10-01'

  it.each([
    [0, 'before', 0],
    [17, 'before', 71],
    [18, 'window', 75],
    [24, 'window', 100],
    [25, 'beyond', 100],
  ] as const)('day %i → %s (progress %i%%)', (days, phase, progress) => {
    const s = returnToHeatStatus(failed, shift(failed, days))
    expect(s.daysElapsed).toBe(days)
    expect(s.phase).toBe(phase)
    expect(s.progress).toBe(progress)
    expect(s.windowStart).toBe('2026-10-19')
    expect(s.windowEnd).toBe('2026-10-25')
  })

  it('crosses month and year boundaries (and a leap day) on calendar dates', () => {
    expect(returnToHeatStatus('2026-12-20', '2027-01-07')).toMatchObject({
      daysElapsed: 18,
      phase: 'window',
      windowStart: '2027-01-07',
      windowEnd: '2027-01-13',
    })
    expect(returnToHeatStatus('2028-02-10', '2028-03-04')).toMatchObject({ daysElapsed: 23, phase: 'window' })
    expect(returnToHeatStatus('2026-09-30', '2026-10-25')).toMatchObject({ daysElapsed: 25, phase: 'beyond' })
  })

  it('"today" turns over at midnight Philippine time (UTC+8), not UTC', () => {
    vi.useFakeTimers()
    // Failed Oct 2 → day 17 through 11:59:59 PM PHT on Oct 19; day 18 from 12:00 AM PHT Oct 20.
    vi.setSystemTime(new Date('2026-10-18T15:59:59Z'))
    expect(returnToHeatStatus('2026-10-02')).toMatchObject({ daysElapsed: 16, phase: 'before' })
    vi.setSystemTime(new Date('2026-10-19T15:59:59Z')) // Oct 19, 11:59:59 PM PHT
    expect(returnToHeatStatus('2026-10-02')).toMatchObject({ daysElapsed: 17, phase: 'before' })
    vi.setSystemTime(new Date('2026-10-19T16:00:00Z')) // Oct 20, 12:00 AM PHT
    expect(returnToHeatStatus('2026-10-02')).toMatchObject({ daysElapsed: 18, phase: 'window' })
  })

  it('never goes below day 0 (failed date after today)', () => {
    expect(returnToHeatStatus('2026-10-12', '2026-10-10')).toMatchObject({ daysElapsed: 0, phase: 'before', progress: 0 })
  })
})

// ── Rebreed form ─────────────────────────────────────────────────────────

const breeding = (failed: string): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'SOW-01',
    breed: 'Landrace',
    breedingDate: failed,
    gestationDays: 114,
    expectedFarrowingDate: shift(failed, 114),
    boarId: 'bo1',
    notes: '',
    pregnancyStatus: 'unsuccessful',
    breedingAttempts: [{ date: failed, boarId: 'bo1', result: 'unsuccessful' }],
    completed: false,
  }) as Breeding

function openRebreed(failedDaysAgo: number, language: Language = 'en', onRebreed = vi.fn()) {
  const dict = translations[language]
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = dict[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  const failed = shift(getTodayString(), -failedDaysAgo)
  render(
    <LanguageContext.Provider value={{ language, setLanguage: vi.fn(async () => {}), t }}>
      <PendingBreedingCard
        breeding={breeding(failed)}
        busy={false}
        availableBoars={[]}
        onConfirm={vi.fn()}
        onUnsuccessful={vi.fn()}
        onRebreed={onRebreed}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    </LanguageContext.Provider>,
  )
  fireEvent.click(screen.getByRole('button', { name: dict.rebreedSow }))
  return { failed, dict, onRebreed }
}

const en = translations.en

describe('Rebreed form — return-to-heat indicator', () => {
  it.each([
    [0, 'before', en.heatChipBefore, en.heatPhaseBefore],
    [17, 'before', en.heatChipBefore, en.heatPhaseBefore],
    [18, 'window', en.heatChipWindow, en.heatPhaseWindow],
    [24, 'window', en.heatChipWindow, en.heatPhaseWindow],
    [25, 'beyond', en.heatChipBeyond, en.heatPhaseBeyond],
  ] as const)('day %i: "Day N of 18–24 days", %s chip + status, window dates and progress', (days, phase, chip, message) => {
    const { failed } = openRebreed(days)
    const box = screen.getByTestId('rebreed-heat-info')
    expect(box.dataset.phase).toBe(phase)
    expect(screen.getByTestId('heat-day').textContent).toBe(`Day ${days} of 18–24 days`)
    expect(screen.getByTestId('heat-chip').textContent).toBe(chip)
    expect(screen.getByTestId('heat-status').textContent).toBe(message)
    expect(within(box).getByText(en.heatExpectedLabel)).toBeTruthy()
    expect(screen.getByTestId('heat-window').textContent).toBe(
      `${formatReadableDate(shift(failed, 18), 'en')} – ${formatReadableDate(shift(failed, 24), 'en')}`,
    )
    expect(within(box).getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(Math.min(days, 24)))
    expect(screen.getByTestId('heat-progress').style.width).toBe(`${Math.min(100, Math.round((days / 24) * 100))}%`)
    // Informational only — the rebreed action is never disabled by it.
    expect((screen.getByRole('button', { name: en.confirmRebreed }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('days elapsed (today) and the selected date are shown as two different values', () => {
    const { failed } = openRebreed(10)
    // Enter a rebreeding date 3 days after the failed attempt (7 days ago).
    const picked = shift(failed, 3)
    const [y, m, d] = picked.split('-')
    fireEvent.change(screen.getByLabelText(new RegExp(en.newBreedingDate)), { target: { value: `${m}/${d}/${y}` } })
    const gap = screen.getByTestId('rebreed-gap')
    expect(gap.textContent).toBe(`${en.selectedRebreedDateLabel}: The selected date is 3 days after the unsuccessful attempt.`)
    expect(gap.dataset.early).toBe('true')
    // The indicator still counts to TODAY, not to the selected date.
    expect(screen.getByTestId('heat-day').textContent).toBe('Day 10 of 18–24 days')
  })

  it('same-day rebreed: allowed, labelled, and goes through unblocked', () => {
    const { onRebreed } = openRebreed(0)
    expect(screen.getByTestId('rebreed-gap').textContent).toBe(
      `${en.selectedRebreedDateLabel}: The selected date is the same day as the unsuccessful attempt.`,
    )
    fireEvent.click(screen.getByRole('button', { name: en.confirmRebreed }))
    expect(onRebreed).toHaveBeenCalledWith({ breedingDate: getTodayString(), boarId: undefined })
  })

  it('Tagalog: same indicator, translated wording', () => {
    const { dict } = openRebreed(20, 'tl')
    expect(screen.getByTestId('heat-day').textContent).toBe('Araw 20 ng 18–24 na araw')
    expect(screen.getByTestId('heat-status').textContent).toBe(dict.heatPhaseWindow)
    expect(screen.getByTestId('heat-chip').textContent).toBe('Nasa panahon ng init')
    expect(screen.getByText('Inaasahang pagbalik sa init')).toBeTruthy()
  })

  it('"Same as before" names the previous boar', () => {
    openRebreed(5)
    const select = screen.getByLabelText(en.boarOptional) as HTMLSelectElement
    expect(select.options[0].textContent).toBe('Same as before (bo1)')
    expect(select.value).toBe('')
  })
})
