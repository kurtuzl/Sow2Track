// Confirming a pregnancy plans "Transfer to Farrowing Pen" on the server —
// the sow's card must show it right away, without a page refresh.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import type { Breeding, VaccinationRecord } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn(), confirm: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/boars')>()
  return { ...actual, boarApi: { ...actual.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', () => ({
  pregnancyCheckApi: { list: vi.fn(async () => []), overview: vi.fn(async () => ({ checks: [], openTasks: [] })), record: vi.fn(), remove: vi.fn() },
}))
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...actual, vaccinationRecordApi: { ...actual.vaccinationRecordApi, list: vi.fn() } }
})

const en = translations.en
const today = getTodayString()

const PENDING: Breeding = {
  id: 'p1',
  sowId: 's-p1',
  sowNumber: 'SOW-p1',
  breed: 'Landrace',
  breedingDate: addDaysToDate(today, -25),
  gestationDays: 114,
  expectedFarrowingDate: addDaysToDate(today, 89),
  boarId: 'bo1',
  notes: '',
  pregnancyStatus: 'pending',
  breedingAttempts: [],
  completed: false,
  createdAt: '',
} as Breeding

const PEN = {
  id: 'pen',
  farmId: 'f',
  ownerId: 'o',
  sowId: 's-p1',
  breedingId: 'p1',
  type: 'sow',
  name: 'Transfer to Farrowing Pen',
  category: 'practice',
  notes: '',
  timingKey: '7d-bf',
  scheduledDate: addDaysToDate(today, 82),
  completed: false,
  completedDate: null,
  completedBy: null,
  completionNotes: null,
  isAdHoc: false,
  createdAt: '',
  updatedAt: '',
} as unknown as VaccinationRecord

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockReset().mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([PENDING])
  vi.mocked(breedingsApi.breedingApi.confirm).mockReset().mockResolvedValue({ ...PENDING, pregnancyStatus: 'confirmed' })
  // Before confirming there's no plan; the server creates it on confirm.
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValueOnce([]).mockResolvedValue([PEN])
})
afterEach(cleanup)

describe('GestationPage — Confirm Pregnancy shows the farrowing pen plan', () => {
  it('reloads the plans after confirming, so the card shows "Move to farrowing pen" straight away', async () => {
    const t = (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    }
    render(
      <MemoryRouter>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
          <GestationPage />
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
    const section = screen.getByTestId('awaiting-section')
    fireEvent.click(within(section).getByRole('button', { name: en.confirmPregnant }))
    // No heat check recorded yet — the Owner can still confirm.
    fireEvent.click(await screen.findByRole('button', { name: en.confirmAnyway }))

    await waitFor(() => expect(breedingsApi.breedingApi.confirm).toHaveBeenCalledWith('p1'))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalledTimes(2))

    fireEvent.click(screen.getByTestId('gestation-tab-gestation'))
    const line = await screen.findByTestId('gestation-card-pen-transfer')
    expect(within(line).getByTestId('pen-transfer-head').textContent).toMatch(/^Move to farrowing pen on /)
  })
})
