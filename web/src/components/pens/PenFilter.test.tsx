// The Pen filter: a menu with each pen's count, a check on the picked one,
// "No pen" last; nothing when no pen is recorded.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { PenFilter } from './PenControls'
import { NO_PEN } from '../../lib/pens'

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(en[key], values) : en[key]
const show = (ui: React.ReactNode) =>
  render(<LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>)

afterEach(cleanup)

describe('PenFilter', () => {
  it('a menu: All pens, each pen with its count, "No pen" last; picking one closes it', () => {
    const onChange = vi.fn()
    show(<PenFilter pens={['1', '1', '2', '', 'Farrowing 1']} value="" onChange={onChange} />)
    fireEvent.click(screen.getByTestId('pen-filter'))
    const opts = screen.getAllByRole('option').map((o) => o.textContent)
    expect(opts).toEqual([`${en.penFilterAll}5`, '12', '21', 'Farrowing 11', `${en.penNone}1`])
    fireEvent.click(screen.getByTestId('pen-filter-option-2'))
    expect(onChange).toHaveBeenCalledWith('2')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('the picked pen is checked; nothing at all when no pen is recorded', () => {
    show(<PenFilter pens={['1', '']} value={NO_PEN} onChange={vi.fn()} />)
    expect(screen.getByTestId('pen-filter').textContent).toBe(en.penNone)
    fireEvent.click(screen.getByTestId('pen-filter'))
    expect(screen.getByTestId('pen-filter-option-none').getAttribute('aria-selected')).toBe('true')
    cleanup()
    show(<PenFilter pens={['', '']} value="" onChange={vi.fn()} />)
    expect(screen.queryByTestId('pen-filter')).toBeNull()
  })
})
