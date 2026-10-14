// A caretaker's Assigned Sows: the same four groups as Sows & Boars, from
// each sow's breeding records.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { AssignedSowsTabs } from './AssignedSowsTabs'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { Breeding, Sow } from '../../lib/types'

const en = translations.en
const sow = (id: string, tagId: string, status = 'Open') =>
  ({ id, tagId, breed: 'Landrace', status, archived: false }) as unknown as Sow
const bred = (sowId: string, over: Partial<Breeding>): Breeding =>
  ({
    id: `b-${sowId}`, sowId, sowNumber: sowId, breed: 'Landrace', breedingDate: addDaysToDate(getTodayString(), -10),
    gestationDays: 114, expectedFarrowingDate: addDaysToDate(getTodayString(), 104), boarId: '', notes: '',
    pregnancyStatus: 'pending', breedingAttempts: [], completed: false, createdAt: '2026-10-01',
    ...over,
  }) as Breeding

function renderTabs(sows: Sow[], breedings: Breeding[]) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <AssignedSowsTabs sows={sows} breedings={breedings} viewportClassName="h-40" listClassName="space-y-2" />
    </LanguageContext.Provider>,
  )
}

afterEach(cleanup)

describe('AssignedSowsTabs', () => {
  it('In Gestation / Awaiting Check / After Farrowing / Open, each with its sows', () => {
    const farrowed = addDaysToDate(getTodayString(), -5)
    renderTabs(
      [sow('s1', 'PREGNANT'), sow('s2', 'WAITING'), sow('s3', 'NURSING'), sow('s4', 'FREE')],
      [
        bred('s1', { pregnancyStatus: 'confirmed' }),
        bred('s2', { pregnancyStatus: 'pending' }),
        bred('s3', {
          pregnancyStatus: 'confirmed', completed: true, farrowingDate: farrowed,
          breedingDate: addDaysToDate(farrowed, -114),
        }),
      ],
    )
    expect(screen.getByTestId('assigned-sows-tab-gestation').textContent).toBe(`${en.inGestation} (1)`)
    expect(screen.getByTestId('assigned-sows-tab-awaiting').textContent).toBe(`${en.awaitingCheckGroup} (1)`)
    expect(screen.getByTestId('assigned-sows-tab-lactating').textContent).toBe(`${en.lactatingSectionTitle} (1)`)
    expect(screen.getByTestId('assigned-sows-tab-open').textContent).toBe(`${en.openStatus} (1)`)

    expect(screen.getByText('PREGNANT')).toBeTruthy()
    fireEvent.click(screen.getByTestId('assigned-sows-tab-awaiting'))
    expect(screen.getByText('WAITING')).toBeTruthy()
    expect(screen.queryByText('PREGNANT')).toBeNull()
    fireEvent.click(screen.getByTestId('assigned-sows-tab-lactating'))
    expect(screen.getByText('NURSING')).toBeTruthy()
    fireEvent.click(screen.getByTestId('assigned-sows-tab-open'))
    expect(screen.getByText('FREE')).toBeTruthy()
  })

  it('an empty group says so', () => {
    renderTabs([sow('s4', 'FREE')], [])
    fireEvent.click(screen.getByTestId('assigned-sows-tab-awaiting'))
    expect(screen.getByText(en.noAssignedSowsAwaiting)).toBeTruthy()
  })
})
