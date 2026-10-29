// Login page → "Can't get in?" → "Request help from the team": a short form
// (no login) that lands in the team's Admin page. No example phone number.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginHelpBox } from './LoginHelpBox'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as adminApi from '../../lib/api/admin'

vi.mock('../../lib/api/admin', async (o) => {
  const a = await o<typeof import('../../lib/api/admin')>()
  return { ...a, sendHelpRequest: vi.fn(async () => ({ success: true })) }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}

function open() {
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <LoginHelpBox />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByTestId('login-help'))
}

describe('Request help from the team', () => {
  it('the help window shows only the team email (no example phone number)', () => {
    open()
    expect(screen.getByText('sow2track.capstone@outlook.ph')).toBeTruthy()
    expect(screen.queryByText('(02) 8888-6236')).toBeNull()
  })

  it('needs a name and an email they can open now; then sends and says where the team replies', async () => {
    open()
    fireEvent.click(screen.getByTestId('login-help-request'))
    expect(screen.getByTestId('help-request-form')).toBeTruthy()
    fireEvent.click(screen.getByTestId('help-request-send'))
    expect(screen.getByText(en.helpReqNeedName)).toBeTruthy()
    expect(screen.getByText(en.helpReqNeedEmail)).toBeTruthy()
    expect(adminApi.sendHelpRequest).not.toHaveBeenCalled()

    fireEvent.change(document.getElementById('help-req-name')!, { target: { value: 'Ramon Dela Cruz' } })
    fireEvent.change(document.getElementById('help-req-farm')!, { target: { value: 'Demo Farm' } })
    fireEvent.change(document.getElementById('help-req-old')!, { target: { value: 'ramon.farm@yahoo.com' } })
    fireEvent.change(document.getElementById('help-req-contact')!, { target: { value: 'ramondelacruz@gmail.com' } })
    fireEvent.click(screen.getByTestId('help-request-send'))
    await waitFor(() =>
      expect(adminApi.sendHelpRequest).toHaveBeenCalledWith({
        name: 'Ramon Dela Cruz',
        farmName: 'Demo Farm',
        oldEmail: 'ramon.farm@yahoo.com',
        contactEmail: 'ramondelacruz@gmail.com',
        message: '',
      }),
    )
    expect((await screen.findByTestId('help-request-sent')).textContent).toContain('ramondelacruz@gmail.com')
  })
})
