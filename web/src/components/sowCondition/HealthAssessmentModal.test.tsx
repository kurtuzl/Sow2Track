// New Health Assessment (Owner Web) — Questions → Risk Result → Smart
// Recommendation → Submit Assessment. Action Taken is NOT part of the form
// (it's an optional follow-up added from View Assessment).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { HealthAssessmentModal } from './HealthAssessmentModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { ASSESSMENT_QUESTIONS } from '../../lib/assessment'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import type { Breeding, HealthAssessment } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { uid: 'owner-uid', displayName: 'Kurt', email: 'kurt@farm.com' } }) }))
vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, create: vi.fn() } }
})

const en = translations.en

const BREEDING = {
  id: 'b1',
  sowId: 's1',
  sowNumber: 'AYUNS',
  breed: 'Landrace',
  breedingDate: '2026-07-01',
  gestationDays: 114,
  expectedFarrowingDate: '2026-10-23',
  boarId: '',
  notes: '',
  pregnancyStatus: 'confirmed',
  breedingAttempts: [],
  completed: false,
  createdAt: '2026-07-01T00:00:00.000Z',
} as unknown as Breeding

const SAVED: HealthAssessment = {
  id: 'a9',
  breedingId: 'b1',
  sowId: 's1',
  sowNumber: 'AYUNS',
  assessmentDate: '2026-10-08',
  gestationDay: 99,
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
  recommendation: 'Sow appears to be in good condition.',
  actionTaken: 'No intervention needed. Continue regular monitoring.',
  actionTakenBy: 'Kurt • Owner',
  submittedBy: 'owner-uid',
  submittedByName: 'Kurt',
  ownerId: 'owner-uid',
  createdAt: '2026-10-08T01:35:00.000Z',
}

function renderModal() {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  const onSaved = vi.fn()
  render(
    <LanguageContext.Provider value={lang}>
      <HealthAssessmentModal breeding={BREEDING} onClose={vi.fn()} onSaved={onSaved} onViewHistory={vi.fn()} />
    </LanguageContext.Provider>,
  )
  return { onSaved }
}

/** Picks each question's first option (all "normal" answers). */
function answerAll() {
  const seen: Record<string, number> = {}
  for (const q of ASSESSMENT_QUESTIONS) {
    const label = en[q.options[0].labelKey as TranslationKey]
    const index = seen[label] ?? 0
    seen[label] = index + 1
    fireEvent.click(screen.getAllByRole('button', { name: label })[index])
  }
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: en.submitAssessment }))

beforeEach(() => {
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.create).mockReset().mockResolvedValue({ ...SAVED, actionTaken: '', actionTakenBy: '' })
})
afterEach(() => cleanup())

describe('HealthAssessmentModal — no Action Taken in the new-assessment form', () => {
  it('shows Risk Result + Smart Recommendation before Submit, and no Action Taken field', () => {
    renderModal()
    expect(screen.queryByLabelText(/Action Taken/)).toBeNull()
    answerAll()
    const preview = screen.getByTestId('assessment-risk-preview')
    expect(preview.textContent).toContain(en.riskResultLabel)
    expect(preview.textContent).toContain(en.smartRecommendation)
    expect(screen.queryByRole('textbox', { name: /Action Taken/ })).toBeNull()
  })

  it('submits without Action Taken (none sent) and the result says "Not recorded yet"', async () => {
    const { onSaved } = renderModal()
    answerAll()
    submit()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const body = vi.mocked(healthAssessmentsApi.healthAssessmentApi.create).mock.calls[0][0]
    expect(body.breedingId).toBe('b1')
    expect(body.actionTaken).toBeUndefined()
    expect(await screen.findByText(en.actionTakenNotRecorded)).toBeTruthy()
    // The Owner's own assessment: "Assessed By: You".
    expect(screen.getByText(en.assessedByLabel)).toBeTruthy()
    expect(screen.getByText(en.assessedByYou)).toBeTruthy()
  })
})
