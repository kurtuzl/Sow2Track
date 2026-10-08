// Readable task due dates: month-name dates in the app language, and whole
// days from today (Manila) for the relative hint.

import { describe, it, expect } from 'vitest'
import { daysFromToday, formatReadableDate, getTodayString } from './dates'

describe('formatReadableDate', () => {
  it('English: "Oct 2, 2026"', () => {
    expect(formatReadableDate('2026-10-02', 'en')).toBe('Oct 2, 2026')
  })

  it('Tagalog uses the Filipino month name', () => {
    const tl = formatReadableDate('2026-10-02', 'tl')
    expect(tl).toMatch(/2026/)
    expect(tl).toMatch(/Okt/i)
  })

  it('an invalid value is returned as-is', () => {
    expect(formatReadableDate('', 'en')).toBe('')
  })
})

describe('daysFromToday', () => {
  it('0 today, positive ahead, negative behind', () => {
    const today = getTodayString()
    const [y, m, d] = today.split('-').map(Number)
    const shift = (n: number) => {
      const dt = new Date(Date.UTC(y, m - 1, d + n))
      return dt.toISOString().slice(0, 10)
    }
    expect(daysFromToday(today)).toBe(0)
    expect(daysFromToday(shift(1))).toBe(1)
    expect(daysFromToday(shift(7))).toBe(7)
    expect(daysFromToday(shift(-6))).toBe(-6)
  })
})
