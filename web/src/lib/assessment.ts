import type {
  ActivityLevelValue,
  AppetiteValue,
  BehaviorValue,
  MovementValue,
  OtherSignsValue,
  PhysicalConditionValue,
  RiskLevel,
} from './types'
import type { TranslationKey } from './i18n/translations'

/**
 * Health-assessment checklist + scoring — a direct port of the Figma Make
 * prototype's `src/app/utils/assessmentUtils.ts`. The backend recomputes and
 * stores the authoritative risk result; this local copy drives the instant
 * "Assessment Result" screen and the live "complete?" gate in the modal.
 */

/** The checklist form as edited in the UI (`''` = unanswered). */
export interface AssessmentForm {
  appetite: AppetiteValue | ''
  activityLevel: ActivityLevelValue | ''
  movement: MovementValue | ''
  physicalCondition: PhysicalConditionValue | ''
  behavior: BehaviorValue | ''
  otherSigns: OtherSignsValue | ''
  notes: string
}

export const EMPTY_ASSESSMENT_FORM: AssessmentForm = {
  appetite: '',
  activityLevel: '',
  movement: '',
  physicalCondition: '',
  behavior: '',
  otherSigns: '',
  notes: '',
}

/**
 * The six questions, in Figma order, with their radio options. `labelKey`s
 * look up the display text via `useLanguage().t()` at the call site (this
 * module has no React context) — the `value`s are the stored enum data and
 * are never translated.
 */
export const ASSESSMENT_QUESTIONS = [
  {
    key: 'appetite',
    labelKey: 'qAppetite',
    options: [
      { value: 'normal', labelKey: 'normal' },
      { value: 'reduced', labelKey: 'optReduced' },
      { value: 'no-appetite', labelKey: 'optNoAppetite' },
    ],
  },
  {
    key: 'activityLevel',
    labelKey: 'qActivityLevel',
    options: [
      { value: 'normal', labelKey: 'normal' },
      { value: 'less-active', labelKey: 'optLessActive' },
      { value: 'very-inactive', labelKey: 'optVeryInactive' },
    ],
  },
  {
    key: 'movement',
    labelKey: 'qMovement',
    options: [
      { value: 'normal', labelKey: 'normal' },
      { value: 'difficulty-walking', labelKey: 'optDifficultyWalking' },
    ],
  },
  {
    key: 'physicalCondition',
    labelKey: 'qPhysicalCondition',
    options: [
      { value: 'no-concern', labelKey: 'optNoVisibleConcern' },
      { value: 'swelling', labelKey: 'optSwelling' },
      { value: 'wound-or-injury', labelKey: 'optWoundOrInjury' },
    ],
  },
  {
    key: 'behavior',
    labelKey: 'qBehavior',
    options: [
      { value: 'normal', labelKey: 'normal' },
      { value: 'unusual', labelKey: 'optUnusualBehavior' },
    ],
  },
  {
    key: 'otherSigns',
    labelKey: 'qOtherSigns',
    options: [
      { value: 'none', labelKey: 'optNone' },
      { value: 'unusual-discharge', labelKey: 'optUnusualDischarge' },
      { value: 'other-concern', labelKey: 'optOtherConcern' },
    ],
  },
] as const satisfies ReadonlyArray<{
  key: keyof Omit<AssessmentForm, 'notes'>
  labelKey: TranslationKey
  options: ReadonlyArray<{ value: string; labelKey: TranslationKey }>
}>

const RECOMMENDATIONS: Record<RiskLevel, string> = {
  low: 'Sow appears to be in good condition. Continue regular care and ensure clean water is always available.',
  medium:
    'Continue monitoring the sow closely. Check her appetite and activity again during the next assessment. Inform the farm owner if the condition worsens.',
  high: 'Immediate attention is needed. Inform the farm owner right away and consider consulting a veterinarian. Closely observe the sow and document any changes.',
}

export interface AssessmentRisk {
  riskLevel: RiskLevel
  riskIndicators: string[]
  recommendation: string
}

/** Weighting mirrors the Figma prototype exactly. */
export function calculateAssessmentRisk(form: AssessmentForm): AssessmentRisk {
  const indicators: string[] = []
  let score = 0

  if (form.appetite === 'reduced') {
    score += 1
    indicators.push('Reduced appetite')
  } else if (form.appetite === 'no-appetite') {
    score += 2
    indicators.push('No appetite')
  }

  if (form.activityLevel === 'less-active') {
    score += 1
    indicators.push('Less active than usual')
  } else if (form.activityLevel === 'very-inactive') {
    score += 2
    indicators.push('Very inactive')
  }

  if (form.movement === 'difficulty-walking') {
    score += 2
    indicators.push('Difficulty walking')
  }

  if (form.physicalCondition === 'swelling') {
    score += 1
    indicators.push('Visible swelling')
  } else if (form.physicalCondition === 'wound-or-injury') {
    score += 2
    indicators.push('Wound or injury observed')
  }

  if (form.behavior === 'unusual') {
    score += 1
    indicators.push('Unusual behavior')
  }

  if (form.otherSigns === 'unusual-discharge') {
    score += 2
    indicators.push('Unusual discharge')
  } else if (form.otherSigns === 'other-concern') {
    score += 1
    indicators.push('Other concern noted')
  }

  const riskLevel: RiskLevel =
    score === 0 ? 'low' : score <= 3 ? 'medium' : 'high'

  return {
    riskLevel,
    riskIndicators: indicators,
    recommendation: RECOMMENDATIONS[riskLevel],
  }
}

/** True once every question has an answer. */
export function isAssessmentComplete(form: AssessmentForm): boolean {
  return (
    form.appetite !== '' &&
    form.activityLevel !== '' &&
    form.movement !== '' &&
    form.physicalCondition !== '' &&
    form.behavior !== '' &&
    form.otherSigns !== ''
  )
}

const RISK_META: Record<RiskLevel, { label: string; shortLabel: string }> = {
  low: { label: 'Normal', shortLabel: 'Normal' },
  medium: { label: 'Needs Monitoring', shortLabel: 'Monitoring' },
  high: { label: 'Needs Attention', shortLabel: 'Attention' },
}

export function riskLabel(level: RiskLevel): string {
  return RISK_META[level].label
}

export function riskShortLabel(level: RiskLevel): string {
  return RISK_META[level].shortLabel
}
