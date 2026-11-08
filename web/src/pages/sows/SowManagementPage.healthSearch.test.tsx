// Revision Matrix: "Include a search feature that will filter sows with health
// issues." — Sows & Boars: "Health issues" shows only the sows with a problem
// (with her health badge), and the search finds a sow by a sign of her last check.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SowManagementPage } from './SowManagementPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type Language, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import * as healthApi from '../../lib/api/healthAssessments'
import type { HealthAssessment, Sow } from '../../lib/types'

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
const sow = (id: string, tagId: string) =>
  ({ id, tagId, breed: 'Landrace', status: 'Open', archived: false, registrationDate: '2026-09-01' }) as unknown as Sow
const check = (sowId: string, riskLevel: HealthAssessment['riskLevel'], codes: string[], date = '2026-11-01') =>
  ({
    id: `a-${sowId}-${date}`, sowId, sowNumber: sowId, assessmentDate: date, createdAt: `${date}T08:00:00Z`,
    riskLevel, indicatorCodes: codes, riskIndicators: [],
  }) as unknown as HealthAssessment

function renderPage(language: Language = 'en') {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = translations[language][key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language, setLanguage: vi.fn(async () => {}), t }}>
        <SowManagementPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'ROSA'), sow('s2', 'LUNA'), sow('s3', 'BELLA')])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
  vi.mocked(healthApi.healthAssessmentApi.list).mockResolvedValue([
    check('s1', 'high', ['appetite.reduced']),
    // LUNA had a problem, but her latest check is fine.
    check('s2', 'medium', ['body.thin'], '2026-10-01'),
    check('s2', 'low', [], '2026-11-02'),
  ])
})
afterEach(cleanup)

describe('Sows & Boars — Health issues + search by sign', () => {
  it('Health issues: only sows whose last check has a problem, each with her health badge; tap again for all', async () => {
    renderPage()
    const chip = await screen.findByTestId('health-issues-chip')
    expect(chip.textContent).toBe(`${en.healthIssuesChip}1`)
    expect(screen.queryAllByTestId('sow-health-badge')).toHaveLength(0)

    fireEvent.click(chip)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('ROSA')).toBeTruthy()
    expect(screen.queryByText('LUNA')).toBeNull()
    expect(screen.queryByText('BELLA')).toBeNull()
    expect(screen.getByTestId('sow-health-badge').textContent).toBe(en.attentionShort)

    fireEvent.click(chip)
    expect(screen.getByText('LUNA')).toBeTruthy()
    expect(screen.getByText('BELLA')).toBeTruthy()
  })

  it('the search finds a sow by a sign of her last check — in English or Tagalog, whatever the app language', async () => {
    renderPage('tl')
    const box = await screen.findByPlaceholderText(translations.tl.searchSowPlaceholder)
    for (const word of ['appetite', 'eating', 'kinakain']) {
      fireEvent.change(box, { target: { value: word } })
      expect(screen.getByText('ROSA')).toBeTruthy()
      expect(screen.queryByText('LUNA')).toBeNull()
      expect(screen.getByTestId('sow-health-badge')).toBeTruthy()
    }
    // An older sign only: not her last check — not found.
    fireEvent.change(box, { target: { value: 'thin' } })
    expect(screen.queryByText('LUNA')).toBeNull()
    // Her tag still works as before.
    fireEvent.change(box, { target: { value: 'bel' } })
    expect(screen.getByText('BELLA')).toBeTruthy()
    expect(screen.queryAllByTestId('sow-health-badge')).toHaveLength(0)
  })

  it('no chip on the Boars tab', async () => {
    renderPage()
    await screen.findByTestId('health-issues-chip')
    fireEvent.click(screen.getByRole('button', { name: en.boars }))
    expect(screen.queryByTestId('health-issues-chip')).toBeNull()
  })
})
