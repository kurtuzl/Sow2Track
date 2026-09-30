import { ChevronRight, ClipboardList, PawPrint, Plus, UserX } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  assignedSows: Sow[]
  activeTaskCount: number
  completedTaskCount: number
  busy: boolean
  onAssignSows: () => void
  onRemove: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onReviewLeaveRequest: () => void
  onViewDetails: () => void
}

/** Figma `Caretaker.tsx`'s Team Members card: avatar initial, 3-stat grid,
 *  colored "Assign Task"/"New Task" pills, assigned-sow tags, and a
 *  "View Full Details" footer. Farrowing access is no longer a separate
 *  toggle here (Requirement 18) — an assigned sow alone now grants it. */
export function TeamMemberCard({
  caretaker,
  assignedSows,
  activeTaskCount,
  completedTaskCount,
  busy,
  onAssignSows,
  onRemove,
  onAssignTask,
  onCreateTask,
  onReviewLeaveRequest,
  onViewDetails,
}: Props) {
  const { t } = useLanguage()
  const hasPendingLeave = caretaker.leaveRequest?.status === 'pending'

  return (
    <div
      className={`rounded-2xl border bg-white p-5 shadow-sm transition-shadow hover:shadow-md ${
        hasPendingLeave ? 'border-amber-200' : 'border-neutral-100'
      }`}
    >
      {hasPendingLeave && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
          <span className="size-2 flex-shrink-0 rounded-full bg-amber-500" />
          <p className="flex-1 text-sm font-semibold text-amber-800">
            {t('leaveRequestBannerText', { name: caretaker.name })}
          </p>
          <button
            type="button"
            onClick={onReviewLeaveRequest}
            className="whitespace-nowrap text-sm font-bold text-amber-700 underline hover:text-amber-900"
          >
            {t('reviewButton')}
          </button>
        </div>
      )}

      <div className="flex items-start justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-14 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100">
            <span className="text-xl font-bold text-emerald-700">
              {caretaker.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold leading-tight text-neutral-900">{caretaker.name}</h3>
            <p className="mt-0.5 truncate text-sm text-neutral-500">{caretaker.email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              {t('activeStatusLabel')}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2 border-t border-neutral-100 pt-4">
        <button
          type="button"
          onClick={onAssignSows}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <PawPrint className="size-4" />
          {t('assignSows')}
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserX className="size-4" />
          {t('removeCaretaker')}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-neutral-50 p-3.5">
          <div className="text-2xl font-bold text-neutral-900">{assignedSows.length}</div>
          <div className="mt-1 text-sm text-neutral-500">{t('assignedSowsLabel')}</div>
        </div>
        <div className="rounded-xl bg-neutral-50 p-3.5">
          <div className="text-2xl font-bold text-neutral-900">{activeTaskCount}</div>
          <div className="mt-1 text-sm text-neutral-500">{t('activeTasksLabel')}</div>
        </div>
        <div className="rounded-xl bg-neutral-50 p-3.5">
          <div className="text-2xl font-bold text-emerald-600">{completedTaskCount}</div>
          <div className="mt-1 text-sm text-neutral-500">{t('completedLabel')}</div>
        </div>
      </div>

      <div className="mt-4 flex gap-2 border-t border-neutral-100 pt-4">
        <button
          type="button"
          onClick={onAssignTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-purple-50 px-3 py-2.5 text-sm font-semibold text-purple-700 transition-colors hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ClipboardList className="size-4" />
          {t('assignTask')}
        </button>
        <button
          type="button"
          onClick={onCreateTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="size-4" />
          {t('newTaskButton')}
        </button>
      </div>

      {assignedSows.length > 0 && (
        <div className="mt-4 border-t border-neutral-100 pt-4">
          <div className="mb-2 text-sm font-medium text-neutral-500">{t('assignedSowsLabel')}</div>
          <div className="flex flex-wrap gap-2">
            {assignedSows.map((sow) => (
              <span
                key={sow.id}
                className="rounded-lg border px-3 py-1 text-sm font-medium"
                style={{ backgroundColor: '#fdf2f8', color: '#EC4899', borderColor: '#f9a8d4' }}
              >
                {sow.tagId}
              </span>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onViewDetails}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-neutral-600 transition-colors hover:bg-neutral-50"
      >
        {t('viewFullDetails')}
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}
