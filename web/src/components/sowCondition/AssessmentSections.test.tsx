// A cycle's health history in sections — During gestation, After farrowing,
// After weaning (Open) — in Reproductive History ("View Health Assessments")
// and the Health page History, which also says which cycle it is.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { GestationAssessmentsModal } from './GestationAssessmentsModal'
import { AssessmentHistoryModal } from './AssessmentHistoryModal'
import { LanguageContext } from '../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { groupBySection, sectionOf } from '../../lib/assessmentSections'
import { AnswersGrid } from './AssessmentAnswers'
import type { Breeding, HealthAssessment } from '../../lib/types'

vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return {
    ...actual,
    healthAssessmentApi: {
      ...actual.healthAssessmentApi,
      // History detail never arrives: the assessments passed in are shown.
      history: vi.fn(() => new Promise(() => {})),
      historyForSow: vi.fn(() => new Promise(() => {})),
    },
  }
})

const en = translations.en

const a = (id: string, date: string, over: Partial<HealthAssessment>): HealthAssessment => ({
  id,
  breedingId: 'b1',
  sowId: 's1',
  sowNumber: 'AYUN',
  assessmentDate: date,
  gestationDay: 50,
  appetite: 'normal',
  activityLevel: 'normal',
  movement: 'normal',
  behavior: 'normal',
  notes: '',
  photos: [],
  riskLevel: 'low',
  riskIndicators: [],
  recommendation: '',
  actionTaken: '',
  actionTakenBy: '',
  submittedBy: 'u',
  submittedByName: 'Kurt',
  createdAt: `${date}T01:00:00.000Z`,
  ...over,
})

const ROWS = [
  a('g1', '2026-08-01', { stage: 'gestation' }),
  a('g2', '2026-09-01', { stage: 'gestation' }),
  a('l1', '2026-10-08', { stage: 'lactating', daysAfterFarrowing: 2 }),
  a('o1', '2026-11-20', { stage: 'open' }),
]

function withProviders(node: React.ReactNode) {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <AuthContext.Provider value={{ user: { uid: 'u' } } as unknown as AuthContextValue}>
      <LanguageContext.Provider value={lang}>{node}</LanguageContext.Provider>
    </AuthContext.Provider>,
  )
}

afterEach(() => cleanup())

describe('sections of a cycle', () => {
  it('During gestation (incl. waiting for a check) · After farrowing · After weaning (Open); empty ones left out', () => {
    expect(sectionOf({ stage: 'bred' })).toBe('gestation')
    // An original (v1) assessment without a stored stage: after farrowing when it says so.
    expect(sectionOf({ daysAfterFarrowing: 3 })).toBe('lactating')
    expect(groupBySection(ROWS).map((s) => [s.key, s.items.length])).toEqual([
      ['gestation', 2],
      ['lactating', 1],
      ['open', 1],
    ])
    expect(groupBySection([ROWS[0]]).map((s) => s.key)).toEqual(['gestation'])
  })
})

describe('Reproductive History → View Health Assessments', () => {
  it('one list for the cycle, split into its sections', () => {
    withProviders(
      <GestationAssessmentsModal
        breeding={{ id: 'b1', sowNumber: 'AYUN', breedingDate: '2026-06-15', completed: true } as unknown as Breeding}
        cycleNumber={1}
        assessments={ROWS}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByTestId('history-section-gestation').textContent).toContain(`${en.histSectionGestation} (2)`)
    expect(screen.getByTestId('history-section-lactating').textContent).toContain(`${en.histSectionAfterFarrowing} (1)`)
    expect(screen.getByTestId('history-section-open').textContent).toContain(`${en.histSectionOpen} (1)`)
    // Each assessment sits in its own section.
    expect(within(screen.getByTestId('history-section-lactating')).getByText('Oct 8, 2026')).toBeTruthy()
    expect(within(screen.getByTestId('history-section-open')).getByText('Nov 20, 2026')).toBeTruthy()
  })
})

describe('Health page → History', () => {
  it('says which cycle it is, and splits it into sections', () => {
    withProviders(
      <AssessmentHistoryModal
        breedingId="b1"
        sowId="s1"
        sowNumber="AYUN"
        cycleNumber={1}
        assessments={ROWS}
        onClose={vi.fn()}
        onChanged={vi.fn()}
        onDeleted={vi.fn()}
      />,
    )
    expect(screen.getByTestId('history-cycle').textContent).toBe('AYUN · Cycle #1')
    expect(screen.getByTestId('history-section-gestation')).toBeTruthy()
    expect(screen.getByTestId('history-section-open')).toBeTruthy()
  })

  it('a never-bred sow: "Before first breeding"', () => {
    withProviders(
      <AssessmentHistoryModal
        breedingId={null}
        sowId="s1"
        sowNumber="AYUN"
        assessments={[a('n1', '2026-10-01', { breedingId: null, stage: 'open' })]}
        onClose={vi.fn()}
        onChanged={vi.fn()}
        onDeleted={vi.fn()}
      />,
    )
    expect(screen.getByTestId('history-cycle').textContent).toBe(`AYUN · ${en.beforeFirstBreeding}`)
    expect(screen.getByTestId('history-section-open')).toBeTruthy()
  })
})

describe('answers of an assessment saved with the earlier checklist', () => {
  it('still shows water, breathing, manure and temperature when they were answered', () => {
    withProviders(
      <AnswersGrid
        assessment={a('x', '2026-10-01', {
          formVersion: 2,
          stage: 'gestation',
          bodyCondition: 'good',
          bodySigns: [],
          pregnancySigns: [],
          waterIntake: 'less',
          breathing: ['coughing'],
          manure: 'hard',
          temperatureC: 39.6,
        })}
      />,
    )
    const grid = screen.getByTestId('answers-grid').textContent
    expect(grid).toContain('Drinking less')
    expect(grid).toContain('Coughing')
    expect(grid).toContain('Hard / dry')
    expect(grid).toContain('39.6 °C')
  })

  it('a new assessment shows only the current questions', () => {
    withProviders(
      <AnswersGrid assessment={a('y', '2026-10-01', { formVersion: 2, stage: 'open', bodyCondition: 'good', bodySigns: ['sores'] })} />,
    )
    const grid = screen.getByTestId('answers-grid').textContent
    expect(grid).toContain('Shoulder or body sores')
    expect(grid).not.toContain(en.qWater)
    expect(grid).not.toContain(en.qManure)
  })
})
