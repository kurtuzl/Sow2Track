// The sow card (Sows & Boars) — same as Mobile's: her name and litters, where
// she is in her cycle, her next care on one line, then her history as one
// small grey line (empty facts left out).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SowCard } from './SowCard'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate as addDays } from '../../lib/vaccinationTimeline'
import type { Breeding, Sow } from '../../lib/types'

const en = translations.en
const SOW = {
  id: 's1', tagId: 'AYUN', breed: 'Landrace', status: 'Open', archived: false, weight: '69',
  createdAt: '2026-08-28T00:00:00.000Z', previousGestationDays: 115,
} as unknown as Sow
const breeding = (over: Partial<Breeding>): Breeding =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: addDays(getTodayString(), -10),
    gestationDays: 114, expectedFarrowingDate: addDays(getTodayString(), 104), boarId: '', notes: '',
    pregnancyStatus: 'pending', breedingAttempts: [], completed: false, createdAt: '2026-10-01',
    ...over,
  }) as Breeding

function renderCard(breedings: Breeding[], sow: Sow = SOW) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <SowCard sow={sow} breedings={breedings} />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('SowCard', () => {
  it('pregnant: big "N days to farrow", due date, bar; litters under her name', () => {
    renderCard([breeding({ pregnancyStatus: 'confirmed' })])
    // Only what's recorded — never "First-time mother".
    expect(screen.getByTestId('sow-card-subtitle').textContent).toBe('Landrace · No farrowings recorded')
    const stage = screen.getByTestId('sow-card-stage')
    expect(stage.textContent).toContain('Day 10 of 114')
    // One big number: "104 days to farrow" (her due date beside it).
    expect(screen.getByTestId('sow-card-due').textContent).toBe('104 days to farrow')
    expect(stage.textContent).toMatch(/Due [A-Z][a-z]{2} \d+/)
  })

  it('history: one grey line — last farrowed (with previous gestation), weight, added; nothing empty', () => {
    renderCard([
      breeding({ id: 'b0', completed: true, pregnancyStatus: 'confirmed', farrowingDate: '2026-05-01' }),
      breeding({ pregnancyStatus: 'confirmed' }),
    ])
    expect(screen.getByTestId('sow-card-subtitle').textContent).toBe('Landrace · 1 farrowing')
    // Small facts with icons: last farrowed, weight, registered.
    expect(screen.getAllByTestId('sow-card-history-fact').map((f) => f.textContent)).toEqual([
      'Last farrowed May 1, 2026',
      '69 kg',
      'Registered Aug 28, 2026',
    ])
  })

  it('no weight, no litters: just when she was added — no "Not recorded" / "No previous record"', () => {
    renderCard([], { ...SOW, weight: '', previousGestationDays: null } as unknown as Sow)
    const history = screen.getByTestId('sow-card-history').textContent
    expect(history).toBe('Registered Aug 28, 2026')
    expect(history).not.toContain(en.notRecorded)
  })

  it('waiting for her check: when she was bred, and what to do next', () => {
    renderCard([breeding({ pregnancyStatus: 'pending' })])
    const stage = screen.getByTestId('sow-card-stage').textContent
    expect(stage).toContain('Day 10')
    expect(stage).toMatch(/Bred [A-Z][a-z]{2} \d+/)
    expect(screen.getByTestId('sow-card-heat-timeline')).toBeTruthy()
    expect(screen.getByTestId('sow-card-waiting-next').textContent).toMatch(/^Check her for heat from .+ \(Day 18\)$/)
  })

  it('a failed breeding is not a pregnancy: Ready for breeding', () => {
    renderCard([breeding({ pregnancyStatus: 'unsuccessful' })])
    expect(screen.getByTestId('sow-card-stage').textContent).toBe(en.readyForBreeding)
  })
})
