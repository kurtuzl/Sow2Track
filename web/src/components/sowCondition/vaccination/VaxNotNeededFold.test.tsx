// Plans never done and not needed any more: one folded row under the
// timeline, tap to see each by name, with why and the day it was planned.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { VaxNotNeededFold } from './VaxNotNeededFold'
import { LanguageContext } from '../../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../../lib/i18n/translations'
import { formatDate } from '../../../lib/dates'
import type { VaccinationRecord } from '../../../lib/types'

afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}

const plan = (id: string, name: string, over: Partial<VaccinationRecord> = {}): VaccinationRecord =>
  ({
    id,
    sowId: 's1',
    breedingId: 'b1',
    type: 'piglet',
    name,
    category: 'vaccine',
    notes: '',
    timingKey: 'd28',
    scheduledDate: '2026-11-23',
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
    notNeededReason: 'sow-died',
    ...over,
  }) as VaccinationRecord

function show(records: VaccinationRecord[]) {
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <VaxNotNeededFold testId="fold" records={records} />
    </LanguageContext.Provider>,
  )
}

describe('VaxNotNeededFold', () => {
  it('folded: how many, and why; tap → each plan by name, why and when it was planned', () => {
    show([plan('a', 'Hog Cholera Vaccine'), plan('b', 'Deworming', { scheduledDate: '2026-12-02' })])
    expect(screen.getByText('2 plans not needed')).toBeTruthy()
    expect(screen.getByText(en.vaxTagSowDied)).toBeTruthy()
    expect(screen.queryByText('Hog Cholera Vaccine')).toBeNull()

    fireEvent.click(screen.getByTestId('fold-toggle'))
    expect(screen.getByText('Hog Cholera Vaccine')).toBeTruthy()
    expect(screen.getAllByText(en.vaxNotNeededSowDied)).toHaveLength(2)
    expect(screen.getByText(`Was planned ${formatDate('2026-11-23')}`)).toBeTruthy()
    // View only: no Mark done.
    fireEvent.click(screen.getByText('Hog Cholera Vaccine'))
    expect(screen.queryByTestId('vax-mark-done')).toBeNull()
  })

  it('one plan: "1 plan not needed"; none: nothing shown', () => {
    show([plan('a', 'Iron Injection', { notNeededReason: 'piglets-sold' })])
    expect(screen.getByText('1 plan not needed')).toBeTruthy()
    expect(screen.getByText(en.vaxTagPigletsSold)).toBeTruthy()
    cleanup()
    show([])
    expect(screen.queryByTestId('fold')).toBeNull()
  })
})
