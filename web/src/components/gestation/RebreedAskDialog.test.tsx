// Right after "Mark as lost": rebreed her now, or not yet.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { RebreedAskDialog } from './RebreedAskDialog'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'

afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}

function open() {
  const on = { onRebreed: vi.fn(), onNotYet: vi.fn() }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <RebreedAskDialog sowTag="Bella" {...on} />
    </LanguageContext.Provider>,
  )
  return on
}

describe('RebreedAskDialog', () => {
  it('asks, with the two choices; each calls its own action', () => {
    const on = open()
    expect(screen.getByText('Breed Bella again?')).toBeTruthy()
    // One text for every case: breed her when she shows heat signs.
    expect(screen.getByText(en.askRebreedBody)).toBeTruthy()
    expect(screen.queryByTestId('rebreed-ask-cull')).toBeNull()
    fireEvent.click(screen.getByTestId('rebreed-ask-rebreed'))
    fireEvent.click(screen.getByTestId('rebreed-ask-not-yet'))
    expect(on.onRebreed).toHaveBeenCalledTimes(1)
    expect(on.onNotYet).toHaveBeenCalledTimes(1)
  })
})
