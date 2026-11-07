// Notification Settings → "Pop-ups on this computer": turn on (the browser
// asks once), on (Send a test / Turn off here), blocked (where to allow it),
// and a quiet line when this browser or site can't.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as webPush from '../../lib/webPush'
import { WebPushBox } from './WebPushBox'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/webPush', () => ({
  webPushState: vi.fn(),
  isBrave: vi.fn(async () => false),
  turnOnWebPush: vi.fn(),
  turnOffWebPush: vi.fn(async () => {}),
  showTestPopUp: vi.fn(async () => {}),
}))

const en = translations.en
const withLanguage = (ui: ReactNode) => {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  return render(<LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>)
}
const box = () => screen.getByTestId('web-push-box')

beforeEach(() => vi.mocked(webPush.isBrave).mockResolvedValue(false))
afterEach(cleanup)

describe('Pop-ups on this computer', () => {
  it('off: "Turn on pop-ups" — the browser asks; allowed: on, with a test pop-up', async () => {
    vi.mocked(webPush.webPushState).mockResolvedValue('off')
    vi.mocked(webPush.turnOnWebPush).mockResolvedValue('on')
    withLanguage(<WebPushBox />)
    await waitFor(() => expect(box().dataset.state).toBe('off'))
    expect(box().textContent).toContain(en.wpOffDesc)
    fireEvent.click(screen.getByTestId('web-push-on'))
    await waitFor(() => expect(box().dataset.state).toBe('on'))
    expect(box().textContent).toContain(en.wpOnDesc)
    expect(webPush.showTestPopUp).toHaveBeenCalledWith(en.wpTestTitle, en.wpTestBody)
    // Turn off here.
    fireEvent.click(screen.getByTestId('web-push-off'))
    await waitFor(() => expect(box().dataset.state).toBe('off'))
    expect(webPush.turnOffWebPush).toHaveBeenCalled()
  })

  it('blocked by the site setting: says where to allow it; Brave says its own setting', async () => {
    vi.mocked(webPush.webPushState).mockResolvedValue('blocked')
    withLanguage(<WebPushBox />)
    await waitFor(() => expect(box().dataset.state).toBe('blocked'))
    expect(box().textContent).toContain(en.wpBlockedSite)
    cleanup()
    vi.mocked(webPush.webPushState).mockResolvedValue('off')
    vi.mocked(webPush.turnOnWebPush).mockResolvedValue('pushServiceOff')
    withLanguage(<WebPushBox />)
    await waitFor(() => expect(box().dataset.state).toBe('off'))
    fireEvent.click(screen.getByTestId('web-push-on'))
    await waitFor(() => expect(box().dataset.state).toBe('pushServiceOff'))
    expect(box().textContent).toContain(en.wpBraveOff)
  })

  it("can't here: one quiet line, no button", async () => {
    vi.mocked(webPush.webPushState).mockResolvedValue('unsupported')
    withLanguage(<WebPushBox />)
    await waitFor(() => expect(box().textContent).toContain(en.wpUnsupported))
    expect(screen.queryByTestId('web-push-on')).toBeNull()
  })
})
