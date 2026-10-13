// Farrowing page (Owner): confirmed pregnancies, soonest first, grouped by who
// records them; "Allow all assigned caretakers" turns every assigned one on.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FarrowingPage } from './FarrowingPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Breeding, Caretaker, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn(), setFarrowingHandler: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (o) => {
  const a = await o<typeof import('../../lib/api/caretakers')>()
  return { ...a, caretakerApi: { ...a.caretakerApi, list: vi.fn() } }
})
afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const b = (id: string, sowId: string, tag: string, due: string, handler: string | null = null, over: Partial<Breeding> = {}) =>
  ({
    id, sowId, sowNumber: tag, breedingDate: '2026-08-01', expectedFarrowingDate: due, gestationDays: 114,
    pregnancyStatus: 'confirmed', completed: false, farrowingCaretakerId: handler, breedingAttempts: [], ...over,
  }) as Breeding

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
    b('b1', 's1', 'AUG 31', '2026-12-23'),
    b('b2', 's2', 'AYUNS', '2026-10-23', 'c1'),
    b('b3', 's3', 'OCT 2', '2027-01-24'),
    b('b4', 's4', 'WAITING', '2027-02-01', null, { pregnancyStatus: 'pending' }), // not confirmed: not listed
  ])
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
    { id: 's1', assignedTo: 'c1' },
    { id: 's2', assignedTo: 'c1' },
    { id: 's3', assignedTo: null },
  ] as Sow[])
  vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker])
  vi.mocked(breedingsApi.breedingApi.setFarrowingHandler).mockReset().mockResolvedValue({} as Breeding)
})

function renderPage() {
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <FarrowingPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

describe('FarrowingPage', () => {
  it('groups confirmed pregnancies by who records them, soonest first', async () => {
    renderPage()
    const caretakerGroup = await screen.findByTestId('farrowing-caretaker-group')
    expect(within(caretakerGroup).getByText('Caretaker records (1)')).toBeTruthy()
    expect(within(caretakerGroup).getByText('AYUNS')).toBeTruthy()
    const ownerGroup = screen.getByTestId('farrowing-owner-group')
    expect(within(ownerGroup).getByText('You record (2)')).toBeTruthy()
    const tags = within(ownerGroup).getAllByRole('link').map((a) => a.textContent)
    expect(tags).toEqual(['AUG 31', 'OCT 2'])
    expect(screen.queryByText('WAITING')).toBeNull()
  })

  it('"Allow all assigned caretakers" turns on every assigned sow (not unassigned ones)', async () => {
    renderPage()
    await screen.findByTestId('farrowing-owner-group')
    fireEvent.click(screen.getByText(en.allowAllButton))
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledTimes(1))
    expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', 'c1')
  })
})
