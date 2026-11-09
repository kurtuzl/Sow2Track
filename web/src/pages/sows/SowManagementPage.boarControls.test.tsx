// Boars tab: the same Pen / Group by pen / Short list as the Sows tab.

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
import * as healthApi from '../../lib/api/healthAssessments'
import type { Boar, Sow } from '../../lib/types'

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
vi.mock('../../lib/api/healthAssessments', async (o) => {
  const a = await o<typeof import('../../lib/api/healthAssessments')>()
  return { ...a, healthAssessmentApi: { ...a.healthAssessmentApi, list: vi.fn() } }
})

const en = translations.en
const sow = (id: string, tagId: string, pen = '') =>
  ({ id, tagId, breed: 'Landrace', status: 'Open', archived: false, registrationDate: '2026-09-01', pen }) as unknown as Sow
const boar = (id: string, boarNumber: string, pen = '') =>
  ({ id, boarNumber, breed: 'Duroc', archived: false, idType: 'ear_tag', registrationDate: '2026-09-01', pen }) as unknown as Boar

async function openBoars() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <SowManagementPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
  await screen.findByTestId('health-issues-chip')
  fireEvent.click(screen.getByRole('button', { name: en.boars }))
  await screen.findByText('B-1')
}

beforeEach(() => {
  localStorage.clear()
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'ROSA', 'Pen 1')])
  vi.mocked(boarsApi.boarApi.list).mockResolvedValue([boar('b1', 'B-1'), boar('b2', 'B-2')])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
  vi.mocked(healthApi.healthAssessmentApi.list).mockResolvedValue([])
})
afterEach(cleanup)

describe('Boars tab — Pen, Group by pen, Short list', () => {
  it('the farm uses pens: Pen and Group by pen show even when no boar has a pen', async () => {
    await openBoars()
    expect(screen.getByTestId('pen-filter')).toBeTruthy()
    expect(screen.getByRole('switch', { name: en.groupByPen })).toBeTruthy()
    expect(screen.getByTestId('short-list')).toBeTruthy()
    expect(screen.queryByTestId('health-issues-chip')).toBeNull()
  })

  it('a farm with no pens at all: only Short list (same as Sows)', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'ROSA')])
    await openBoars()
    expect(screen.queryByTestId('pen-filter')).toBeNull()
    expect(screen.getByTestId('short-list')).toBeTruthy()
  })

  it('Short list: one row per boar, tap for his real card, Hide closes it; separate from the Sows switch', async () => {
    await openBoars()
    fireEvent.click(screen.getByTestId('short-list'))
    expect(screen.getByText(formatTranslation(en.shortListCountBoars, { n: 2 }))).toBeTruthy()
    expect(within(screen.getByTestId('boar-row-b1')).getByTestId('boar-row-status').textContent).toBe(
      `${en.activeBoarBadge} · ${en.boarCardNotUsed}`,
    )
    expect(screen.queryByTestId('boar-card-work')).toBeNull()

    fireEvent.click(screen.getByTestId('boar-row-b1'))
    expect(screen.getByTestId('boar-card-work')).toBeTruthy()
    expect(screen.getByTestId('boar-row-b2')).toBeTruthy()
    fireEvent.click(screen.getByTestId('short-hide-b1'))
    expect(screen.getByTestId('boar-row-b1')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: en.sows }))
    expect(screen.getByTestId('short-list').getAttribute('aria-checked')).toBe('false')
  })
})
