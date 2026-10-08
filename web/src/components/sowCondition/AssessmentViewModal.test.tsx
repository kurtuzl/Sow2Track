// View Assessment (Owner) — an assessment submitted for a Health Assessment
// task shows a compact task strip (task, assigned to, task created, completed
// by, completed) above the existing result; Action Taken stays part of the
// assessment. A normal assessment shows no strip and makes no extra request.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { AssessmentViewModal } from './AssessmentViewModal'
import { LanguageContext } from '../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import type { HealthAssessment, HealthAssessmentHistoryEntry } from '../../lib/types'

vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, history: vi.fn(), update: vi.fn() } }
})

const ASSESSMENT: HealthAssessment = {
  id: 'a1',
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
  recommendation: 'Keep going.',
  actionTaken: 'Checked temperature and continued monitoring.',
  actionTakenBy: 'Kurtaker • Caretaker',
  submittedBy: 'ct-uid',
  submittedByName: 'Kurtaker',
  ownerId: 'owner-uid',
  createdAt: '2026-10-07T23:35:00.000Z',
  taskId: 't1',
}

const ENTRY: HealthAssessmentHistoryEntry = {
  ...ASSESSMENT,
  completedAt: '2026-10-07T23:35:00.000Z',
  completedByName: 'Kurtaker',
  task: {
    id: 't1',
    title: 'Health Assessment - LOL',
    createdAt: '2026-10-07T22:00:00.000Z',
    createdByName: 'Kurt',
    assignedToName: 'Kurtaker',
    dueDate: '2026-10-08',
    dueTime: '09:00',
  },
  activities: [],
}

function renderModal(assessment: HealthAssessment, onChanged = vi.fn(), viewerUid = 'owner-uid') {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <AuthContext.Provider value={{ user: { uid: viewerUid } } as unknown as AuthContextValue}>
      <LanguageContext.Provider value={lang}>
        <AssessmentViewModal assessment={assessment} onClose={vi.fn()} onChanged={onChanged} />
      </LanguageContext.Provider>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockReset().mockResolvedValue([ENTRY])
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.update).mockReset()
})
afterEach(() => cleanup())

describe('AssessmentViewModal — task relationship', () => {
  it("shows the task, who it was assigned to, and who completed it when", async () => {
    renderModal(ASSESSMENT)
    const strip = await screen.findByTestId('assessment-task-context')
    expect(strip.textContent).toContain('Health Assessment - LOL')
    expect(strip.textContent).toContain(translations.en.historyAssignedTo)
    expect(strip.textContent).toContain(translations.en.historyTaskCreated)
    expect(strip.textContent).toContain(translations.en.historyCompletedBy)
    expect(strip.textContent).toContain('Kurtaker')
    expect(healthAssessmentsApi.healthAssessmentApi.history).toHaveBeenCalledWith('b1')
    // Action Taken remains part of the assessment.
    expect(screen.getByText('Checked temperature and continued monitoring.')).toBeTruthy()
  })

  it('a normal (non-task) assessment shows no task strip and makes no extra request', async () => {
    renderModal({ ...ASSESSMENT, taskId: null })
    await waitFor(() => expect(screen.getByText('Checked temperature and continued monitoring.')).toBeTruthy())
    expect(screen.queryByTestId('assessment-task-context')).toBeNull()
    expect(healthAssessmentsApi.healthAssessmentApi.history).not.toHaveBeenCalled()
  })
})

describe('AssessmentViewModal — Action Taken is an optional follow-up', () => {
  const COMPLETED_WITHOUT_ACTION: HealthAssessment = { ...ASSESSMENT, actionTaken: '', actionTakenBy: '', actionTakenAt: null }

  it('a completed assessment without Action Taken shows "Not recorded yet" + Add Action Taken — no open field, no error', async () => {
    renderModal(COMPLETED_WITHOUT_ACTION)
    await screen.findByTestId('assessment-task-context')
    expect(screen.getByText(translations.en.actionTakenNotRecorded)).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.addActionTaken })).toBeTruthy()
    expect(screen.queryByPlaceholderText(translations.en.describeActionPlaceholder)).toBeNull()
  })

  it('Add Action Taken → Save: saved through the existing update (only actionTaken), then shown with its time', async () => {
    const savedAt = new Date().toISOString()
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.update).mockResolvedValue({
      ...COMPLETED_WITHOUT_ACTION,
      actionTaken: 'Checked temperature and continued monitoring.',
      actionTakenBy: 'Kurt • Owner',
      actionTakenAt: savedAt,
    })
    const onChanged = vi.fn()
    renderModal(COMPLETED_WITHOUT_ACTION, onChanged)

    fireEvent.click(screen.getByRole('button', { name: translations.en.addActionTaken }))
    fireEvent.change(screen.getByPlaceholderText(translations.en.describeActionPlaceholder), {
      target: { value: 'Checked temperature and continued monitoring.' },
    })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    expect(await screen.findByText('Checked temperature and continued monitoring.')).toBeTruthy()
    expect(healthAssessmentsApi.healthAssessmentApi.update).toHaveBeenCalledWith('a1', {
      actionTaken: 'Checked temperature and continued monitoring.',
    })
    expect(onChanged).toHaveBeenCalled()
    expect(screen.getByText(/^Updated: Today · /)).toBeTruthy()
    expect(screen.queryByText(translations.en.actionTakenNotRecorded)).toBeNull()
  })

  it('Cancel from Add returns to "Not recorded yet" without saving', () => {
    renderModal(COMPLETED_WITHOUT_ACTION)
    fireEvent.click(screen.getByRole('button', { name: translations.en.addActionTaken }))
    fireEvent.click(screen.getByRole('button', { name: translations.en.cancel }))
    expect(screen.getByText(translations.en.actionTakenNotRecorded)).toBeTruthy()
    expect(healthAssessmentsApi.healthAssessmentApi.update).not.toHaveBeenCalled()
  })

  it('an existing Action Taken shows with Edit; editing saves the new text', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.update).mockResolvedValue({
      ...ASSESSMENT,
      actionTaken: 'Checked temperature and informed the Owner.',
    })
    renderModal(ASSESSMENT)
    fireEvent.click(screen.getByRole('button', { name: translations.en.edit }))
    fireEvent.change(screen.getByPlaceholderText(translations.en.describeActionPlaceholder), {
      target: { value: 'Checked temperature and informed the Owner.' },
    })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    expect(await screen.findByText('Checked temperature and informed the Owner.')).toBeTruthy()
    expect(healthAssessmentsApi.healthAssessmentApi.update).toHaveBeenCalledWith('a1', {
      actionTaken: 'Checked temperature and informed the Owner.',
    })
  })
})

describe('AssessmentViewModal — Assessed By', () => {
  it('Owner viewing a caretaker assessment: "Assessed By: Caretaker · Kurtaker"', () => {
    renderModal(ASSESSMENT)
    expect(screen.getByTestId('assessed-by').textContent).toBe('Assessed By: Caretaker · Kurtaker')
  })

  it("Owner viewing their own assessment: \"Assessed By: You\"", () => {
    renderModal({ ...ASSESSMENT, submittedBy: 'owner-uid', submittedByName: 'Kurt' })
    expect(screen.getByTestId('assessed-by').textContent).toBe('Assessed By: You')
  })
})
