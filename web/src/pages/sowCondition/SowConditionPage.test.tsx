// Phase 2 (Vaccination & Medication Web UI) — Health tab-switching test.
// Same conventions as other component tests: vitest + @testing-library/react,
// the real LanguageContext `t`, and every data API mocked at the module
// boundary (no network/backend). MemoryRouter because the page uses
// useNavigate/useLocation.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SowConditionPage } from './SowConditionPage'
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

function renderPage() {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <MemoryRouter initialEntries={['/sow-condition']}>
      <LanguageContext.Provider value={langValue}>
        <SowConditionPage />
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

describe('SowConditionPage — Health tab bar', () => {
  it('renames the page header to "Health" and shows both tabs', async () => {
    renderPage()
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())

    expect(screen.getByRole('heading', { name: translations.en.healthPageTitle })).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.healthRiskAssessmentTitle })).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.vaccinationMedicationTabLabel })).toBeTruthy()
  })

  it('defaults to the Health Risk Assessment tab (unchanged behavior)', async () => {
    renderPage()
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())

    expect(screen.getByText(translations.en.dailyConditionMonitoring)).toBeTruthy()
    expect(screen.queryByText(translations.en.vaccinationMedicationSubtitle)).not.toBeTruthy()
  })

  it('switches to Vaccination & Medication on click, and back again', async () => {
    renderPage()
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: translations.en.vaccinationMedicationTabLabel }))

    expect(screen.getByText(translations.en.vaccinationMedicationSubtitle)).toBeTruthy()
    expect(screen.queryByText(translations.en.dailyConditionMonitoring)).not.toBeTruthy()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    // The Assessment tab's own risk filter chips are gone while on this tab.
    expect(screen.queryByText(translations.en.needsAttentionFilter)).not.toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: translations.en.healthRiskAssessmentTitle }))
    expect(screen.getByText(translations.en.dailyConditionMonitoring)).toBeTruthy()
    expect(screen.queryByText(translations.en.vaccinationMedicationSubtitle)).not.toBeTruthy()
  })
})
