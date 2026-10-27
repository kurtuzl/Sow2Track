import { CheckCircle2, MinusCircle } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDisplayDate } from '../../../lib/dates'
import { daysBetween, PLANNED_WEANING_DAYS } from '../../../lib/vaccinationTimeline'
import { litterEndDetails, litterEndSummaryKey } from '../../../lib/litterEnd'
import type { Breeding } from '../../../lib/types'

/** Top of her After Farrowing / Piglets care once her litter has ended:
 *  weaned (with "Weaned early · Day 24" before Day 30), or — all died /
 *  gone early (older: moved away) — "Weaning · Not needed" and what happened. */
export function LitterEndedLine({
  breeding,
  pigletsSold = false,
  onPigletsSold,
  onUndoPigletsSold,
  busy = false,
}: {
  breeding: Breeding
  /** Her weaned piglets were marked sold (their plans left: not needed). */
  pigletsSold?: boolean
  /** "Piglets sold" — weaned piglets sold (the Owner, while her care is open). */
  onPigletsSold?: () => void
  onUndoPigletsSold?: () => void
  busy?: boolean
}) {
  const { t, language } = useLanguage()
  if (!breeding.weanedOn || !breeding.farrowingDate) return null
  const date = formatDisplayDate(breeding.weanedOn, language)

  if (breeding.litterEndReason !== 'died' && breeding.litterEndReason !== 'gone' && breeding.litterEndReason !== 'fostered') {
    const day = daysBetween(breeding.farrowingDate, breeding.weanedOn)
    const early = day < PLANNED_WEANING_DAYS
    return (
      <div
        data-testid="care-litter-ended"
        data-early={early ? 'true' : 'false'}
        className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-neutral-100 px-4 py-2.5 text-sm text-neutral-700"
      >
        <CheckCircle2 aria-hidden="true" className="size-4 flex-shrink-0 text-emerald-600" />
        <span className="font-medium">{t('litterEndSummaryWeaned', { date })}</span>
        {breeding.weanedCount != null && (
          <span className="text-neutral-500">· {t('litterHistCount', { n: breeding.weanedCount, total: breeding.bornAlive ?? 0 })}</span>
        )}
        {early && (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
            {t('careWeanedEarly', { day })}
          </span>
        )}
        {pigletsSold ? (
          <span data-testid="litter-piglets-sold" className="flex items-center gap-1.5">
            <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs font-semibold text-neutral-600">
              {t('litterPigletsSoldOn')}
            </span>
            {onUndoPigletsSold && (
              <button
                type="button"
                data-testid="litter-piglets-sold-undo"
                onClick={onUndoPigletsSold}
                disabled={busy}
                className="text-xs font-semibold text-neutral-500 underline-offset-2 hover:text-neutral-700 hover:underline disabled:opacity-60"
              >
                {t('litterPigletsSoldUndo')}
              </button>
            )}
          </span>
        ) : (
          onPigletsSold && (
            <button
              type="button"
              data-testid="litter-piglets-sold-button"
              onClick={onPigletsSold}
              disabled={busy}
              className="ml-auto rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-50 disabled:opacity-60"
            >
              {t('litterPigletsSoldButton')}
            </button>
          )
        )}
      </div>
    )
  }

  const what = [t(litterEndSummaryKey(breeding.litterEndReason), { date }), litterEndDetails(breeding, t)]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      data-testid="care-litter-ended"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-neutral-100 bg-neutral-50 px-4 py-2.5 text-sm text-neutral-500"
    >
      <MinusCircle aria-hidden="true" className="size-4 flex-shrink-0 text-neutral-400" />
      <span className="font-medium text-neutral-600">{t('careWeaningNotNeeded')}</span>
      <span>— {what}</span>
    </div>
  )
}
