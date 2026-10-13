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

    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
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

  it('quick picks add to the text', () => {
    renderModal({ ...ASSESSMENT, riskLevel: 'high', riskIndicators: ['No appetite'], actionTaken: '', actionTakenBy: '' })
    fireEvent.click(screen.getByRole('button', { name: translations.en.recordActionButton }))
    fireEvent.click(screen.getByRole('button', { name: translations.en.actionPickCalledVet }))
    fireEvent.click(screen.getByRole('button', { name: translations.en.actionPickGaveMedication }))
    const box = screen.getByPlaceholderText(translations.en.describeActionPlaceholder) as HTMLTextAreaElement
    expect(box.value).toBe('Called the vet; Gave medication')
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

describe('AssessmentViewModal — Schedule recheck', () => {
  const MONITOR: HealthAssessment = { ...ASSESSMENT, taskId: null, riskLevel: 'medium', riskIndicators: ['Reduced appetite'], actionTaken: '', actionTakenBy: '' }

  it('Monitor: schedules a recheck in 3 days for her caretaker, then shows it', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).mockResolvedValue({
      taskId: 't9',
      title: 'Health Assessment Recheck - AYUNS',
      dueDate: '2026-10-15',
      dueTime: '08:00',
      assignedTo: 'c1',
      assigneeName: 'Kurtaker',
    })
    renderModal(MONITOR)
    fireEvent.click(await screen.findByTestId('schedule-recheck'))
    fireEvent.click(screen.getByTestId('confirm-schedule-recheck'))
    await waitFor(() =>
      expect(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).toHaveBeenCalledWith('a1', {
        assignTo: 'caretaker',
        dueDate: '2026-10-15',
        dueTime: '08:00',
        title: 'Health Assessment Recheck - AYUNS',
        description: 'Follow-up of the Oct 8, 2026 assessment (Needs Monitoring).',
      }),
    )
    const line = await screen.findByTestId('recheck-scheduled')
    expect(line.textContent).toContain('Recheck scheduled · Oct 15, 2026, 8:00 AM')
    expect(line.textContent).toContain('Assigned to Kurtaker')
  })

  it('Needs Attention defaults to tomorrow; presets past weaning are hidden', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({ ...NO_RECHECK, lastDay: '2026-10-14' })
    renderModal({ ...MONITOR, riskLevel: 'high' })
    fireEvent.click(await screen.findByTestId('schedule-recheck'))
    expect(screen.getByTestId('recheck-preset-1').className).toContain('emerald')
    expect(screen.queryByTestId('recheck-preset-7')).toBeNull()
    expect(screen.getByText('Until weaning (Oct 14, 2026)')).toBeTruthy()
  })

  it('an open Health Assessment task shows instead of the button', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({
      ...NO_RECHECK,
      canSchedule: false,
      reason: 'scheduled',
      recheck: { taskId: 't1', title: 'x', dueDate: '2026-10-13', dueTime: '09:00', assignedTo: 'c1', assigneeName: 'Kurtaker' },
    })
    renderModal(MONITOR)
    expect(await screen.findByTestId('recheck-scheduled')).toBeTruthy()
    expect(screen.queryByTestId('schedule-recheck')).toBeNull()
  })

  it('no caretaker on the sow: disabled, with the reason', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({ ...NO_RECHECK, canSchedule: false, reason: 'noCaretaker' })
    renderModal(MONITOR)
    const blocked = await screen.findByTestId('schedule-recheck-blocked')
    expect(blocked.textContent).toContain('Assign a caretaker to this sow first.')
  })

  it('older assessment: nothing shown', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({ ...NO_RECHECK, canSchedule: false, reason: 'notLatest' })
    renderModal(MONITOR)
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.recheck).toHaveBeenCalledWith('a1'))
    expect(screen.queryByTestId('schedule-recheck')).toBeNull()
    expect(screen.queryByTestId('recheck-scheduled')).toBeNull()
  })

  it('Normal: no recheck and no request', () => {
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

  it('Needs Attention without a follow-up: amber checklist with Record action and Schedule recheck', async () => {
    renderModal({ ...ASSESSMENT, taskId: null, riskLevel: 'high', riskIndicators: ['No appetite'], actionTaken: '', actionTakenBy: '' })
    const followUp = screen.getByTestId('assessment-follow-up')
    expect(followUp.className).toContain('border-amber-300')
    expect(followUp.textContent).toContain(translations.en.followUpLabel)
    expect(await screen.findByTestId('schedule-recheck')).toBeTruthy()
    expect(screen.getByRole('button', { name: translations.en.recordActionButton })).toBeTruthy()
  })
})

describe('AssessmentViewModal — the Owner does the recheck', () => {
  const MONITOR: HealthAssessment = { ...ASSESSMENT, taskId: null, riskLevel: 'medium', riskIndicators: ['Reduced appetite'], actionTaken: '', actionTakenBy: '' }
  const MINE = { taskId: 't9', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: null, assigneeName: null }

  it('"Who will do it?": the caretaker by default; Me (Owner) makes it yours — "Assigned to You"', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).mockResolvedValue(MINE)
    renderModal(MONITOR)
    fireEvent.click(await screen.findByTestId('schedule-recheck'))
    expect((screen.getByTestId('recheck-who-caretaker') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Kurtaker (Caretaker)')).toBeTruthy()
    fireEvent.click(screen.getByTestId('recheck-who-me'))
    fireEvent.click(screen.getByTestId('confirm-schedule-recheck'))
    await waitFor(() =>
      expect(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).toHaveBeenCalledWith(
        'a1',
        expect.objectContaining({ assignTo: 'me' }),
      ),
    )
    expect((await screen.findByTestId('recheck-scheduled')).textContent).toContain('Assigned to You')
  })

  it('no caretaker on the sow: the button works and only "Me (Owner)" is offered', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({
      ...NO_RECHECK,
      reason: 'noCaretaker',
      caretakerName: null,
    })
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).mockResolvedValue(MINE)
    renderModal(MONITOR)
    fireEvent.click(await screen.findByTestId('schedule-recheck'))
    expect(screen.queryByTestId('recheck-who-caretaker')).toBeNull()
    expect((screen.getByTestId('recheck-who-me') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText(translations.en.recheckNoCaretakerMeOnly)).toBeTruthy()
    fireEvent.click(screen.getByTestId('confirm-schedule-recheck'))
    await waitFor(() =>
      expect(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).toHaveBeenCalledWith(
        'a1',
        expect.objectContaining({ assignTo: 'me' }),
      ),
    )
  })
})

describe('AssessmentViewModal — clarity', () => {
  const MONITOR: HealthAssessment = { ...ASSESSMENT, taskId: null, riskLevel: 'medium', riskIndicators: ['Reduced appetite'], actionTaken: '', actionTakenBy: '' }

  it('the header keeps the result next to the sow', () => {
    renderModal(MONITOR)
    expect(screen.getByTestId('assessment-header-result').textContent).toBe('Needs Monitoring')
  })

  it('"Signs noticed" and the app\'s "Suggested next step" (not something anyone did)', () => {
    renderModal(MONITOR)
    expect(screen.getByText('Signs noticed (1)')).toBeTruthy()
    expect(screen.getByText('Suggested next step')).toBeTruthy()
    expect(screen.getByText('from the app')).toBeTruthy()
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

  it('Follow-up checklist: 0 of 2 → recheck scheduled (blue, planned) → 1 of 2; amber until both done', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.scheduleRecheck).mockResolvedValue({
      taskId: 't9', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: 'c1', assigneeName: 'Kurtaker',
    })
    renderModal(MONITOR)
    expect((await screen.findByTestId('follow-up-progress', {}, { timeout: 5000 })).textContent).toBe('0 of 2 done')
    expect(screen.getByText('What was done?')).toBeTruthy()
    expect(screen.getByText('Check her again')).toBeTruthy()
    fireEvent.click(await screen.findByTestId('schedule-recheck'))
    fireEvent.click(await screen.findByTestId('confirm-schedule-recheck'))
    // Generous timeouts: this one waits on two async steps under a busy suite.
    const line = await screen.findByTestId('recheck-scheduled', {}, { timeout: 5000 })
    expect(line.className).toContain('bg-blue-50')
    await waitFor(() => expect(screen.getByTestId('follow-up-progress').textContent).toBe('1 of 2 done'), { timeout: 5000 })
    expect(screen.getByTestId('assessment-follow-up').className).toContain('border-amber-300')
  })

  it('both done: the checklist is no longer amber', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({
      ...NO_RECHECK,
      canSchedule: false,
      reason: 'scheduled',
      recheck: { taskId: 't1', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: 'c1', assigneeName: 'Kurtaker' },
    })
    renderModal({ ...MONITOR, actionTaken: 'Called the vet', actionTakenBy: 'Kurt • Owner' })
    await waitFor(() => expect(screen.getByTestId('follow-up-progress').textContent).toBe('2 of 2 done'))
    expect(screen.getByTestId('assessment-follow-up').className).not.toContain('border-amber-300')
  })

  it('an older assessment (no recheck): just "What was done?", no count', async () => {
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.recheck).mockResolvedValue({ ...NO_RECHECK, canSchedule: false, reason: 'notLatest' })
    renderModal(MONITOR)
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.recheck).toHaveBeenCalled())
    expect(screen.queryByTestId('follow-up-progress')).toBeNull()
    expect(screen.getByTestId('follow-up-recheck').className).toContain('hidden')
  })
})

describe('AssessmentViewModal — suggested next step & task line (who is who)', () => {
  it("written for the Owner: never \"inform the farm owner\"; tips and the guide note follow", () => {
    renderModal({
      ...ASSESSMENT,
      taskId: null,
      riskLevel: 'high',
      riskIndicators: ["Can't stand"],
      indicatorCodes: ['movement.cannotStand'],
      advice: { tips: ['tip.cannotStand'], softCodes: [], nearFarrowing: false, earlyPostpartum: false },
    })
    const s = screen.getByTestId('assessment-recommendation').textContent ?? ''
    expect(s).toContain(translations.en.suggestHighOwner)
    expect(s).not.toContain('farm owner')
    expect(s).toContain(translations.en.tipCannotStand)
    expect(s).toContain(translations.en.suggestDisclaimer)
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
    expect(screen.getByTestId('sign-soft').textContent).toContain(translations.en.canBeNormalNow)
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
