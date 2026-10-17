// The sow's stage chip on Sow & Boar Management cards — same stage (and
// words) as Vaccination: a farrowed sow still nursing is "After Farrowing", not "Open".

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SowCard } from './SowCard'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import type { Breeding, Sow } from '../../lib/types'

const en = translations.en
afterEach(cleanup)

const SOW = { id: 's1', tagId: 'S-001', breed: 'Landrace', weight: '', status: 'Open', notes: '', createdAt: '2026-01-01T00:00:00.000Z' } as unknown as Sow
const breeding = (over: Partial<Breeding>): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'S-001',
    breed: 'Landrace',
    breedingDate: addDaysToDate(getTodayString(), -130),
    gestationDays: 114,
    expectedFarrowingDate: addDaysToDate(getTodayString(), -16),
    boarId: '',
    notes: '',
    pregnancyStatus: 'confirmed',
    breedingAttempts: [],
    completed: false,
    createdAt: '',
    ...over,
  }) as Breeding

function renderCard(breedings: Breeding[]) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <SowCard sow={SOW} breedings={breedings} />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

describe('SowCard — sow stage chip', () => {
  it('farrowed 16 days ago (stored status "Open") → Lactating', () => {
    renderCard([breeding({ completed: true, farrowingDate: addDaysToDate(getTodayString(), -16) })])
    const chip = screen.getByTestId('sow-stage-chip')
    expect(chip.getAttribute('data-stage')).toBe('lactating')
    expect(chip.textContent).toBe(en.lactatingSectionTitle)
  })
  it('bred, not yet confirmed → Awaiting Check; no breedings → Not in Gestation', () => {
    renderCard([breeding({ pregnancyStatus: 'pending', expectedFarrowingDate: addDaysToDate(getTodayString(), 90) })])
    expect(screen.getByTestId('sow-stage-chip').textContent).toBe(en.awaitingCheckGroup)
    cleanup()
    renderCard([])
    expect(screen.getByTestId('sow-stage-chip').textContent).toBe(en.notInGestationSectionTitle)
  })
})

describe('SowCard — Lactating shows her lactation, not the gestation bar', () => {
  it('day of lactation and weaning date', () => {
    const farrowed = addDaysToDate(getTodayString(), -16)
    renderCard([breeding({ completed: true, farrowingDate: farrowed })])
    const box = screen.getByTestId('sow-card-lactation')
    expect(box.textContent).toContain(formatTranslation(en.dayXofY, { day: 16, total: 30 }))
    // Her planned weaning (30 days after): "14 days to weaning".
    expect(box.textContent).toContain('14 days to weaning')
  })
  it('not lactating: no lactation box', () => {
    renderCard([])
    expect(screen.queryByTestId('sow-card-lactation')).toBeNull()
  })
})
