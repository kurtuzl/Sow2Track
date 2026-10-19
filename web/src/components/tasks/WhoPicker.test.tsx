// "Who will do it?" — the one shared picker: a list going down (Me, then
// each caretaker with an optional note), a search box when there are many.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { WhoPicker } from './WhoPicker'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'

afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)

function renderPicker(names: string[], props: Partial<Parameters<typeof WhoPicker>[0]> = {}) {
  const onChange = vi.fn()
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <WhoPicker
        caretakers={names.map((name, i) => ({ id: `c${i + 1}`, name, note: i === 0 ? '2 farrowings' : undefined }))}
        value=""
        onChange={onChange}
        {...props}
      />
    </LanguageContext.Provider>,
  )
  return onChange
}

describe('WhoPicker', () => {
  it('Me first, then each caretaker with its note; tapping one picks it', () => {
    const onChange = renderPicker(['Kurtaker', 'Juan'])
    expect(screen.getByText(en.assignTo)).toBeTruthy()
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('data-testid'))).toEqual(['who-me', 'who-c1', 'who-c2'])
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('who-c1').textContent).toContain('2 farrowings')
    fireEvent.click(screen.getByTestId('who-c2'))
    expect(onChange).toHaveBeenCalledWith('c2')
    expect(screen.queryByTestId('who-search')).toBeNull()
  })

  it('no "Me" and no heading when asked', () => {
    renderPicker(['Kurtaker'], { allowMe: false, label: null })
    expect(screen.queryByTestId('who-me')).toBeNull()
    expect(screen.queryByText(en.assignTo)).toBeNull()
  })

  it('many caretakers: a search box narrows the list (Me stays)', () => {
    renderPicker(['Ana', 'Ben', 'Carlo', 'Dina', 'Ed', 'Fe', 'Gino'])
    fireEvent.change(screen.getByTestId('who-search'), { target: { value: 'di' } })
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('data-testid'))).toEqual(['who-me', 'who-c4'])
  })
})
