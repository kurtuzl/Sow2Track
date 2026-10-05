import { AlertTriangle, CheckCircle2, ClipboardList, PiggyBank } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

interface Props {
  assignedSows: number
  activeTasks: number
  overdueTasks: number
  completedTasks: number
  /** When set, the Overdue column becomes a button (used by the Team Member
   *  card and the modal to open/scroll to the Overdue Tasks section) instead
   *  of a plain figure. */
  onOverdueClick?: () => void
}

/** One unified 4-column metrics row — shared verbatim between the Team
 *  Member card and the Caretaker Details modal so the two always look like
 *  the same component system (same figures, same typography, same subtle
 *  hairline separation instead of four separate colored boxes). Mirrors the
 *  icon + value + label composition already used by `SowStatCard`, kept
 *  monochrome here (no tinted backgrounds) so the status colors stay
 *  reserved for Overdue/Completed only, and only when non-zero. */
export function CaretakerMetricsRow({
  assignedSows,
  activeTasks,
  overdueTasks,
  completedTasks,
  onOverdueClick,
}: Props) {
  const { t } = useLanguage()

  const overdueContent = (
    <>
      <AlertTriangle className={`mx-auto size-4 ${overdueTasks > 0 ? 'text-red-500' : 'text-neutral-300'}`} />
      <div className={`mt-1 text-xl font-bold ${overdueTasks > 0 ? 'text-red-600' : 'text-neutral-900'}`}>
        {overdueTasks}
      </div>
      <div className={`mt-0.5 text-[11px] ${overdueTasks > 0 ? 'text-red-500' : 'text-neutral-500'}`}>
        {t('overdueTasksLabel')}
      </div>
    </>
  )

  return (
    <div className="grid grid-cols-4 divide-x divide-neutral-100 rounded-xl bg-neutral-50">
      <div className="px-2 py-3 text-center">
        <PiggyBank className="mx-auto size-4 text-neutral-400" />
        <div className="mt-1 text-xl font-bold text-neutral-900">{assignedSows}</div>
        <div className="mt-0.5 text-[11px] text-neutral-500">{t('assignedSowsLabel')}</div>
      </div>
      <div className="px-2 py-3 text-center">
        <ClipboardList className="mx-auto size-4 text-neutral-400" />
        <div className="mt-1 text-xl font-bold text-neutral-900">{activeTasks}</div>
        <div className="mt-0.5 text-[11px] text-neutral-500">{t('activeTasksLabel')}</div>
      </div>
      {onOverdueClick ? (
        <button
          type="button"
          onClick={onOverdueClick}
          className="rounded-none px-2 py-3 text-center transition-colors hover:bg-neutral-100"
        >
          {overdueContent}
        </button>
      ) : (
        <div className="px-2 py-3 text-center">{overdueContent}</div>
      )}
      <div className="px-2 py-3 text-center">
        <CheckCircle2 className="mx-auto size-4 text-emerald-500" />
        <div className="mt-1 text-xl font-bold text-emerald-700">{completedTasks}</div>
        <div className="mt-0.5 text-[11px] text-emerald-600">{t('completedLabel')}</div>
      </div>
    </div>
  )
}
