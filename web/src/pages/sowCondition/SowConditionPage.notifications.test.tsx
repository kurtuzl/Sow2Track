// Health page — arriving from a health notification (`sowId` + `assessmentId`
// nav state): the page is focused on that sow and the assessment the
// notification is about opens in the existing view dialog. An assessment
// that was undone/deleted since gets a message instead.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'sonner'
import { SowConditionPage } from './SowConditionPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as sowsApi from '../../lib/api/sows'
import * as breedingsApi from '../../lib/api/breedings'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import type { Breeding, HealthAssessment, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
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

const SOW: Sow = {
  id: 's1',
  tagId: 'AYUN',
  breed: 'Landrace',
  weight: '',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo: 'c1',
  farmId: 'farm-1',
  createdAt: '2026-01-01T00:00:00.000Z',
}

const BREEDING = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'AYUN',
  breed: 'Landrace',
  breedingDate: '2026-08-01',
  gestationDays: 114,
  expectedFarrowingDate: '2026-11-23',
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: false,
  createdAt: '2026-08-01T00:00:00.000Z',
} as unknown as Breeding

function assessment(id: string, recommendation: string): HealthAssessment {
  return {
    id,
    breedingId: 'b1',
    sowId: 's1',
    sowNumber: 'AYUN',
    assessmentDate: id === 'a2' ? '2026-10-08' : '2026-10-01',
    gestationDay: 68,
    appetite: 'normal',
    activityLevel: 'normal',
    movement: 'normal',
    physicalCondition: 'no-concern',
    behavior: 'normal',
    otherSigns: 'none',
    notes: '',
    photos: [],
    riskLevel: 'low',
    riskIndicators: [],
    recommendation,
    // Shown in View Assessment — tells the two apart.
    actionTaken: recommendation,
    actionTakenBy: '',
    submittedBy: 'ct-uid',
    submittedByName: 'Maria',
    createdAt: '2026-10-08T06:00:00.000Z',
  }
}

function renderHealth(state: Record<string, unknown>) {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: '/sow-condition', state }]}>
      <LanguageContext.Provider value={lang}>
        <SowConditionPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([SOW])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([BREEDING])
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.list)
    .mockReset()
    .mockResolvedValue([assessment('a1', 'Older one'), assessment('a2', 'Latest one')])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
  vi.mocked(toast.error).mockReset()
})

afterEach(() => cleanup())

describe('SowConditionPage — health notification deep link', () => {
  it('opens the exact assessment the notification is about (not just the latest)', async () => {
    renderHealth({ sowId: 's1', assessmentId: 'a1' })
    expect(await screen.findByText(/Older one/)).toBeTruthy()
    expect(screen.queryByText(/Latest one/)).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('reports an assessment that is no longer available, staying on the sow', async () => {
    renderHealth({ sowId: 's1', assessmentId: 'undone-one' })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(translations.en.assessmentNoLongerAvailable))
    expect(screen.queryByText(/Older one/)).toBeNull()
  })

  it('the plain sow focus (no assessmentId) opens nothing', async () => {
    renderHealth({ sowId: 's1' })
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.list).toHaveBeenCalled())
    expect(screen.queryByText(/Older one/)).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
