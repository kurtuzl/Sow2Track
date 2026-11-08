import { formatTranslation, translations, type TranslationKey } from './i18n/translations'
import type {
  AssessmentStage,
  HealthAssessment,
  HealthAssessmentInputV2,
  RiskLevel,
} from './types'

/**
 * Health Assessment v2 — the stage-aware checklist and its rules. The server
 * (backend/src/utils/assessmentRules.js) is the source of truth and also
 * applies "not improving" (her previous check); this copy drives the live
 * preview in the form. Keep the two in step.
 *
 * Scope: flags observable warning signs and suggests monitoring or a vet —
 * never a diagnosis or a treatment.
 */

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** One answer ('' = not answered yet). */
type Single = string
/** A tick-all-that-apply list (null = not answered yet; [] = None). */
type Multi = string[] | null

/** The checklist as filled in — only what the RRL supports and a caretaker
 *  can see on the daily feeding round, without tools (water, manure,
 *  breathing and temperature were dropped). */
export interface AssessmentFormV2 {
  appetite: Single
  activityLevel: Single
  movement: Single
  bodyCondition: Single
  bodySigns: Multi
  pregnancySigns: Multi
  udderSigns: Multi
  behavior: Single
  notes: string
}

export const EMPTY_FORM_V2: AssessmentFormV2 = {
  appetite: '',
  activityLevel: '',
  movement: '',
  bodyCondition: '',
  bodySigns: null,
  pregnancySigns: null,
  udderSigns: null,
  behavior: '',
  notes: '',
}

export type SingleKey = 'appetite' | 'activityLevel' | 'movement' | 'bodyCondition' | 'behavior'
export type MultiKey = 'bodySigns' | 'pregnancySigns' | 'udderSigns'

export interface QuestionV2 {
  key: SingleKey | MultiKey
  labelKey: TranslationKey
  multi: boolean
  options: ReadonlyArray<{ value: string; labelKey: TranslationKey }>
}

const q = (key: QuestionV2['key'], labelKey: TranslationKey, multi: boolean, options: [string, TranslationKey][]): QuestionV2 => ({
  key,
  labelKey,
  multi,
  options: options.map(([value, k]) => ({ value, labelKey: k })),
})

// Signs of a pregnancy in trouble, as a farmer sees them.
const PREGNANCY = q('pregnancySigns', 'qPregnancySigns', true, [
  ['pus-discharge', 'optPusDischarge'],
  ['bleeding', 'optVulvaBleeding'],
  ['early-farrowing', 'optEarlyFarrowing'],
])
// Waiting for her check: only pus-like discharge (clear mucus after breeding
// can be normal) — kept in pregnancySigns, same as the server.
const AFTER_BREEDING = q('pregnancySigns', 'qVulvaDischarge', true, [['pus-discharge', 'optPusDischarge']])
const UDDER = q('udderSigns', 'qUdderSigns', true, [
  ['hard-hot-red', 'optUdderHardHotRed'],
  ['refuses-nursing', 'optRefusesNursing'],
  ['piglets-hungry', 'optPigletsHungry'],
  ['bad-discharge', 'optBadDischarge'],
])

/** The checklist, in sections: eating & energy, walking & body, the
 *  stage-only section (pregnancy signs for a confirmed pregnancy, udder &
 *  nursing after farrowing; nothing when Open or waiting for her check),
 *  behavior. Notes and photos follow. */
export function sectionsFor(stage: AssessmentStage): { titleKey: TranslationKey; questions: QuestionV2[] }[] {
  const stageSection =
    stage === 'gestation'
      ? [{ titleKey: 'secPregnancy' as TranslationKey, questions: [PREGNANCY] }]
      : stage === 'bred'
        ? [{ titleKey: 'secAfterBreeding' as TranslationKey, questions: [AFTER_BREEDING] }]
      : stage === 'lactating'
        ? [{ titleKey: 'secUdder' as TranslationKey, questions: [UDDER] }]
        : []
  return [
    {
      titleKey: 'secEatingEnergy',
      questions: [
        q('appetite', 'qAppetiteV2', false, [['normal', 'optNormalV2'], ['reduced', 'optEatingLess'], ['no-appetite', 'optNotEating']]),
        q('activityLevel', 'qActivityV2', false, [['normal', 'optNormalV2'], ['less-active', 'optLessActiveV2'], ['very-inactive', 'optWeakWontGetUp']]),
      ],
    },
    {
      titleKey: 'secWalkingBody',
      questions: [
        q('movement', 'qLegsWalking', false, [['normal', 'optNormalV2'], ['difficulty-walking', 'optLimping'], ['cannot-stand', 'optCannotStand']]),
        q('bodyCondition', 'qBodyCondition', false, [['thin', 'optThin'], ['good', 'optGoodBody'], ['fat', 'optFat']]),
        q('bodySigns', 'qBodySigns', true, [
          ['swelling', 'optSwellingLump'],
          ['wound', 'optWound'],
          ['sores', 'optSores'],
          ['vulva-injury', 'optVulvaInjury'],
          ['skin-redness', 'optSkinRedness'],
        ]),
      ],
    },
    ...stageSection,
    {
      titleKey: 'secBehavior',
      questions: [
        q('behavior', 'qBehaviorV2', false, [['normal', 'optNormalV2'], ['restless', 'optRestless'], ['isolating', 'optIsolating'], ['aggressive', 'optAggressive']]),
      ],
    },
  ]
}

/** Every question of her stage answered (lists: None counts). */
export function isFormV2Complete(form: AssessmentFormV2, stage: AssessmentStage): boolean {
  const questions = sectionsFor(stage).flatMap((s) => s.questions)
  return questions.every((qq) => (qq.multi ? form[qq.key as MultiKey] !== null : form[qq.key as SingleKey] !== ''))
}

/** The request body for a completed form. */
export function toInputV2(
  form: AssessmentFormV2,
  stage: AssessmentStage,
  sowId: string,
  extra: { photos?: string[]; taskId?: string } = {},
): HealthAssessmentInputV2 {
  const list = (key: MultiKey, applies: boolean) => (applies ? (form[key] ?? []) : []) as never[]
  return {
    formVersion: 2,
    sowId,
    appetite: form.appetite as HealthAssessmentInputV2['appetite'],
    activityLevel: form.activityLevel as HealthAssessmentInputV2['activityLevel'],
    movement: form.movement as HealthAssessmentInputV2['movement'],
    bodyCondition: form.bodyCondition as HealthAssessmentInputV2['bodyCondition'],
    bodySigns: list('bodySigns', true),
    pregnancySigns: list('pregnancySigns', stage === 'gestation' || stage === 'bred'),
    udderSigns: list('udderSigns', stage === 'lactating'),
    behavior: form.behavior as HealthAssessmentInputV2['behavior'],
    ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
    ...(extra.photos && extra.photos.length > 0 ? { photos: extra.photos } : {}),
    ...(extra.taskId ? { taskId: extra.taskId } : {}),
  }
}

/** A v2 assessment as an editable form (Condition History). */
export function formFromAssessment(a: HealthAssessment): AssessmentFormV2 {
  return {
    appetite: a.appetite,
    activityLevel: a.activityLevel,
    movement: a.movement,
    bodyCondition: a.bodyCondition ?? '',
    bodySigns: a.bodySigns ?? [],
    // Only the current options (an earlier one can't be sent again).
    pregnancySigns: (a.pregnancySigns ?? []).filter((v) => PREGNANCY.options.some((o) => o.value === v)),
    udderSigns: a.udderSigns ?? [],
    behavior: a.behavior,
    notes: a.notes ?? '',
  }
}

// ── Rules (mirror of the server) ─────────────────────────────────────────

const NEAR_FARROWING_DAY = 110
const EARLY_POSTPARTUM_LAST_DAY = 1

const RED = new Set([
  'appetite.none', 'activity.weak', 'movement.cannotStand', 'pregnancy.bleeding', 'pregnancy.earlyFarrowing',
  'udder.hardHotRed', 'udder.badDischarge',
])

const SINGLE_CODES: Record<SingleKey, Record<string, string>> = {
  appetite: { reduced: 'appetite.reduced', 'no-appetite': 'appetite.none' },
  activityLevel: { 'less-active': 'activity.less', 'very-inactive': 'activity.weak' },
  movement: { 'difficulty-walking': 'movement.limping', 'cannot-stand': 'movement.cannotStand' },
  bodyCondition: { thin: 'body.thin', fat: 'body.fat' },
  behavior: { restless: 'behavior.restless', isolating: 'behavior.isolating', aggressive: 'behavior.aggressive' },
}
const MULTI_CODES: Record<MultiKey, Record<string, string>> = {
  bodySigns: {
    swelling: 'signs.swelling',
    wound: 'signs.wound',
    sores: 'signs.sores',
    'vulva-injury': 'signs.vulvaInjury',
    'skin-redness': 'signs.skinRedness',
  },
  pregnancySigns: {
    'pus-discharge': 'pregnancy.pusDischarge',
    bleeding: 'pregnancy.bleeding',
    'early-farrowing': 'pregnancy.earlyFarrowing',
  },
  udderSigns: {
    'hard-hot-red': 'udder.hardHotRed',
    'refuses-nursing': 'udder.refusesNursing',
    'piglets-hungry': 'udder.pigletsHungry',
    'bad-discharge': 'udder.badDischarge',
  },
}

export interface StageDays {
  stage: AssessmentStage
  gestationDay?: number | null
  daysAfterFarrowing?: number | null
}

export const stageContext = ({ stage, gestationDay, daysAfterFarrowing }: StageDays) => ({
  nearFarrowing: stage === 'gestation' && (gestationDay ?? 0) >= NEAR_FARROWING_DAY,
  earlyPostpartum:
    stage === 'lactating' && daysAfterFarrowing !== null && daysAfterFarrowing !== undefined &&
    daysAfterFarrowing <= EARLY_POSTPARTUM_LAST_DAY,
})

/** The live preview: the result the server will give (before "not improving"). */
export function previewRiskV2(form: AssessmentFormV2, days: StageDays): { riskLevel: RiskLevel; codes: string[]; softCodes: string[] } {
  const codes: string[] = []
  const push = (c: string | undefined) => c && !codes.includes(c) && codes.push(c)
  push(SINGLE_CODES.appetite[form.appetite])
  push(SINGLE_CODES.activityLevel[form.activityLevel])
  push(SINGLE_CODES.movement[form.movement])
  push(SINGLE_CODES.bodyCondition[form.bodyCondition])
  for (const v of form.bodySigns ?? []) push(MULTI_CODES.bodySigns[v])
  if (days.stage === 'gestation' || days.stage === 'bred') for (const v of form.pregnancySigns ?? []) push(MULTI_CODES.pregnancySigns[v])
  if (days.stage === 'lactating') for (const v of form.udderSigns ?? []) push(MULTI_CODES.udderSigns[v])
  push(SINGLE_CODES.behavior[form.behavior])
  const ctx = stageContext(days)
  const soft: string[] = []
  // From about day 110, straining or piglets coming is likely farrowing.
  if (ctx.nearFarrowing) for (const c of ['appetite.reduced', 'behavior.restless', 'pregnancy.earlyFarrowing']) if (codes.includes(c)) soft.push(c)
  if (ctx.earlyPostpartum && codes.includes('appetite.reduced')) soft.push('appetite.reduced')
  const counted = codes.filter((c) => !soft.includes(c))
  const isRed = (c: string) => RED.has(c) && !(c === 'appetite.none' && (ctx.nearFarrowing || ctx.earlyPostpartum))
  const red = counted.filter(isRed).length
  const watch = counted.length - red
  const riskLevel: RiskLevel = red > 0 || watch >= 3 ? 'high' : watch > 0 ? 'medium' : 'low'
  return { riskLevel, codes, softCodes: soft }
}

// ── Showing a result ─────────────────────────────────────────────────────

const SIGN_KEYS: Record<string, TranslationKey> = {
  'appetite.reduced': 'signAppetiteReduced',
  'appetite.none': 'signAppetiteNone',
  'water.less': 'signWaterLess',
  'activity.less': 'signActivityLess',
  'activity.weak': 'signActivityWeak',
  'movement.limping': 'signMovementLimping',
  'movement.cannotStand': 'signMovementCannotStand',
  'breathing.coughing': 'signBreathingCoughing',
  'breathing.heavy': 'signBreathingHeavy',
  'body.thin': 'signBodyThin',
  'body.fat': 'signBodyFat',
  'signs.swelling': 'signSwelling',
  'signs.wound': 'signWound',
  'signs.skinRedness': 'signSkinRedness',
  'signs.sores': 'signSores',
  'signs.vulvaInjury': 'signVulvaInjury',
  'pregnancy.pusDischarge': 'signPusDischarge',
  'pregnancy.bleeding': 'signVulvaBleeding',
  'pregnancy.earlyFarrowing': 'signEarlyFarrowing',
  'pregnancy.discharge': 'signPregnancyDischarge',
  'pregnancy.bloodyDischarge': 'signPregnancyBloodyDischarge',
  'pregnancy.straining': 'signPregnancyStraining',
  'pregnancy.abortion': 'signPregnancyAbortion',
  'udder.hardHotRed': 'signUdderHardHotRed',
  'udder.refusesNursing': 'signUdderRefusesNursing',
  'udder.pigletsHungry': 'signUdderPigletsHungry',
  'udder.badDischarge': 'signUdderBadDischarge',
  'manure.hard': 'signManureHard',
  'manure.watery': 'signManureWatery',
  'manure.bloody': 'signManureBloody',
  'behavior.restless': 'signBehaviorRestless',
  'behavior.isolating': 'signBehaviorIsolating',
  'behavior.aggressive': 'signBehaviorAggressive',
  'behavior.unusual': 'signBehaviorUnusual',
  'temp.raised': 'signTempRaised',
  'temp.fever': 'signTempFever',
  'other.discharge': 'signOtherDischarge',
  'other.concern': 'signOtherConcern',
}

/** The signs to show, translated, with whether each can be normal for her
 *  stage. Falls back to the stored English labels (older records). */
export function signsOf(a: Pick<HealthAssessment, 'indicatorCodes' | 'riskIndicators' | 'advice'>, t: T): { code: string; label: string; soft: boolean }[] {
  const codes = a.indicatorCodes
  // Older records kept only the English label: show it in her language too.
  if (!codes || codes.length === 0)
    return a.riskIndicators.map((label) => {
      const code = codeOfEnglishLabel(label)
      return { code: code ?? label, label: code ? t(SIGN_KEYS[code]) : label, soft: false }
    })
  const soft = a.advice?.softCodes ?? []
  return codes.map((code) => ({ code, label: SIGN_KEYS[code] ? t(SIGN_KEYS[code]) : code, soft: soft.includes(code) }))
}

function codeOfEnglishLabel(label: string): string | null {
  const l = label.trim().toLowerCase()
  for (const [code, key] of Object.entries(SIGN_KEYS)) if (translations.en[key].toLowerCase() === l) return code
  return null
}

/** The words the search looks in for her signs: each sign in the app's
 *  language, in English, and its plain name ("appetite reduced") — so
 *  "appetite", "eating" or "kinakain" all find her. */
export function signsWithWords(
  a: Pick<HealthAssessment, 'indicatorCodes' | 'riskIndicators' | 'advice'>,
  t: T,
): { label: string; words: string }[] {
  const en: T = (key, values) => formatTranslation(translations.en[key], values ?? {})
  const plain = (code: string) => code.replace(/[._]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
  const inEnglish = signsOf(a, en)
  return signsOf(a, t).map((x, i) => ({
    label: x.label,
    words: `${x.label} ${inEnglish[i]?.label ?? ''} ${plain(x.code)}`.toLowerCase(),
  }))
}

export const signWordsOf = (a: Pick<HealthAssessment, 'indicatorCodes' | 'riskIndicators' | 'advice'>, t: T): string =>
  signsWithWords(a, t)
    .map((x) => x.words)
    .join(' · ')

export const signLabel = (code: string, t: T): string => (SIGN_KEYS[code] ? t(SIGN_KEYS[code]) : code)

const TIP_KEYS: Record<string, TranslationKey> = {
  'tip.notImproving': 'tipNotImproving',
  'tip.nearFarrowing': 'tipNearFarrowing',
  'tip.earlyPostpartum': 'tipEarlyPostpartum',
  'tip.pregnancyProblem': 'tipPregnancyProblem',
  'tip.discharge': 'tipDischarge',
  'tip.udder': 'tipUdder',
  'tip.cannotStand': 'tipCannotStand',
  'tip.breathing': 'tipBreathing',
  'tip.temperature': 'tipTemperature',
  'tip.feedWater': 'tipFeedWater',
  'tip.footing': 'tipFooting',
  'tip.wounds': 'tipWounds',
  'tip.skin': 'tipSkin',
  'tip.bodyThin': 'tipBodyThin',
  'tip.bodyFat': 'tipBodyFat',
  'tip.manureHard': 'tipManureHard',
  'tip.manureWatery': 'tipManureWatery',
  'tip.bullying': 'tipBullying',
}

export type ViewerRole = 'owner' | 'caretaker'

/** The Suggested next step: a main line for her result written for who's
 *  reading it, the practical tips, and the "guide, not a diagnosis" note. */
export function suggestionFor(
  a: Pick<HealthAssessment, 'riskLevel' | 'advice'>,
  role: ViewerRole,
  t: T,
): { main: string; tips: string[]; disclaimer: string } {
  const main =
    a.riskLevel === 'high'
      ? t(role === 'owner' ? 'suggestHighOwner' : 'suggestHighCaretaker')
      : a.riskLevel === 'medium'
        ? t(role === 'owner' ? 'suggestMediumOwner' : 'suggestMediumCaretaker')
        : t('suggestLow')
  const tips = (a.advice?.tips ?? []).filter((tip) => TIP_KEYS[tip]).map((tip) => t(TIP_KEYS[tip]))
  return { main, tips, disclaimer: t('suggestDisclaimer') }
}

/** Her stage's name. */
export const STAGE_LABEL_KEYS: Record<AssessmentStage, TranslationKey> = {
  gestation: 'stageGestation',
  lactating: 'stageLactating',
  open: 'stageOpen',
  bred: 'stageBred',
}
