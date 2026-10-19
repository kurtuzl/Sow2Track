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
import type { AssessmentRecheckState, HealthAssessment, HealthAssessmentHistoryEntry } from '../../lib/types'

vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, history: vi.fn(), update: vi.fn(), recheck: vi.fn(), scheduleRecheck: vi.fn() } }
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

const NO_RECHECK: AssessmentRecheckState = {
  recheck: null,
  canSchedule: true,
  reason: null,
  lastDay: null,
  today: '2026-10-12',
  caretakerName: 'Kurtaker',
  canAssignToMe: true,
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
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockReset().mockResolvedValue(NO_RECHECK)
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).mockReset()
})
afterEach(() => cleanup())

describe('AssessmentViewModal — task relationship', () => {
  it('shows the task it completed — who it was assigned to and when it was created', async () => {
    renderModal(ASSESSMENT)
    const strip = await screen.findByTestId('assessment-task-context')
    expect(strip.textContent).toContain('Health Assessment - LOL')
    expect(strip.textContent).toContain(translations.en.historyAssignedTo)
    expect(strip.textContent).toContain('Created ')
    expect(strip.textContent).toContain('Kurtaker')
    // Who did it and when is the assessment itself (the hero).
    expect(strip.textContent).not.toContain(translations.en.historyCompletedBy)
    expect(healthAssessmentsApi.healthAssessmentApi.history).toHaveBeenCalledWith('b1')
    // Action Taken remains part of the assessment.
    expect(screen.getByText('Checked temperature and continued monitoring.')).toBeTruthy()
  })

  it('an assessment without a task shows no task line', async () => {
    renderModal({ ...ASSESSMENT, taskId: null })
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.history).toHaveBeenCalledWith('b1'))
    expect(screen.queryByTestId('assessment-task-context')).toBeNull()
  })
})

describe('AssessmentViewModal — Action Taken is an optional follow-up', () => {
  // Needs Attention: Action Taken is a follow-up to record.
  const COMPLETED_WITHOUT_ACTION: HealthAssessment = {
    ...ASSESSMENT,
    riskLevel: 'high',
    riskIndicators: ['No appetite'],
    actionTaken: '',
    actionTakenBy: '',
    actionTakenAt: null,
  }

  it('a completed assessment without Action Taken shows "Not recorded yet" + Add Action Taken — no open field, no error', async () => {
    renderModal(COMPLETED_WITHOUT_ACTION)
    await screen.findByTestId('assessment-task-context')
    expect(screen.getByText(translations.en.actionTakenNotRecorded)).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.recordActionButton })).toBeTruthy()
    expect(screen.queryByTestId('action-note')).toBeNull()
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

    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
    fireEvent.change(screen.getByTestId('action-note'), {
      target: { value: 'Checked temperature and continued monitoring.' },
    })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))

    expect(await screen.findByText('Checked temperature and continued monitoring.')).toBeTruthy()
    expect(healthAssessmentsApi.healthAssessmentApi.update).toHaveBeenCalledWith('a1', {
      actionTaken: 'Checked temperature and continued monitoring.',
    })
    expect(onChanged).toHaveBeenCalled()
    // One line: who · when.
    expect(screen.getByTestId('action-recorded-by').textContent).toMatch(/ · Today · /)
    expect(screen.queryByText(translations.en.actionTakenNotRecorded)).toBeNull()
  })

  it('Cancel from Add returns to "Not recorded yet" without saving', () => {
    renderModal(COMPLETED_WITHOUT_ACTION)
    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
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
    // The old note shows in "Other details"; replace it.
    fireEvent.change(screen.getByTestId('action-note'), {
      target: { value: 'Checked temperature and informed the Owner.' },
    })
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    expect(await screen.findByText('Checked temperature and informed the Owner.')).toBeTruthy()
    expect(healthAssessmentsApi.healthAssessmentApi.update).toHaveBeenCalledWith('a1', {
      actionTaken: 'Checked temperature and informed the Owner.',
    })
  })
})

describe('AssessmentViewModal — Assessed by', () => {
  it('Owner viewing a caretaker assessment: "Assessed by: Caretaker · Kurtaker"', () => {
    renderModal(ASSESSMENT)
    expect(screen.getByTestId('assessed-by').textContent).toBe('Assessed by: Caretaker · Kurtaker')
  })

  it("Owner viewing their own assessment: \"Assessed by: You\"", () => {
    renderModal({ ...ASSESSMENT, submittedBy: 'owner-uid', submittedByName: 'Kurt' })
    expect(screen.getByTestId('assessed-by').textContent).toBe('Assessed by: You')
  })
})

describe('AssessmentViewModal — who recorded Action Taken', () => {
  it('a caretaker\'s entry: "Recorded by Kurtaker (Caretaker)"', () => {
    renderModal({ ...ASSESSMENT, actionTakenByUid: 'ct-uid' })
    expect(screen.getByTestId('action-recorded-by').textContent).toContain('Recorded by Kurtaker (Caretaker)')
  })

  it('the viewer\'s own entry: "Recorded by You"', () => {
    renderModal({ ...ASSESSMENT, actionTakenBy: 'Kurt • Owner', actionTakenByUid: 'owner-uid' })
    expect(screen.getByTestId('action-recorded-by').textContent).toContain('Recorded by You')
  })

  it('while typing: no assessor name — "Will be saved under your name"', () => {
    renderModal({ ...ASSESSMENT, riskLevel: 'high', riskIndicators: ['No appetite'], actionTaken: '', actionTakenBy: '' })
    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
    expect(screen.getByTestId('action-saved-as-you').textContent).toBe(translations.en.actionSavedAsYou)
    expect(screen.queryByText('Kurtaker')).toBeNull()
  })

  it('picks toggle on and off; the note stays separate; saved as one text, shown as tags + note', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.update).mockImplementation(async (_id, patch) => ({
      ...ASSESSMENT,
      riskLevel: 'high',
      actionTaken: patch.actionTaken ?? '',
    }))
    renderModal({ ...ASSESSMENT, riskLevel: 'high', riskIndicators: ['No appetite'], actionTaken: '', actionTakenBy: '' })
    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
    const vet = screen.getByRole('button', { name: translations.en.actionPickCalledVet })
    fireEvent.click(vet)
    fireEvent.click(screen.getByRole('button', { name: translations.en.actionPickGaveMedication }))
    // Tap again: off.
    fireEvent.click(vet)
    expect(vet.getAttribute('aria-pressed')).toBe('false')
    // The note box only has what you type.
    const note = screen.getByTestId('action-note') as HTMLTextAreaElement
    expect(note.value).toBe('')
    fireEvent.change(note, { target: { value: 'Vet comes tomorrow' } })
    // "Nothing yet" can't sit with what was done.
    fireEvent.click(screen.getByRole('button', { name: translations.en.actionPickNothingYet }))
    expect(screen.getByRole('button', { name: translations.en.actionPickGaveMedication }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: translations.en.actionPickGaveMedication }))
    expect(screen.getByRole('button', { name: translations.en.actionPickNothingYet }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: translations.en.save }))
    await waitFor(() =>
      expect(healthAssessmentsApi.healthAssessmentApi.update).toHaveBeenCalledWith('a1', {
        actionTaken: 'Gave medication — Vet comes tomorrow',
      }),
    )
    const saved = await screen.findByTestId('saved-action')
    expect(saved.textContent).toContain('Gave medication')
    expect(saved.textContent).toContain('Vet comes tomorrow')
  })
})

describe('AssessmentViewModal — layout', () => {
  it('Normal with no Action Taken: just an "Add a note" link', () => {
    renderModal({ ...ASSESSMENT, taskId: null, actionTaken: '', actionTakenBy: '' })
    expect(screen.getByRole('button', { name: translations.en.addActionNote })).toBeTruthy()
    expect(screen.queryByText(translations.en.actionTakenNotRecorded)).toBeNull()
  })

  it('After Farrowing: the day after farrowing, not a gestation day', () => {
    renderModal({ ...ASSESSMENT, taskId: null, daysAfterFarrowing: 5 })
    expect(screen.getByTestId('assessment-when').textContent).toContain('After Farrowing · Day 5')
    expect(screen.getByTestId('assessment-when').textContent).not.toContain('Gestation Day')
  })

  it('In Gestation: date and gestation day on one line', () => {
    renderModal({ ...ASSESSMENT, taskId: null })
    expect(screen.getByTestId('assessment-when').textContent).toContain('Gestation Day 99')
  })
})

describe('AssessmentViewModal — Next check (planned from her card)', () => {
  const MONITOR: HealthAssessment = { ...ASSESSMENT, taskId: null, riskLevel: 'medium', riskIndicators: ['Reduced appetite'], actionTaken: '', actionTakenBy: '' }

  it('not planned yet: says to plan it from her card — no button here', async () => {
    renderModal(MONITOR)
    expect((await screen.findByTestId('next-check-not-planned')).textContent).toBe(translations.en.nextCheckPlanFromCard)
    expect(screen.queryByTestId('schedule-recheck')).toBeNull()
    expect(screen.queryByRole('button', { name: /schedule/i })).toBeNull()
  })

  it('planned: shows when and who', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({
      ...NO_RECHECK,
      canSchedule: false,
      reason: 'scheduled',
      recheck: { taskId: 't1', title: 'x', dueDate: '2026-10-13', dueTime: '09:00', assignedTo: 'c1', assigneeName: 'Kurtaker' },
    })
    renderModal(MONITOR)
    const line = await screen.findByTestId('recheck-scheduled')
    expect(line.textContent).toContain('Oct 13, 2026, 9:00 AM')
    expect(line.textContent).toContain('Assigned to Kurtaker')
  })

  it('my own check: "Assigned to You"', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({
      ...NO_RECHECK,
      canSchedule: false,
      reason: 'scheduled',
      recheck: { taskId: 't9', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: null, assigneeName: null },
    })
    renderModal(MONITOR)
    expect((await screen.findByTestId('recheck-scheduled')).textContent).toContain('Assigned to You')
  })

  it('older assessment: nothing shown', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({ ...NO_RECHECK, canSchedule: false, reason: 'notLatest' })
    renderModal(MONITOR)
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.recheck).toHaveBeenCalledWith('a1'))
    expect(screen.queryByTestId('next-check-not-planned')).toBeNull()
    expect(screen.queryByTestId('recheck-scheduled')).toBeNull()
    expect(screen.getByTestId('follow-up-next-check').className).toContain('hidden')
  })

  it('Normal: no next check and no request', () => {
    renderModal({ ...MONITOR, riskLevel: 'low' })
    expect(healthAssessmentsApi.healthAssessmentApi.recheck).not.toHaveBeenCalled()
  })
})

describe('AssessmentViewModal — compared with last time', () => {
  const entry = (
    id: string,
    riskLevel: HealthAssessment['riskLevel'],
    assessmentDate: string,
    extra: Partial<HealthAssessmentHistoryEntry> = {},
  ): HealthAssessmentHistoryEntry => ({
    ...ENTRY,
    id,
    riskLevel,
    assessmentDate,
    createdAt: `${assessmentDate}T01:00:00.000Z`,
    task: null,
    ...extra,
  })
  const CURRENT: HealthAssessment = {
    ...ASSESSMENT,
    riskLevel: 'medium',
    assessmentDate: '2026-10-12',
    createdAt: '2026-10-12T01:00:00.000Z',
    taskId: null,
  }

  it('worse than her previous assessment: shows it with the previous result and date', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      entry('a0', 'low', '2026-10-05'),
      entry('a1', 'medium', '2026-10-12'),
    ])
    renderModal(CURRENT)
    const trend = await screen.findByTestId('assessment-trend')
    expect(trend.textContent).toContain('Worse than her last check')
    expect(trend.textContent).toContain('Normal · Oct 5, 2026')
  })

  it('an undone assessment is skipped; better when the result improved', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      entry('a0', 'high', '2026-10-05'),
      entry('ax', 'low', '2026-10-08', { undone: true }),
    ])
    renderModal(CURRENT)
    const trend = await screen.findByTestId('assessment-trend')
    expect(trend.textContent).toContain('Better than her last check')
    expect(trend.textContent).toContain('Oct 5, 2026')
  })

  it('her first assessment: no comparison', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([])
    renderModal(CURRENT)
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.history).toHaveBeenCalled())
    expect(screen.queryByTestId('assessment-trend')).toBeNull()
  })
})

describe('AssessmentViewModal — header and sections', () => {
  it('the sow in the header; Normal says "No risk indicators" in the hero, no separate panel', () => {
    renderModal({ ...ASSESSMENT, taskId: null })
    expect(screen.getByTestId('assessment-sow').textContent).toBe('AYUNS')
    expect(screen.getByTestId('no-risk-indicators')).toBeTruthy()
    expect(screen.queryByText(translations.en.riskIndicatorsLabel)).toBeNull()
    expect(screen.queryByText(translations.en.healthAssessmentTitle)).toBeNull()
  })

  it('Needs Attention without a follow-up: amber, with Record action and the next check', async () => {
    renderModal({ ...ASSESSMENT, taskId: null, riskLevel: 'high', riskIndicators: ['No appetite'], actionTaken: '', actionTakenBy: '' })
    const followUp = screen.getByTestId('assessment-follow-up')
    expect(followUp.className).toContain('border-amber-300')
    expect(followUp.textContent).toContain(translations.en.followUpLabel)
    expect(await screen.findByTestId('next-check-not-planned')).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.recordActionButton })).toBeTruthy()
  })
})

describe('AssessmentViewModal — clarity', () => {
  const MONITOR: HealthAssessment = { ...ASSESSMENT, taskId: null, riskLevel: 'medium', riskIndicators: ['Reduced appetite'], actionTaken: '', actionTakenBy: '' }

  it('the header keeps the result next to the sow', () => {
    renderModal(MONITOR)
    expect(screen.getByTestId('assessment-header-result').textContent).toBe('Needs Monitoring')
  })

  it('"Signs noticed" — and no app suggestion (removed)', () => {
    renderModal(MONITOR)
    expect(screen.getByText('Signs noticed (1)')).toBeTruthy()
    expect(screen.queryByText('Suggested next step')).toBeNull()
    // Why this result: the answers it's based on.
    expect(screen.getByTestId('assessment-why').textContent).toMatch(/^Based on: /)
    expect(screen.queryByTestId('assessment-recommendation')).toBeNull()
  })

  it('Normal: Signs noticed — None', () => {
    renderModal({ ...ASSESSMENT, taskId: null })
    expect(screen.getByTestId('no-risk-indicators').textContent).toBe('None')
  })

  it('the comparison spells out her last check', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      { ...ENTRY, id: 'a0', riskLevel: 'low', assessmentDate: '2026-10-05', createdAt: '2026-10-05T01:00:00.000Z', task: null },
    ])
    renderModal({ ...MONITOR, assessmentDate: '2026-10-12', createdAt: '2026-10-12T01:00:00.000Z' })
    const trend = await screen.findByTestId('assessment-trend')
    expect(trend.textContent).toContain('Worse than her last check')
    expect(trend.textContent).toContain('Last check: Normal · Oct 5, 2026')
  })

  it('Follow-up: just "What was done?" (no count); amber until it is recorded', async () => {
    renderModal(MONITOR)
    expect(screen.getByText('What was done?')).toBeTruthy()
    expect(screen.queryByText('Check her again')).toBeNull()
    expect(screen.queryByTestId('follow-up-progress')).toBeNull()
    expect(screen.getByTestId('assessment-follow-up').className).toContain('border-amber-300')
    expect(await screen.findByText(translations.en.nextCheckLabel)).toBeTruthy()
  })

  it('action recorded: the follow-up is no longer amber', async () => {
    renderModal({ ...MONITOR, actionTaken: 'Called the vet', actionTakenBy: 'Kurt • Owner' })
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.recheck).toHaveBeenCalled())
    expect(screen.getByTestId('assessment-follow-up').className).not.toContain('border-amber-300')
  })
})

describe('AssessmentViewModal — suggested next step & task line (who is who)', () => {
  it('no suggestion or tips — just the signs', () => {
    renderModal({
      ...ASSESSMENT,
      taskId: null,
      riskLevel: 'high',
      riskIndicators: ["Can't stand"],
      indicatorCodes: ['movement.cannotStand'],
      advice: { tips: ['tip.cannotStand'], softCodes: [], nearFarrowing: false, earlyPostpartum: false },
    })
    expect(screen.queryByTestId('assessment-recommendation')).toBeNull()
    expect(screen.queryByText(translations.en.tipCannotStand)).toBeNull()
    expect(screen.getByTestId('risk-indicator-list').textContent).toContain("Can't stand")
  })

  it('a sign that can be normal for her stage is marked so', () => {
    renderModal({
      ...ASSESSMENT,
      taskId: null,
      riskIndicators: ['Eating less'],
      indicatorCodes: ['appetite.reduced'],
      advice: { tips: ['tip.nearFarrowing'], softCodes: ['appetite.reduced'], nearFarrowing: true, earlyPostpartum: false },
    })
    // Shown plainly — no "can be normal now" interpretation added.
    expect(screen.getByTestId('sign-soft').textContent).not.toContain(translations.en.canBeNormalNow)
  })

  it('not improving since her last check', () => {
    renderModal({ ...ASSESSMENT, taskId: null, riskLevel: 'high', notImproving: true })
    expect(screen.getByTestId('assessment-not-improving').textContent).toBe(translations.en.notImprovingBadge)
  })

  it("the Owner's own recheck: \"Your own recheck\", not \"Assigned to —\"", async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      { ...ENTRY, task: { ...ENTRY.task!, assignedTo: null, assignedToName: '', assignedToUid: null } },
    ])
    renderModal({ ...ASSESSMENT, submittedBy: 'owner-uid' })
    const line = await screen.findByTestId('assessment-task-context')
    expect(line.textContent).toContain(translations.en.fromTaskOwnRecheck)
    expect(line.textContent).not.toContain('—')
  })

  it('a caretaker\'s task the Owner did: "Assigned to Kurtaker · Done by You instead"', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      { ...ENTRY, submittedBy: 'owner-uid', task: { ...ENTRY.task!, assignedTo: 'c1', assignedToUid: 'ct-uid' } },
    ])
    renderModal({ ...ASSESSMENT, submittedBy: 'owner-uid' })
    const line = await screen.findByTestId('assessment-task-context')
    expect(line.textContent).toContain('Assigned to Kurtaker')
    expect(line.textContent).toContain('Done by You instead')
  })

  it('the assigned caretaker did it: no "instead"', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.history).mockResolvedValue([
      { ...ENTRY, submittedBy: 'ct-uid', task: { ...ENTRY.task!, assignedTo: 'c1', assignedToUid: 'ct-uid' } },
    ])
    renderModal(ASSESSMENT)
    const line = await screen.findByTestId('assessment-task-context')
    expect(line.textContent).not.toContain('instead')
  })
})
