import { useLanguage } from '../../hooks/useLanguage'
import type { LitterEndReason } from '../../lib/types'
import { LITTER_END_CHOICES } from '../../lib/litterEnd'

/** "Her litter — what happened?": weaned (normal), all piglets died, or
 *  moved to another sow. Saved with the day, so her history says which. */
export function LitterEndChoice({
  value,
  onChange,
  testId = 'litter-end-choice',
}: {
  value: LitterEndReason
  onChange: (reason: LitterEndReason) => void
  testId?: string
}) {
  const { t } = useLanguage()
  return (
    <fieldset data-testid={testId} className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium text-neutral-700">{t('litterEndQuestion')}</legend>
      {LITTER_END_CHOICES.map((c) => {
        const on = value === c.value
        return (
          <label
            key={c.value}
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
              on ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-900' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            <input
              type="radio"
              name={testId}
              value={c.value}
              checked={on}
              onChange={() => onChange(c.value)}
              data-testid={`${testId}-${c.value}`}
              className="size-4 accent-emerald-600"
            />
            {t(c.labelKey)}
          </label>
        )
      })}
    </fieldset>
  )
}
