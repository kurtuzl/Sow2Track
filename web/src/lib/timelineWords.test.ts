// The care timeline's column words follow the app language.
import { afterEach, describe, expect, it } from 'vitest'
import { setDateDisplayLanguage } from './dates'
import { SOW_COLS, timelineWords, timingLabelOf } from './vaccinationTimeline'

afterEach(() => setDateDisplayLanguage('en'))

describe('timeline words', () => {
  it('English stays as it is', () => {
    expect(timelineWords('before', 'en')).toBe('before')
    expect(timingLabelOf(SOW_COLS, '4w-bf')).toBe('4 weeks before')
  })

  it('Tagalog: "4 weeks bago", "Araw ng anak"', () => {
    setDateDisplayLanguage('tl')
    expect(timingLabelOf(SOW_COLS, '4w-bf')).toBe('4 weeks bago')
    expect(timingLabelOf(SOW_COLS, 'farrowing')).toBe('Araw ng anak')
    expect(timelineWords('after', 'tl')).toBe('pagkatapos')
  })
})
