import { describe, expect, it } from 'vitest'
import { previewRiskV2, sectionsFor } from './assessmentRules'

const normal = {
  appetite: 'normal', activityLevel: 'normal', movement: 'normal', bodyCondition: 'good', behavior: 'normal',
  bodySigns: [], udderSigns: [], notes: '',
} as const

describe('pregnancy signs', () => {
  it('3 clear options for a confirmed pregnancy; only pus-like discharge ("After breeding") while she waits for her check', () => {
    const options = (stage: Parameters<typeof sectionsFor>[0]) =>
      sectionsFor(stage).flatMap((s) => s.questions).find((x) => x.key === 'pregnancySigns')?.options.map((o) => o.value)
    expect(options('gestation')).toEqual(['pus-discharge', 'bleeding', 'early-farrowing'])
    expect(options('bred')).toEqual(['pus-discharge'])
    expect(sectionsFor('bred').map((s) => s.titleKey)).toContain('secAfterBreeding')
    expect(options('open')).toBeUndefined()
    expect(previewRiskV2({ ...normal, pregnancySigns: ['pus-discharge'] } as never, { stage: 'bred' } as never).riskLevel).toBe('medium')
  })

  it('pus-like discharge is Monitor; bleeding or early farrowing is Needs Attention, except early farrowing from day 110', () => {
    const risk = (signs: string[], day: number) =>
      previewRiskV2({ ...normal, pregnancySigns: signs } as never, { stage: 'gestation', gestationDay: day } as never).riskLevel
    expect(risk(['pus-discharge'], 60)).toBe('medium')
    expect(risk(['bleeding'], 60)).toBe('high')
    expect(risk(['early-farrowing'], 60)).toBe('high')
    expect(risk(['early-farrowing'], 112)).toBe('low')
  })
})
