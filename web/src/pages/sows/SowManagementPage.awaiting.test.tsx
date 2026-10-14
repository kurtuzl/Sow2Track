// Sows & Boars: a sow bred and waiting for her pregnancy check has her own
// card and tab (Awaiting Check), so Open is only the sows ready for breeding.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SowManagementPage } from './SowManagementPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import type { Breeding, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (o) => {
  const a = await o<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...a, vaccinationRecordApi: { ...a.vaccinationRecordApi, list: vi.fn() } }
})

const en = translations.en
const sow = (id: string, tagId: string) =>
  ({ id, tagId, breed: 'Landrace', status: 'Open', archived: false, registrationDate: '2026-09-01' }) as unknown as Sow
const bred = (id: string, sowId: string, status: Breeding['pregnancyStatus']): Breeding =>
  ({
    id, sowId, sowNumber: sowId, breed: 'Landrace', breedingDate: '2026-10-01', gestationDays: 114,
    expectedFarrowingDate: '2027-01-23', boarId: '', notes: '', pregnancyStatus: status,
    breedingAttempts: [], completed: false, createdAt: '2026-10-01',
  }) as Breeding

function renderPage() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <SowManagementPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
    sow('s1', 'PREGNANT'),
    sow('s2', 'WAITING'),
    sow('s3', 'FREE'),
  ])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
    bred('b1', 's1', 'confirmed'),
    bred('b2', 's2', 'pending'),
  ])
  vi.mocked(boarsApi.boarApi.list).mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
})
afterEach(cleanup)

describe('Sows & Boars — Awaiting Check is separate from Open', () => {
  it('a bred sow waiting for her check is under Awaiting Check, not Open', async () => {
    renderPage()
    const awaitingTab = await screen.findByRole('button', { name: `${en.awaitingCheckGroup} (1)` })
    expect(screen.getByRole('button', { name: `${en.openStatus} (1)` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `${en.inGestation} (1)` })).toBeTruthy()
    // Its own stat card at the top (same look as the Tasks page's).
    expect(screen.getByTestId('sow-stats').textContent).toContain(`1${en.awaitingCheckGroup}`)

    fireEvent.click(awaitingTab)
    expect(screen.getByText('WAITING')).toBeTruthy()
    expect(screen.queryByText('FREE')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: `${en.openStatus} (1)` }))
    expect(screen.getByText('FREE')).toBeTruthy()
    expect(screen.queryByText('WAITING')).toBeNull()
  })

  it('no one waiting: the Awaiting Check tab says so', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([bred('b1', 's1', 'confirmed')])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: `${en.awaitingCheckGroup} (0)` }))
    expect(screen.getByText(en.noAwaitingSowsMessage)).toBeTruthy()
    expect(within(document.body).queryByText('WAITING')).toBeNull()
  })
})
