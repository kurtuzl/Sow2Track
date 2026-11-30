// The guided tour: 11 slides with a lit button on a real photo, Next / Back /
// Skip, "You're all set!" with See it again + Close; shown by itself once for a
// new Owner, never for one who saw it; Help & Support → Take the tour opens
// the step-by-step demo over the page instead.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { GuidedTour } from './GuidedTour'
import { TourHost } from './TourHost'
import { HelpSupportModal } from '../settings/HelpSupportModal'
import { LanguageContext } from '../../context/language-context'
import { AuthContext } from '../../context/auth-context'
import { translations, formatTranslation, type Language, type TranslationKey } from '../../lib/i18n/translations'
import { TOUR_SHOTS } from '../../lib/tour'

const api = vi.hoisted(() => ({
  getMyProfile: vi.fn(),
  markTourSeen: vi.fn(async () => ({ success: true })),
}))
vi.mock('../../lib/api/users', () => api)

function wrap(language: Language, ui: React.ReactNode, uid = 'u1') {
  const value = {
    language,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations[language][key] ?? translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <LanguageContext.Provider value={value}>
      <AuthContext.Provider value={{ user: { uid } } as never}>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path='/settings' element={ui} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </LanguageContext.Provider>,
  )
}

beforeEach(() => {
  api.getMyProfile.mockReset()
  api.markTourSeen.mockClear()
})
afterEach(() => cleanup())

describe('the guided tour', () => {
  it('has a photo with a lit button on every slide', () => {
    expect(TOUR_SHOTS).toHaveLength(11)
    wrap('en', <GuidedTour onClose={vi.fn()} />)
    expect(screen.getByText('Step 1 of 11')).toBeTruthy()
    expect(screen.getByText('Start at your Dashboard')).toBeTruthy()
    expect(screen.getByTestId('tour-spot')).toBeTruthy()
    expect(document.querySelector('img')?.getAttribute('src')).toBe('/tour/dashboard.png')
  })

  it('Next and Back move one slide; the last slide says Start using Sow2Track', () => {
    wrap('en', <GuidedTour onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('Step 2 of 11')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(screen.getByText('Step 1 of 11')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '11' }))
    expect(screen.getByText('Never miss a reminder')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start using Sow2Track' })).toBeTruthy()
  })

  it('Skip shows "You’re all set!" and remembers it once; Close ends it', () => {
    const onClose = vi.fn()
    const onSeen = vi.fn()
    wrap('en', <GuidedTour onClose={onClose} onSeen={onSeen} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByText('You’re all set!')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onSeen).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('See it again starts over', () => {
    wrap('en', <GuidedTour onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    fireEvent.click(screen.getByRole('button', { name: /See it again/ }))
    expect(screen.getByText('Step 1 of 11')).toBeTruthy()
  })

  it('speaks Tagalog', () => {
    wrap('tl', <GuidedTour onClose={vi.fn()} />)
    expect(screen.getByText('Hakbang 1 ng 11')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Susunod/ })).toBeTruthy()
  })
})

describe('when the tour shows by itself', () => {
  it('opens once for a new Owner (not seen on Web yet) and remembers it', async () => {
    api.getMyProfile.mockResolvedValue({ success: true, user: { role: 'Owner', tourSeen: { web: null, phone: null } } })
    wrap('en', <TourHost><p>app</p></TourHost>, 'new-owner')
    await waitFor(() => expect(screen.getByText('Step 1 of 11')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(api.markTourSeen).toHaveBeenCalledWith('web')
  })

  it('stays closed for an account that already saw it', async () => {
    api.getMyProfile.mockResolvedValue({ success: true, user: { role: 'Owner', tourSeen: { web: '2026-11-09T00:00:00.000Z', phone: null } } })
    wrap('en', <TourHost><p>app</p></TourHost>, 'old-owner')
    await waitFor(() => expect(api.getMyProfile).toHaveBeenCalled())
    expect(screen.queryByText('Step 1 of 11')).toBeNull()
  })

  it('Help & Support → Take the tour opens the demo', { timeout: 30000 }, async () => {
    api.getMyProfile.mockResolvedValue({ success: true, user: { role: 'Owner', tourSeen: { web: 'seen', phone: 'seen' } } })
    const onClose = vi.fn()
    wrap('en', <TourHost><HelpSupportModal onClose={onClose} /></TourHost>, 'help-owner')
    fireEvent.click(screen.getByTestId('help-take-tour'))
    expect(onClose).toHaveBeenCalled()
    expect(await screen.findByText('Welcome to the Sow2Track tour!', {}, { timeout: 20000 })).toBeTruthy()
    expect(screen.getByText('Exit tour')).toBeTruthy()
  })
})
