// Health shows Health Risk Assessment only; Vaccination, Medication &
// Practice has its own page (Vaccination & Care, /care).
// Same conventions as other component tests: vitest + @testing-library/react,
// the real LanguageContext `t`, and every data API mocked at the module
// boundary (no network/backend). MemoryRouter because the page uses
// useNavigate/useLocation.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SowConditionPage } from './SowConditionPage'
import { CarePage } from '../care/CarePage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import type { HealthAssessment, Sow } from '../../lib/types'
import * as sowsApi from '../../lib/api/sows'
import * as breedingsApi from '../../lib/api/breedings'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import * as vaxApi from '../../lib/api/vaccinationRecords'

// The assessment form reads the signed-in user (for 'Assessed by').
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: null, profile: null }) }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return {
    ...actual,
    taskApi: {
      ...actual.taskApi,
      listCaretakerManagement: vi.fn(async () => []),
      list: vi.fn(async () => []),
      create: vi.fn(),
      update: vi.fn(),
    },
  }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn(async () => []) } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...actual, vaccinationRecordApi: { ...actual.vaccinationRecordApi, list: vi.fn() } }
})

function renderPage(entry: string | { pathname: string; state: unknown } = '/sow-condition') {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <LanguageContext.Provider value={langValue}>
        <Routes>
          <Route path="/sow-condition" element={<SowConditionPage />} />
          <Route path="/care" element={<CarePage />} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([])
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockReset().mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
})

afterEach(() => {
  cleanup()
})

const sow = (id: string, tagId: string, pen = '') =>
  ({ id, tagId, breed: 'Duroc', status: 'Open', archived: false, registrationDate: '2026-09-01', pen }) as unknown as Sow
const check = (sowId: string, riskLevel: HealthAssessment['riskLevel'], codes: string[]) =>
  ({
    id: `a-${sowId}`, sowId, sowNumber: sowId, assessmentDate: '2026-11-01', createdAt: '2026-11-01T08:00:00Z',
    riskLevel, indicatorCodes: codes, riskIndicators: codes, actionTaken: '',
  }) as unknown as HealthAssessment
const en = translations.en
const cards = () => screen.queryAllByTestId(/^health-card-/).map((c) => c.getAttribute('data-testid'))

describe('Health — search + Health issues', () => {
  beforeEach(() => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'ROSA', 'Pen 1'), sow('s2', 'LUNA', 'Pen 2'), sow('s3', 'BELLA', 'Pen 2')])
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([
      check('s1', 'high', ['appetite.reduced', 'body.thin']),
      check('s2', 'medium', ['behavior.restless']),
      check('s3', 'low', []),
    ])
  })

  it('Health issues: only Attention + Monitoring; tap again for all', async () => {
    renderPage()
    const chip = await screen.findByTestId('health-issues-chip')
    expect(chip.textContent).toBe(`${en.healthIssuesChip}2`)
    expect(cards()).toHaveLength(3)
    fireEvent.click(chip)
    expect(cards().sort()).toEqual(['health-card-s1', 'health-card-s2'])
    fireEvent.click(chip)
    expect(cards()).toHaveLength(3)
  })

  it('typing a sow (tag or pen) shows only her', async () => {
    renderPage()
    const box = await screen.findByTestId('health-search')
    fireEvent.change(box, { target: { value: 'luna' } })
    expect(cards()).toEqual(['health-card-s2'])
    fireEvent.change(box, { target: { value: 'pen 2' } })
    expect(cards().sort()).toEqual(['health-card-s2', 'health-card-s3'])
    expect(screen.queryByTestId('health-search-line')).toBeNull()
  })

  it('typing a problem shows the sows whose last check has it, the sign first and marked, and how many', async () => {
    renderPage()
    const box = await screen.findByTestId('health-search')
    fireEvent.change(box, { target: { value: 'thin' } })
    expect(cards()).toEqual(['health-card-s1'])
    const signs = screen.getByTestId('health-signs-s1')
    expect(signs.querySelector('mark')?.textContent?.toLowerCase()).toBe('thin')
    // The found sign comes first.
    expect(signs.textContent).toMatch(new RegExp(`${en.signBodyThin} · ${en.signAppetiteReduced}`))
    expect(screen.getByTestId('health-search-line').textContent).toBe(
      formatTranslation(en.healthSearchFoundOne, { w: 'thin' }),
    )
    fireEvent.change(box, { target: { value: 'zzz' } })
    expect(cards()).toHaveLength(0)
    expect(screen.getByTestId('health-search-line').textContent).toBe(formatTranslation(en.healthSearchNone, { w: 'zzz' }))
    // The empty message spans the whole row (not one card column).
    expect(screen.getByTestId('health-empty').className).toContain('col-span-full')
  })
})
