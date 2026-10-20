import { useLanguage } from '../../hooks/useLanguage'
import { FieldError } from '../ui/FormNotes'
import {
  sectionsFor,
  stageContext,
  type AssessmentFormV2,
  type MultiKey,
  type QuestionV2,
  type SingleKey,
  type StageDays,
} from '../../lib/assessmentRules'

interface Props {
  form: AssessmentFormV2
  onChange: (next: AssessmentFormV2) => void
  days: StageDays
  /** Smaller controls (Condition History's inline edit). */
  compact?: boolean
  /** Save was pressed with questions left: those turn red. */
  showMissing?: boolean
}

// The Health Assessment v2 checklist: short sections, one tap per answer.
// Single questions are levels of one thing (pick one); sign lists can have
// several at once ("None" clears the rest). The stage decides the stage-only
// section (pregnancy signs / udder & nursing / none when Open).
export function AssessmentChecklist({ form, onChange, days, compact = false, showMissing = false }: Props) {
  const { t } = useLanguage()
  const sections = sectionsFor(days.stage)
  const ctx = stageContext(days)
  // Questions are numbered across sections.
  const numbers = new Map(sections.flatMap((sec) => sec.questions).map((qq, i) => [qq.key, i + 1]))

  function setSingle(key: SingleKey, value: string) {
    onChange({ ...form, [key]: value })
  }

  function toggleMulti(key: MultiKey, value: string | null) {
    const current = form[key] ?? []
    // null = "None" — clears every sign.
    const next = value === null ? [] : current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
    onChange({ ...form, [key]: next })
  }

  const chip = (selected: boolean, label: string, onClick: () => void, testId: string, multi: boolean, missing = false) => (
    <button
      key={testId}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`flex items-center gap-2 rounded-xl border-2 text-left font-medium transition-colors ${
        compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
      } ${
        selected
          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
          : missing
            ? 'border-red-400 bg-white text-neutral-700 hover:border-red-500'
            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-4 flex-shrink-0 items-center justify-center border-2 ${multi ? 'rounded' : 'rounded-full'} ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && <span className={`size-1.5 bg-white ${multi ? 'rounded-sm' : 'rounded-full'}`} />}
      </span>
      {label}
    </button>
  )

  function renderQuestion(question: QuestionV2) {
    const multi = question.multi
    const list = multi ? form[question.key as MultiKey] : null
    const missing = showMissing && (multi ? list === null : form[question.key as SingleKey] === '')
    return (
      <div key={question.key} data-testid={`q-${question.key}`} data-invalid={missing ? true : undefined}>
        <div className="mb-2 flex items-baseline gap-2">
          <span className="flex size-6 flex-shrink-0 items-center justify-center self-center rounded-full bg-emerald-600 text-xs font-bold text-white">
            {numbers.get(question.key)}
          </span>
          <span className={`font-semibold text-neutral-800 ${compact ? 'text-xs' : ''}`}>{t(question.labelKey)}</span>
          <span className="text-xs text-neutral-400">{t(multi ? 'tickAllYouSee' : 'pickOne')}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {multi
            ? [
                chip(list !== null && list.length === 0, t('optNoneSeen'), () => toggleMulti(question.key as MultiKey, null), `opt-${question.key}-none`, true, missing),
                ...question.options.map((opt) =>
                  chip(
                    Boolean(list?.includes(opt.value)),
                    t(opt.labelKey),
                    () => toggleMulti(question.key as MultiKey, opt.value),
                    `opt-${question.key}-${opt.value}`,
                    true,
                    missing,
                  ),
                ),
              ]
            : question.options.map((opt) =>
                chip(
                  form[question.key as SingleKey] === opt.value,
                  t(opt.labelKey),
                  () => setSingle(question.key as SingleKey, opt.value),
                  `opt-${question.key}-${opt.value}`,
                  false,
                  missing,
                ),
              )}
        </div>
        <FieldError error={missing && t('answerThis')} />
      </div>
    )
  }

  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      {(ctx.nearFarrowing || ctx.earlyPostpartum) && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800" data-testid="stage-note">
          {t(ctx.nearFarrowing ? 'nearFarrowingFormNote' : 'earlyPostpartumFormNote')}
        </p>
      )}
      {days.stage === 'open' && <p className="text-xs text-neutral-500">{t('assessOpenNote')}</p>}

      {sections.map((section) => (
        <section key={section.titleKey} className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{t(section.titleKey)}</h3>
          {section.questions.map(renderQuestion)}
        </section>
      ))}

    </div>
  )
}
