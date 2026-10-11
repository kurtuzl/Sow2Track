// Health shows Health Risk Assessment only; Vaccination, Medication &
// Practice has its own page (Vaccination & Care, /care).
// Same conventions as other component tests: vitest + @testing-library/react,
// the real LanguageContext `t`, and every data API mocked at the module
// boundary (no network/backend). MemoryRouter because the page uses
// useNavigate/useLocation.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SowConditionPage } from './SowConditionPage'
import { CarePage } from '../care/CarePage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as sowsApi from '../../lib/api/sows'
import * as breedingsApi from '../../lib/api/breedings'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import * as vaxApi from '../../lib/api/vaccinationRecords'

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

describe('Health and Vaccination & Care are separate pages', () => {
  it('Health: the page is Health Risk Assessment only — no tab bar', async () => {
    renderPage()
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())

    expect(screen.getByRole('heading', { name: translations.en.healthPageTitle })).toBeTruthy()
    expect(screen.getByText(translations.en.dailyConditionMonitoring)).toBeTruthy()
    expect(screen.queryByRole('button', { name: translations.en.vaccinationMedicationTabLabel })).toBeNull()
    expect(vaxApi.vaccinationRecordApi.list).not.toHaveBeenCalled()
  })

  it('Vaccination & Care: its own page with the vaccination, medication & practice planner', async () => {
    renderPage('/care')
    expect(await screen.findByRole('heading', { name: translations.en.vaccinationMedicationTabLabel })).toBeTruthy()
    expect(screen.getByText(translations.en.vaccinationMedicationSubtitle)).toBeTruthy()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    // None of Health's risk filters here.
    expect(screen.queryByText(translations.en.needsAttentionFilter)).toBeNull()
  })

  it('an old link to the former Vaccination tab opens Vaccination & Care instead', async () => {
    renderPage({ pathname: '/sow-condition', state: { tab: 'vaccination', vaxSowId: 's1' } })
    expect(await screen.findByRole('heading', { name: translations.en.vaccinationMedicationTabLabel })).toBeTruthy()
  })
})
