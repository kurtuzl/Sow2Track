import { AlertCircle } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate } from '../../lib/dates'
import type { Caretaker } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  assignedSowCount: number
  activeTaskCount: number
  onView: () => void
}

/** Figma `Caretaker.tsx`'s Leave Requests card — avatar initial, "Pending"
 *  chip, a red-tinted stat pair when the caretaker still has assignments,
 *  and a "View Request" button opening the full review modal. */
export function LeaveRequestCard({ caretaker, assignedSowCount, activeTaskCount, onView }: Props) {
  const { t } = useLanguage()
  const hasRisk = assignedSowCount > 0 || activeTaskCount > 0
  const requestedAt = caretaker.leaveRequest?.requestedAt ?? null

  return (
    <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start gap-3">
        <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
          <span className="text-base font-bold text-red-700">
            {caretaker.name.charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-neutral-900">{caretaker.name}</h3>
            <span className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
              <span className="size-1.5 rounded-full bg-amber-400" />
              {t('pendingStatusLabel')}
            </span>
            {hasRisk && <AlertCircle className="size-3.5 text-red-500" />}
          </div>
          <p className="mt-0.5 truncate text-xs text-neutral-500">{caretaker.email}</p>
        </div>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-neutral-50 p-2.5 text-center">
          <div
            className={`text-lg font-bold ${assignedSowCount > 0 ? 'text-red-600' : 'text-neutral-900'}`}
          >
            {assignedSowCount}
          </div>
          <div className="text-[10px] leading-tight text-neutral-500">{t('assignedSowsLabel')}</div>
        </div>
        <div className="rounded-xl bg-neutral-50 p-2.5 text-center">
          <div
            className={`text-lg font-bold ${activeTaskCount > 0 ? 'text-red-600' : 'text-neutral-900'}`}
          >
            {activeTaskCount}
          </div>
          <div className="text-[10px] leading-tight text-neutral-500">{t('activeTasksLabel')}</div>
        </div>
        <div className="rounded-xl bg-neutral-50 p-2.5 text-center">
          <div className="mb-0.5 text-[10px] leading-tight text-neutral-500">
            {t('leaveRequestedLabel')}
          </div>
          <div className="text-[10px] font-semibold leading-tight text-neutral-700">
            {formatDate(requestedAt)}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onView}
        className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
      >
        {t('viewRequestButton')}
      </button>
    </div>
  )
}
