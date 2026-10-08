// "Assessed By" from the viewer's point of view — Owner: You / Caretaker ·
// name; Caretaker: You / Owner · name.

import { describe, it, expect } from 'vitest'
import { assessedByText } from './assessedBy'
import { translations, formatTranslation, type TranslationKey } from './i18n/translations'

const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(translations.en[key], values) : translations.en[key]

const byOwner = { submittedBy: 'owner-uid', submittedByName: 'Kurt', ownerId: 'owner-uid' }
const byCaretaker = { submittedBy: 'ct-uid', submittedByName: 'Maria', ownerId: 'owner-uid' }

describe('assessedByText', () => {
  it('Owner viewing: their own → "You"; a caretaker\'s → "Caretaker · name"', () => {
    expect(assessedByText(byOwner, 'owner-uid', t)).toBe('You')
    expect(assessedByText(byCaretaker, 'owner-uid', t)).toBe('Caretaker · Maria')
  })

  it('Caretaker viewing: their own → "You"; the owner\'s → "Owner · name"', () => {
    expect(assessedByText(byCaretaker, 'ct-uid', t)).toBe('You')
    expect(assessedByText(byOwner, 'ct-uid', t)).toBe('Owner · Kurt')
  })

  it('another caretaker\'s (e.g. before a sow was reassigned) → "Caretaker · name"', () => {
    expect(assessedByText(byCaretaker, 'other-ct-uid', t)).toBe('Caretaker · Maria')
  })

  it('a missing name falls back to "—"', () => {
    expect(assessedByText({ ...byCaretaker, submittedByName: '' }, 'owner-uid', t)).toBe('Caretaker · —')
  })
})
