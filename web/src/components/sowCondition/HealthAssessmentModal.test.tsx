// New Health Assessment (Owner Web) — the stage-aware checklist (v2), kept to
// what the RRL supports: appetite, activity, legs & walking, body condition,
// body signs, behavior, plus one stage section. One answer per level
// question, tick-all-that-apply sign lists with "None", a live preview, then
// the same
// content as View Assessment as the result (so the follow-up can be recorded
// right away). Action Taken is not part of the form.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { HealthAssessmentModal } from './HealthAssessmentModal'
import { LanguageContext } from '../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import type { AssessmentStage, Breeding, HealthAssessment, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return {
    ...actual,
    healthAssessmentApi: {
      ...actual.healthAssessmentApi,
      create: vi.fn(),
      update: vi.fn(async (id: string, patch: { actionTaken?: string }) => ({ id, actionTaken: patch.actionTaken })),
      history: vi.fn(async () => []),
      historyForSow: vi.fn(async () => []),
      recheck: vi.fn(async () => ({ recheck: null, canSchedule: false, reason: 'notLatest', lastDay: null, today: '2026-10-12', caretakerName: null, canAssignToMe: true })),
    },
  }
})

const en = translations.en

const SOW = { id: 's1', tagId: 'AYUNS', breed: 'Landrace', status: 'In Gestation', archived: false, assignedTo: 'c1' } as Sow
const today = new Date()
const daysAgo = (n: number) => new Date(today.getTime() - n * 86_400_000).toISOString().slice(0, 10)
const breeding = (over: Partial<Breeding> = {}) =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'AYUNS',
    breed: 'Landrace',
    breedingDate: daysAgo(60),
    gestationDays: 114,
    expectedFarrowingDate: daysAgo(-54),
    pregnancyStatus: 'confirmed',
    completed: false,
    ...over,
  }) as unknown as Breeding

const SAVED: HealthAssessment = {
  id: 'a9',
  breedingId: 'b1',
  sowId: 's1',
  sowNumber: 'AYUNS',
  assessmentDate: '2026-10-12',
  gestationDay: 60,
  appetite: 'reduced',
  activityLevel: 'normal',
  movement: 'normal',
  behavior: 'normal',
  notes: '',
  photos: [],
  riskLevel: 'medium',
  riskIndicators: ['Eating less'],
  recommendation: '',
  actionTaken: '',
  actionTakenBy: '',
  submittedBy: 'owner-uid',
  submittedByName: 'Kurt',
  ownerId: 'owner-uid',
  createdAt: '2026-10-12T01:35:00.000Z',
  formVersion: 2,
  stage: 'gestation',
  indicatorCodes: ['appetite.reduced'],
  advice: { tips: ['tip.feedWater'], softCodes: [], nearFarrowing: false, earlyPostpartum: false },
}

function renderModal(stage: AssessmentStage = 'gestation', b: Breeding | null = breeding()) {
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
    <AuthContext.Provider value={{ user: { uid: 'owner-uid' } } as unknown as AuthContextValue}>
      <LanguageContext.Provider value={lang}>
        <HealthAssessmentModal sow={SOW} stage={stage} breeding={b} onClose={vi.fn()} onSaved={onSaved} onViewHistory={vi.fn()} />
      </LanguageContext.Provider>
    </AuthContext.Provider>,
  )
  return { onSaved }
}

const pick = (id: string) => fireEvent.click(screen.getByTestId(id))
/** Everything normal for her stage. */
function answerAllNormal(stage: AssessmentStage) {
  for (const id of [
    'opt-appetite-normal',
    'opt-activityLevel-normal',
    'opt-movement-normal',
    'opt-bodyCondition-good',
    'opt-bodySigns-none',
    'opt-behavior-normal',
  ]) pick(id)
  if (stage === 'gestation' || stage === 'bred') pick('opt-pregnancySigns-none')
  if (stage === 'lactating') pick('opt-udderSigns-none')
}

beforeEach(() => {
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.create).mockReset().mockResolvedValue(SAVED)
})
afterEach(() => cleanup())

describe('HealthAssessmentModal — the stage-aware checklist', () => {
  it('In Gestation: the RRL-supported questions + pregnancy signs; no water, breathing, manure or temperature', () => {
    renderModal('gestation')
    for (const key of ['appetite', 'activityLevel', 'movement', 'bodyCondition', 'bodySigns', 'pregnancySigns', 'behavior']) {
      expect(screen.getByTestId(`q-${key}`)).toBeTruthy()
    }
    for (const key of ['waterIntake', 'breathing', 'manure', 'udderSigns']) {
      expect(screen.queryByTestId(`q-${key}`)).toBeNull()
    }
    expect(screen.queryByLabelText(en.qTemperature)).toBeNull()
    expect(screen.getByText(en.secEatingEnergy)).toBeTruthy()
    // Body signs from the RRL: shoulder or body sores, vulva injury or bite.
    expect(screen.getByTestId('opt-bodySigns-sores').textContent).toContain('Shoulder or body sores')
    expect(screen.getByTestId('opt-bodySigns-vulva-injury').textContent).toContain('Vulva injury or bite')
  })

  it('After Farrowing: udder & nursing instead of pregnancy signs', () => {
    renderModal('lactating', breeding({ completed: true, farrowingDate: daysAgo(5) } as Partial<Breeding>))
    expect(screen.getByTestId('q-udderSigns')).toBeTruthy()
    expect(screen.queryByTestId('q-pregnancySigns')).toBeNull()
  })

  it('Open: only the general questions — and a never-bred sow works too', () => {
    renderModal('open', null)
    expect(screen.queryByTestId('q-pregnancySigns')).toBeNull()
    expect(screen.queryByTestId('q-udderSigns')).toBeNull()
    expect(screen.getByTestId('assessment-stage-line').textContent).toBe(en.stageOpen)
  })

  it('sign lists take several answers; "None" clears them', () => {
    renderModal('gestation')
    pick('opt-bodySigns-swelling')
    pick('opt-bodySigns-wound')
    expect(screen.getByTestId('opt-bodySigns-swelling').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('opt-bodySigns-wound').getAttribute('aria-pressed')).toBe('true')
    pick('opt-bodySigns-none')
    expect(screen.getByTestId('opt-bodySigns-swelling').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('opt-bodySigns-none').getAttribute('aria-pressed')).toBe('true')
  })

  it('Submit only once every question is answered: the ones left turn red', () => {
    renderModal('gestation')
    const submit = screen.getByRole('button', { name: en.submitAssessment }) as HTMLButtonElement
    fireEvent.click(submit)
    expect(screen.getAllByText(en.answerThis).length).toBeGreaterThan(0)
    expect(screen.getByTestId('q-appetite').getAttribute('data-invalid')).toBe('true')
    answerAllNormal('gestation')
    expect(screen.queryByText(en.answerThis)).toBeNull()
  })

  it('live preview: a warning sign alone → Needs Attention, listed by name', () => {
    renderModal('gestation')
    answerAllNormal('gestation')
    pick('opt-movement-cannot-stand')
    const preview = screen.getByTestId('assessment-risk-preview')
    expect(preview.textContent).toContain(en.needsAttention)
    expect(screen.getByTestId('assessment-preview-signs').textContent).toBe("Can't stand")
  })

  it('close to farrowing: eating less is listed as possibly normal, not counted', () => {
    renderModal('gestation', breeding({ breedingDate: daysAgo(112) }))
    expect(screen.getByTestId('stage-note').textContent).toBe(en.nearFarrowingFormNote)
    answerAllNormal('gestation')
    pick('opt-appetite-reduced')
    expect(screen.getByTestId('assessment-risk-preview').textContent).toContain(en.normal)
    expect(screen.getByTestId('assessment-preview-signs').textContent).toBe('Eating less')
  })

  it('submits v2 answers for the sow (no Action Taken), then shows the result like View Assessment', async () => {
    const { onSaved } = renderModal('gestation')
    answerAllNormal('gestation')
    pick('opt-appetite-reduced')
    pick('opt-bodySigns-vulva-injury')
    fireEvent.click(screen.getByRole('button', { name: en.submitAssessment }))
    await waitFor(() => expect(healthAssessmentsApi.healthAssessmentApi.create).toHaveBeenCalledTimes(1))
    const input = vi.mocked(healthAssessmentsApi.healthAssessmentApi.create).mock.calls[0][0]
    expect(input).toEqual({
      formVersion: 2,
      sowId: 's1',
      appetite: 'reduced',
      activityLevel: 'normal',
      movement: 'normal',
      bodyCondition: 'good',
      bodySigns: ['vulva-injury'],
      pregnancySigns: [],
      udderSigns: [],
      behavior: 'normal',
    })
    expect(onSaved).toHaveBeenCalledWith(SAVED)
    // The result: the same content as View Assessment — header pill and
    // translated signs (no app suggestion).
    expect(await screen.findByTestId('assessment-result')).toBeTruthy()
    expect(screen.getByTestId('assessment-header-result').textContent).toBe(en.needsMonitoringLabel)
    expect(screen.getByTestId('risk-indicator-list').textContent).toContain('Eating less')
    expect(screen.queryByTestId('assessment-recommendation')).toBeNull()
    expect(screen.getByRole('button', { name: en.viewHistoryButton })).toBeTruthy()
    expect(screen.getByRole('button', { name: en.done })).toBeTruthy()
  })
})

describe('a new check after a risky one with nothing written', () => {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  const open = (previous: HealthAssessment, onPreviousUpdated = vi.fn()) => {
    render(
      <AuthContext.Provider value={{ user: { uid: 'owner-uid' } } as unknown as AuthContextValue}>
        <LanguageContext.Provider value={lang}>
          <HealthAssessmentModal
            sow={SOW}
            stage="gestation"
            breeding={breeding()}
            onClose={vi.fn()}
            onSaved={vi.fn()}
            onViewHistory={vi.fn()}
            previousAssessment={previous}
            onPreviousUpdated={onPreviousUpdated}
          />
        </LanguageContext.Provider>
      </AuthContext.Provider>,
    )
    return { onPreviousUpdated }
  }
  const risky = { ...SAVED, id: 'p1', riskLevel: 'high' as const, actionTaken: '' }

  it('your own: asks what happened (optional) — Skip goes straight on', () => {
    open({ ...risky, submittedBy: 'owner-uid' })
    expect(screen.getByTestId('previous-no-action').textContent).toContain('Your last check')
    // Picks are about the sow — no "Told the caretaker" / "Informed the owner".
    expect(screen.getByText(en.actionPickCalledVet)).toBeTruthy()
    expect(screen.queryByText(en.actionPickToldCaretaker)).toBeNull()
    expect(screen.queryByText(en.actionPickInformedOwner)).toBeNull()
    fireEvent.click(screen.getByTestId('previous-skip'))
    expect(screen.queryByTestId('previous-no-action')).toBeNull()
  })

  it('Save and continue stays off until something is picked or written', () => {
    open({ ...risky, submittedBy: 'owner-uid' })
    const save = screen.getByTestId('previous-save') as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByTestId('action-note'), { target: { value: 'Gave water' } })
    expect(save.disabled).toBe(false)
  })

  it('your own: Save and continue writes it on the last check', async () => {
    const { onPreviousUpdated } = open({ ...risky, submittedBy: 'owner-uid' })
    fireEvent.click(screen.getByText(en.actionPickCalledVet))
    fireEvent.click(screen.getByTestId('previous-save'))
    await waitFor(() => expect(onPreviousUpdated).toHaveBeenCalled())
    expect(vi.mocked(healthAssessmentsApi.healthAssessmentApi.update)).toHaveBeenCalledWith('p1', {
      actionTaken: en.actionPickCalledVet,
    })
    expect(screen.queryByTestId('previous-no-action')).toBeNull()
  })

  it("someone else's: just tells you, then continue", () => {
    open({ ...risky, submittedBy: 'ct-uid', submittedByName: 'Kurtaker' })
    expect(screen.getByTestId('previous-no-action').textContent).toContain("Kurtaker's last check")
    expect(screen.queryByTestId('action-note')).toBeNull()
    fireEvent.click(screen.getByTestId('previous-continue'))
    expect(screen.queryByTestId('previous-no-action')).toBeNull()
  })

  it('no popup when it was fine, or something is written', () => {
    open({ ...risky, riskLevel: 'low' })
    expect(screen.queryByTestId('previous-no-action')).toBeNull()
    cleanup()
    open({ ...risky, actionTaken: 'Gave medicine' })
    expect(screen.queryByTestId('previous-no-action')).toBeNull()
  })
})
