// The Farrowing Day column when nothing is in it: before she farrows, what the
// Farrowing Result form will ask; after, that nothing was given.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { VaxTimeline } from './VaxTimeline'
import { LanguageContext } from '../../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../../lib/i18n/translations'
import { SOW_GESTATION_COLS } from '../../../lib/vaccinationTimeline'
import type { VaccinationRecord } from '../../../lib/types'

const en = translations.en
afterEach(cleanup)

function timeline(extra: Partial<Parameters<typeof VaxTimeline>[0]> = {}) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <VaxTimeline
        cols={SOW_GESTATION_COLS}
        refDate="2027-02-04"
        records={[]}
        busyId={null}
        onAddToCol={vi.fn()}
        onComplete={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        {...extra}
      />
    </LanguageContext.Provider>,
  )
}

describe('VaxTimeline — empty Farrowing Day column', () => {
  it('before she farrows: "Asked on the Farrowing Result form: Antibiotic Injection"', () => {
    timeline({ awaitingKeys: ['farrowing'] })
    const note = screen.getByTestId('vax-farrowing-asked')
    expect(note.textContent).toContain(en.vaxFarrowingAskedNote)
    expect(note.textContent).toContain('Antibiotic Injection')
    expect(screen.queryByTestId('vax-farrowing-nothing')).toBeNull()
  })

  it('planned: the card says it, no note', () => {
    const plan = {
      id: 'ab', sowId: 's1', breedingId: 'b1', type: 'sow', name: 'Antibiotic Injection', category: 'medication',
      timingKey: 'farrowing', scheduledDate: null, completed: false, notes: '',
    } as unknown as VaccinationRecord
    timeline({ awaitingKeys: ['farrowing'], records: [plan] })
    expect(screen.queryByTestId('vax-farrowing-asked')).toBeNull()
  })

  it('after she farrowed with nothing given: "Nothing given on farrowing day"', () => {
    timeline({ farrowedCycle: true })
    expect(screen.getByTestId('vax-farrowing-nothing').textContent).toBe(en.vaxFarrowingNothingGiven)
    expect(screen.queryByTestId('vax-farrowing-asked')).toBeNull()
  })
})
