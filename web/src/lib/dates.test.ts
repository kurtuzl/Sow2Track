// The top bar's long date follows the app language (Tagalog names too).
import { afterEach, describe, expect, it } from 'vitest'
import { formatLongDate, formatWeekday, setDateDisplayLanguage } from './dates'

afterEach(() => setDateDisplayLanguage('en'))

describe('long date', () => {
  const day = new Date(2026, 10, 8) // Sunday, November 8, 2026

  it('English: "Sunday", "November 8, 2026"', () => {
    expect(formatWeekday(day)).toBe('Sunday')
    expect(formatLongDate(day)).toBe('November 8, 2026')
  })

  it('Tagalog: "Linggo", "Nobyembre 8, 2026"', () => {
    setDateDisplayLanguage('tl')
    expect(formatWeekday(day)).toBe('Linggo')
    expect(formatLongDate(day)).toBe('Nobyembre 8, 2026')
  })
})
