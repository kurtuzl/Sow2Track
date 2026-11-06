import { describe, it, expect } from 'vitest'
import { archiveLine } from './archiveReason'
import { translations, formatTranslation, type TranslationKey } from './i18n/translations'
import type { Sow } from './types'

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(en[key], values) : en[key]
const fmt = (d: string) => d.slice(0, 10)
const sow = (over: Partial<Sow>) => ({ id: 's1', tagId: 'MAYA', archived: true, ...over }) as Sow

describe('archiveLine', () => {
  it('the day she left, what happened, and (on her page) the note', () => {
    const s = sow({ archiveReason: 'died', leftOn: '2026-11-03', archiveWhy: 'sick', archiveNote: 'Found weak', archivedAt: '2026-11-07T02:00:00.000Z' })
    expect(archiveLine(s, t, fmt)).toBe('Died 2026-11-03 · Sick')
    expect(archiveLine(s, t, fmt, true)).toBe('Died 2026-11-03 · Sick · Found weak')
    expect(archiveLine(sow({ archiveReason: 'other', leftOn: '2026-11-03' }), t, fmt)).toBe('Left 2026-11-03')
  })

  it('What happened → Other: what was typed, not the word "Other"', () => {
    const s = sow({ archiveReason: 'died', leftOn: '2026-11-03', archiveWhy: 'other', archiveNote: 'Bitten by a dog' })
    expect(archiveLine(s, t, fmt)).toBe('Died 2026-11-03 · Bitten by a dog')
    expect(archiveLine(s, t, fmt, true)).toBe('Died 2026-11-03 · Bitten by a dog')
  })

  it('archived before the date was asked: her archive day, as before', () => {
    expect(archiveLine(sow({ archiveReason: 'sold', archivedAt: '2026-11-07T02:00:00.000Z' }), t, fmt)).toBe('Archived 2026-11-07 · Sold')
  })
})
