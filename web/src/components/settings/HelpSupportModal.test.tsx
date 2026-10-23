// Settings → Help & Support: the real contact details, and the User Guide
// opens with its 12 topics; button names follow the chosen language.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { HelpSupportModal } from './HelpSupportModal'
import { AboutModal } from './AboutModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type Language, type TranslationKey } from '../../lib/i18n/translations'

function renderIn(language: Language, ui: React.ReactNode) {
  const value = {
    language,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations[language][key] ?? translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(<LanguageContext.Provider value={value}>{ui}</LanguageContext.Provider>)
}

afterEach(() => cleanup())

describe('Help & Support', () => {
  it('shows the real email and phone, each a link', () => {
    renderIn('en', <HelpSupportModal onClose={vi.fn()} />)
    expect(screen.getByText('sow2track.capstone@outlook.ph').closest('a')?.getAttribute('href')).toBe(
      'mailto:sow2track.capstone@outlook.ph',
    )
    expect(screen.getByText('(02) 8888-6236').closest('a')?.getAttribute('href')).toBe('tel:+63288886236')
  })

  it('opens the User Guide: 12 topics, Tasks lists the task kinds', () => {
    renderIn('en', <HelpSupportModal onClose={vi.fn()} />)
    fireEvent.click(screen.getByTestId('help-user-guide'))
    const guide = screen.getByTestId('user-guide')
    expect(within(guide).getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('guide-topic-'))).toHaveLength(12)

    fireEvent.click(screen.getByTestId('guide-topic-8'))
    expect(screen.getByText('Topic 8 of 12')).toBeTruthy()
    expect(screen.getByTestId('guide-kinds')).toBeTruthy()
  })

  it('in Tagalog, the guide uses the app’s Tagalog button names', () => {
    renderIn('tl', <HelpSupportModal onClose={vi.fn()} />)
    fireEvent.click(screen.getByTestId('help-user-guide'))
    fireEvent.click(screen.getByTestId('guide-topic-3'))
    expect(screen.getAllByText(translations.tl.newBreeding).length).toBeGreaterThan(0)
  })
})

describe('About', () => {
  it('names who made it and how to reach the team', () => {
    renderIn('en', <AboutModal onClose={vi.fn()} />)
    expect(screen.getByText('Made by APA Technologies')).toBeTruthy()
    expect(screen.getByText('Android app · invited by the owner')).toBeTruthy()
  })
})
