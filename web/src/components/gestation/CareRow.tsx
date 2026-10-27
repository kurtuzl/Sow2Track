import { AlertTriangle, ChevronRight, History, Syringe } from 'lucide-react'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, isLockedPlan } from '../../lib/vaccinationTimeline'
import { planWritable } from '../../lib/ownerWork'
import { useLanguage } from '../../hooks/useLanguage'

/** One row on a Sows in Gestation card: this cycle's care — what's next
 *  (with red / amber counts), or "No care planned yet" — and a button that
 *  opens her care (Vaccination & Care, just her). The automatic plans (pen
 *  cleaning, pen move, Weaning) don't count as planned care. */
export function CareRow({
  breedingId,
  records,
  breedings,
  onOpenCare,
  previousPlanCount = 0,
  onUsePreviousPlan,
  compact = false,
}: {
  breedingId: string
  records: VaccinationRecord[]
  breedings: Breeding[]
  onOpenCare: () => void
  /** Plans her last cycle had — "Use last cycle's plan" (a small link). */
  previousPlanCount?: number
  onUsePreviousPlan?: () => void
  /** One line: "Next · E. coli Vaccine · Nov 12" (the In Gestation card). */
  compact?: boolean
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const short = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  const care = records.filter((r) => r.breedingId === breedingId && !isLockedPlan(r))
  const soon = addDaysToDate(today, 7)
  const open = care
    .filter((r) => !r.completed && r.scheduledDate && planWritable(r, breedings, today, records))
    .sort((a, b) => a.scheduledDate!.localeCompare(b.scheduledDate!))
  const overdue = open.filter((r) => r.scheduledDate! < today).length
  const dueSoon = open.filter((r) => r.scheduledDate! >= today && r.scheduledDate! <= soon).length
  const next = open[0] ?? null
  const none = care.length === 0

  return (
    <div data-testid={`care-row-${breedingId}`} className={`flex items-center gap-2.5 px-1 ${compact ? 'py-1.5' : 'py-2'}`}>
      {none ? (
        <AlertTriangle aria-hidden="true" className="size-4 flex-shrink-0 text-amber-600" />
      ) : (
        <Syringe aria-hidden="true" className="size-4 flex-shrink-0 text-pink-500" />
      )}
      <div className="min-w-0 flex-1">
        <p className={`flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 ${compact ? 'hidden' : ''}`}>
          {t('afCareLabel')}
          {overdue > 0 && (
            <span className="rounded-full border border-red-200 bg-red-50 px-1.5 text-[10px] font-semibold text-red-700">
              {t('vaxOverdueCount', { n: overdue })}
            </span>
          )}
          {dueSoon > 0 && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-700">
              {t('vaxDueWeekCount', { n: dueSoon })}
            </span>
          )}
        </p>
        <p className={`truncate ${compact ? 'text-xs' : 'text-sm'} font-semibold ${none ? 'text-amber-800' : 'text-neutral-900'}`}>
          {compact && <span className="font-normal text-neutral-500">{t('afCareLabel')} · </span>}
          {compact && overdue > 0 && (
            <span className="mr-1 rounded-full border border-red-200 bg-red-50 px-1.5 text-[10px] font-semibold text-red-700">
              {t('vaxOverdueCount', { n: overdue })}
            </span>
          )}
          {compact && dueSoon > 0 && (
            <span className="mr-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-700">
              {t('vaxDueWeekCount', { n: dueSoon })}
            </span>
          )}
          {none
            ? t('afNoCarePlanned')
            : next
              ? t('afNextCare', { name: next.name, date: short(next.scheduledDate!) })
              : t('afAllCareDone')}
        </p>
        {/* Plan this pregnancy like her last one — one tap, then confirm. */}
        {previousPlanCount > 0 && onUsePreviousPlan && (
          <button
            type="button"
            data-testid="use-previous-plan"
            onClick={onUsePreviousPlan}
            className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
          >
            <History className="size-3.5" aria-hidden="true" />
            {t('previousPlanCardButton', { n: previousPlanCount })}
          </button>
        )}
      </div>
      <button
        type="button"
        data-testid={`care-row-open-${breedingId}`}
        onClick={onOpenCare}
        className="flex flex-shrink-0 items-center gap-0.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
      >
        {none ? t('afPlanCare') : t('afHerCare')}
        <ChevronRight className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}
