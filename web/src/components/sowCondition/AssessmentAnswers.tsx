import { ASSESSMENT_QUESTIONS } from '../../lib/assessment'
import { sectionsFor, type MultiKey, type SingleKey } from '../../lib/assessmentRules'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { HealthAssessment } from '../../lib/types'

// The answers of one assessment, as a compact grid — what was checked and
// what was found (anything other than normal is highlighted). Handles both
// the original six questions (v1) and the stage-aware checklist (v2).

const V1_FIELDS = [
  { key: 'appetite', labelKey: 'qAppetite' },
  { key: 'activityLevel', labelKey: 'qActivityLevel' },
  { key: 'movement', labelKey: 'qMovement' },
  { key: 'physicalCondition', labelKey: 'qPhysicalCondition' },
  { key: 'behavior', labelKey: 'qBehavior' },
  { key: 'otherSigns', labelKey: 'qOtherSigns' },
] as const satisfies ReadonlyArray<{ key: string; labelKey: TranslationKey }>

const NORMAL_VALUES = new Set(['normal', 'no-concern', 'none', 'good'])

// The earlier pregnancy options — only on assessments saved with them.
const EARLIER_OPTION_KEYS: Record<string, TranslationKey> = {
  discharge: 'optDischarge',
  'bloody-discharge': 'optBloodyDischarge',
  straining: 'optStraining',
  'abortion-signs': 'optAbortionSigns',
  'pus-discharge': 'optPusDischarge',
  bleeding: 'optVulvaBleeding',
  'early-farrowing': 'optEarlyFarrowing',
}

function Cell({ label, value, normal }: { label: string; value: string; normal: boolean }) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs ${
        normal ? 'border-neutral-200 bg-neutral-50 text-neutral-700' : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
    >
      <div className="mb-0.5 font-semibold text-neutral-500">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  )
}

export function AnswersGrid({ assessment }: { assessment: HealthAssessment }) {
  const { t } = useLanguage()

  if (assessment.formVersion !== 2) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="answers-grid">
        {V1_FIELDS.map(({ key, labelKey }) => {
          const value = (assessment[key] ?? '') as string
          const optionKey = ASSESSMENT_QUESTIONS.find((q) => q.key === key)?.options.find((o) => o.value === value)?.labelKey
          return (
            <Cell key={key} label={t(labelKey)} value={optionKey ? t(optionKey) : value} normal={NORMAL_VALUES.has(value)} />
          )
        })}
      </div>
    )
  }

  const questions = sectionsFor(assessment.stage ?? 'gestation').flatMap((s) => s.questions)
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="answers-grid">
      {questions.map((q) => {
        if (q.multi) {
          const list = (assessment[q.key as MultiKey] ?? []) as string[]
          const value = list.length === 0
            ? t('optNoneSeen')
            : list.map((v) => {
                const k = q.options.find((o) => o.value === v)?.labelKey ?? EARLIER_OPTION_KEYS[v]
                return k ? t(k) : v
              }).join(', ')
          return <Cell key={q.key} label={t(q.labelKey)} value={value} normal={list.length === 0} />
        }
        const value = (assessment[q.key as SingleKey] ?? '') as string
        const k = q.options.find((o) => o.value === value)?.labelKey
        return <Cell key={q.key} label={t(q.labelKey)} value={k ? t(k) : value || '—'} normal={NORMAL_VALUES.has(value)} />
      })}
      {/* Pregnancy signs recorded where the section isn't asked any more. */}
      {!questions.some((q) => q.key === 'pregnancySigns') && (assessment.pregnancySigns ?? []).length > 0 && (
        <Cell
          label={t('qPregnancySigns')}
          value={(assessment.pregnancySigns ?? []).map((v) => (EARLIER_OPTION_KEYS[v] ? t(EARLIER_OPTION_KEYS[v]) : v)).join(', ')}
          normal={false}
        />
      )}
      {/* Asked by the earlier checklist only — shown when answered. */}
      {assessment.waterIntake && (
        <Cell
          label={t('qWater')}
          value={t(({ normal: 'optNormalV2', less: 'optDrinkingLess', unsure: 'optNotSure' } as const)[assessment.waterIntake])}
          normal={assessment.waterIntake !== 'less'}
        />
      )}
      {assessment.breathing && assessment.breathing.length > 0 && (
        <Cell
          label={t('qBreathingSigns')}
          value={assessment.breathing
            .map((v) => t(v === 'coughing' ? 'optCoughing' : 'optHeavyBreathing'))
            .join(', ')}
          normal={false}
        />
      )}
      {assessment.manure && (
        <Cell
          label={t('qManure')}
          value={t(
            ({ normal: 'optNormalV2', hard: 'optManureHard', watery: 'optManureWatery', bloody: 'optManureBloody' } as const)[
              assessment.manure
            ],
          )}
          normal={assessment.manure === 'normal'}
        />
      )}
      {assessment.temperatureC !== null && assessment.temperatureC !== undefined && (
        <Cell
          label={t('secTemperature')}
          value={`${assessment.temperatureC} °C`}
          normal={assessment.temperatureC < 39.5}
        />
      )}
    </div>
  )
}
