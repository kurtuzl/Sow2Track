import type { MouseEvent } from 'react'
import { AlertCircle, ArrowRightLeft, CalendarClock, ChevronRight, Plus, UserPlus } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import { summarizeTasks } from '../../lib/caretakerTasks'
import { CaretakerAvatar, CaretakerStats, CaretakerStatusPill, CaretakerStripe, ProgressRing } from './CaretakerSummary'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  assignedSows: Sow[]
  /** The farm's breedings (kept for callers). */
  breedings?: Breeding[]
  /** Their tasks (open and done). */
  tasks: Task[]
  busy: boolean
  onAssignSows: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onReviewLeaveRequest: () => void
  onViewDetails: () => void
  /** Opens the details on their overdue tasks. */
  onViewOverdueTasks: () => void
}

/** Quiet text buttons beside New Task. */
const QUIET =
  'flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-60'

/**
 * A Team Members card — one story per caretaker: who and whether they're
 * behind (the pill, and the coloured edge on the left); a ring of tasks done
 * beside their sows, open and done; their next task; then New Task first,
 * Give My Task (hand them one of yours) and Assign Sow, and › for details.
 */
export function TeamMemberCard({
  caretaker,
  assignedSows,
  tasks,
  busy,
  onAssignSows,
  onAssignTask,
  onCreateTask,
  onReviewLeaveRequest,
  onViewDetails,
  onViewOverdueTasks,
}: Props) {
  const { t } = useLanguage()
  const today = getTodayString()
  const hasPendingLeave = caretaker.leaveRequest?.status === 'pending'
  const sum = summarizeTasks(tasks)
  const stop = (e: MouseEvent) => e.stopPropagation()

  return (
    <div
      data-testid={`team-member-${caretaker.id}`}
      onClick={onViewDetails}
      className={`relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-px hover:shadow-md ${
        hasPendingLeave ? 'border-amber-200' : 'border-neutral-200/70'
      }`}
    >
      <CaretakerStripe overdue={sum.overdue} dueToday={sum.dueToday} />

      {hasPendingLeave && (
        <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 py-2 pl-5 pr-4">
          <AlertCircle className="size-3.5 flex-shrink-0 text-amber-600" />
          <p className="flex-1 text-xs font-medium text-amber-800">
            {t('leaveRequestBannerText', { name: caretaker.name })}
          </p>
          <button
            type="button"
            onClick={(e) => {
              stop(e)
              onReviewLeaveRequest()
            }}
            className="whitespace-nowrap text-xs font-semibold text-amber-700 hover:text-amber-900"
          >
            {t('reviewButton')} →
          </button>
        </div>
      )}

      {/* Who — on a soft green band */}
      <div className="flex items-center gap-3 border-b border-emerald-100/70 bg-gradient-to-r from-emerald-50/80 via-emerald-50/30 to-white py-3 pl-5 pr-4">
        <CaretakerAvatar name={caretaker.name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-neutral-900">{caretaker.name}</h3>
          <p className="truncate text-xs text-neutral-500">
            {caretaker.email}
            {caretaker.joinedAt && ` · ${t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}`}
          </p>
        </div>
        {sum.overdue > 0 ? (
          <button
            type="button"
            data-testid="team-member-overdue"
            onClick={(e) => {
              stop(e)
              onViewOverdueTasks()
            }}
            className="flex-shrink-0"
          >
            <CaretakerStatusPill testId="team-member-status" overdue={sum.overdue} dueToday={sum.dueToday} />
          </button>
        ) : (
          <CaretakerStatusPill testId="team-member-status" overdue={0} dueToday={sum.dueToday} />
        )}
      </div>

      {/* Workload — the ring and the numbers, one row */}
      <div className="flex items-center gap-4 pb-2 pl-5 pr-4 pt-3">
        <ProgressRing done={sum.done} total={sum.total} />
        <div className="min-w-0 flex-1">
          <CaretakerStats
            sows={assignedSows.length}
            open={sum.open.length}
            done={sum.done}
            overdue={sum.overdue}
            dueToday={sum.dueToday}
          />
          <p data-testid="team-member-progress" className="mt-2 text-xs text-neutral-500">
            {t('ctTasksDoneOf', { done: sum.done, total: sum.total })}
          </p>
        </div>
      </div>

      {/* Their next task */}
      <div className="pb-3 pl-5 pr-4">
        <p
          data-testid="team-member-next"
          className="flex min-w-0 items-center gap-1.5 rounded-lg bg-neutral-50 px-2.5 py-2 text-xs text-neutral-500"
        >
          <CalendarClock className="size-3.5 flex-shrink-0 text-emerald-600" />
          <span className="flex-shrink-0">{t('ctNextTaskLabel')}:</span>
          {sum.next ? (
            <>
              <span className="min-w-0 truncate font-medium text-neutral-900">{sum.next.title}</span>
              <span
                className={`ml-auto flex-shrink-0 whitespace-nowrap pl-2 ${
                  sum.next.dueDate < today ? 'font-medium text-red-600' : 'text-neutral-500'
                }`}
              >
                {sum.next.dueDate === today ? t('planCheckToday') : formatDate(sum.next.dueDate)}
                {sum.next.dueTime ? `, ${formatTimeString12h(sum.next.dueTime)}` : ''}
              </span>
            </>
          ) : (
            <span>{t('ctNoOpenTasks')}</span>
          )}
        </p>
      </div>

      {/* Actions — New Task first */}
      <div
        className="mt-auto flex flex-wrap items-center gap-1 border-t border-neutral-100 py-2.5 pl-5 pr-3"
        onClick={stop}
      >
        <button
          type="button"
          onClick={onCreateTask}
          disabled={busy}
          className="mr-1 flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Plus className="size-3.5" />
          {t('newTaskButton')}
        </button>
        <button
          type="button"
          onClick={onAssignTask}
          disabled={busy}
          title={t('ctGiveTaskHint', { name: caretaker.name })}
          className={QUIET}
        >
          <ArrowRightLeft className="size-3.5" />
          {t('assignTask')}
        </button>
        <button type="button" data-testid="team-member-assign-sows" onClick={onAssignSows} disabled={busy} className={QUIET}>
          <UserPlus className="size-3.5" />
          {t('assignSowButton')}
        </button>
        <button
          type="button"
          data-testid="team-member-details"
          onClick={onViewDetails}
          className="ml-auto flex h-8 items-center gap-0.5 rounded-lg pl-2.5 pr-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
        >
          {t('ctViewDetails')}
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}
