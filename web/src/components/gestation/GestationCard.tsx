import { Calendar, Pencil, TrendingUp, Trash2 } from 'lucide-react'
import type { Breeding } from '../../lib/types'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import {
  cappedGestationDay,
  daysUntilFarrowing,
  farrowingCountdownLabel,
  farrowingUrgency,
  gestationDay,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'

const PILL_TONE: Record<ReturnType<typeof farrowingUrgency>, string> = {
  overdue: 'bg-red-50 text-red-700',
  near: 'bg-amber-50 text-amber-700',
  onTrack: 'bg-emerald-50 text-emerald-700',
}

interface GestationCardProps {
  breeding: Breeding
  onEdit: () => void
  onDelete: () => void
  onFarrowed: () => void
}

// Confirmed-gestation card — the gestation-tracking parts of the Figma Make
// "Sow in Gestation" card (`src/app/components/pages/Home.tsx`). Daily logs and
// health assessments belong to later slices.
export function GestationCard({
  breeding,
  onEdit,
  onDelete,
  onFarrowed,
}: GestationCardProps) {
  const { t } = useLanguage()
  const day = gestationDay(breeding.breedingDate)
  const daysLeft = daysUntilFarrowing(breeding.expectedFarrowingDate)
  const urgency = farrowingUrgency(daysLeft)
  const progress = gestationProgress(day, breeding.gestationDays)

  const pillLabel = farrowingCountdownLabel(daysLeft, t)
  // Progress text stops at the cycle length; the pill shows any overdue days.
  const shownDay = cappedGestationDay(day, breeding.gestationDays)

  return (
    <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-all hover:shadow-md">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-neutral-900">{breeding.sowNumber}</h3>
          <p className="text-sm text-neutral-600">{breeding.breed || '—'}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-sm font-medium ${PILL_TONE[urgency]}`}
          >
            {pillLabel}
          </span>
          <button
            type="button"
            onClick={onEdit}
            aria-label={t('editBreeding')}
            className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
          >
            <Pencil className="size-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={t('deleteBreeding')}
            className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <Calendar className="size-4" />
          <span>{t('expectedShort', { date: formatDate(breeding.expectedFarrowingDate) })}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <TrendingUp className="size-4" />
          <span>{t('dayOfGestation', { day })}</span>
        </div>

        <div className="pt-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs text-neutral-600">{t('gestationProgress')}</span>
            <span className="text-xs font-semibold text-emerald-600">{progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
            <span>{t('dayOfTotalDays', { day: shownDay, total: breeding.gestationDays })}</span>
            <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-medium leading-normal text-emerald-700">
              {t('weekOfTotalWeeks', {
                week: gestationWeek(shownDay),
                total: totalGestationWeeks(breeding.gestationDays),
              })}
            </span>
          </div>
        </div>

        {breeding.notes && (
          <div className="mt-2 rounded-xl bg-blue-50 p-3">
            <div className="mb-1 text-xs font-medium text-blue-900">{t('notes')}</div>
            <div className="text-sm text-blue-800">{breeding.notes}</div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onFarrowed}
        className="mt-4 w-full rounded-xl bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 transition-colors duration-150 hover:bg-blue-100"
      >
        {t('farrowed')}
      </button>
    </div>
  )
}
