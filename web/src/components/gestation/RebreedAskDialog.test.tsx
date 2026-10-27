// Right after "Mark as lost": rebreed her now, not yet, or sell / cull her.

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

function open(inHeat: boolean) {
  const on = { onRebreed: vi.fn(), onNotYet: vi.fn(), onCull: vi.fn() }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <RebreedAskDialog sowTag="Bella" inHeat={inHeat} {...on} />
    </LanguageContext.Provider>,
  )
  return on
}

describe('RebreedAskDialog', () => {
  it('asks, with the three choices; each calls its own action', () => {
    const on = open(false)
    expect(screen.getByText('Breed Bella again?')).toBeTruthy()
    expect(screen.getByText(en.askRebreedBody)).toBeTruthy()
    fireEvent.click(screen.getByTestId('rebreed-ask-rebreed'))
    fireEvent.click(screen.getByTestId('rebreed-ask-not-yet'))
    fireEvent.click(screen.getByTestId('rebreed-ask-cull'))
    expect(on.onRebreed).toHaveBeenCalledTimes(1)
    expect(on.onNotYet).toHaveBeenCalledTimes(1)
    expect(on.onCull).toHaveBeenCalledTimes(1)
  })

  it('came back into heat: says she can be bred today', () => {
    open(true)
    expect(screen.getByText(en.askRebreedBodyHeat)).toBeTruthy()
  })
})
