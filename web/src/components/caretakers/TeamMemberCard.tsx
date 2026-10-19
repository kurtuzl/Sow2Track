import type { MouseEvent } from 'react'
import { AlertCircle, CalendarClock, ChevronRight, HandHelping, History, Plus } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatDateTime, formatTimeString12h, getTodayString } from '../../lib/dates'
import { summarizeTasks } from '../../lib/caretakerTasks'
import { sortByCompletedDesc } from '../../lib/taskCategories'
import { CaretakerAvatar, CaretakerStripe, CtButton } from './CaretakerSummary'
import { TaskStatTiles, type StatKey } from '../tasks/TaskStatTiles'
import type { PlanWork } from '../../lib/ownerWork'
import type { Breeding, Caretaker, Task } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  /** The farm's breedings — the farrowings you gave them (no sow assignment
   *  any more: caretakers work on the whole farm). */
  breedings?: Breeding[]
  /** Their tasks (open and done). */
  tasks: Task[]
  /** Their pen cleaning / pen move for the sows they farrow — counted with
   *  their tasks, as on their phone. */
  penWork?: PlanWork[]
  busy: boolean
  onAssignTask: () => void
  onCreateTask: () => void
  onReviewLeaveRequest: () => void
  onViewDetails: () => void
  /** Opens the details on their overdue tasks. */
  onViewOverdueTasks?: () => void
  /** A tile: the details, on that list (Due today / Overdue / Upcoming / Completed). */
  onViewTile?: (key: StatKey) => void
}

/**
 * A Team Members card — what the Owner checks at a glance: who and whether
 * they're behind (the pill, and a coloured edge when not on track); three stat cards like the
 * Dashboard's (Assigned Sows, To do, Completed); their next task and the
 * last one they finished; then New Task, Give My Task (hand them one of
 * yours), Assign Sow and View details.
 */
export function TeamMemberCard({
  caretaker,
  tasks,
  penWork = [],
  busy,
  onAssignTask,
  onCreateTask,
  onReviewLeaveRequest,
  onViewDetails,
  onViewTile,
}: Props) {
  const { t } = useLanguage()
  const today = getTodayString()
  const hasPendingLeave = caretaker.leaveRequest?.status === 'pending'
  const sum = summarizeTasks(tasks)
  // Their pen jobs count with their tasks (as on their phone).
  const penOpen = penWork.filter((w) => w.state === 'overdue' || w.state === 'due-today' || w.state === 'upcoming')
  const penDone = penWork.filter((w) => w.state === 'completed').length
  const openCount = sum.open.length + penOpen.length
  const doneCount = sum.done + penDone
  const overdueCount = sum.overdue + penOpen.filter((w) => w.state === 'overdue').length
  const dueTodayCount = sum.dueToday + penOpen.filter((w) => w.state === 'due-today').length
  // Next: the soonest of their open tasks and pen jobs.
  const nextPen = [...penOpen].sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  const next =
    nextPen && (!sum.next || nextPen.date < sum.next.dueDate)
      ? { title: nextPen.record.name, dueDate: nextPen.date, dueTime: '' as string | null }
      : sum.next
  const lastDone = sortByCompletedDesc(tasks.filter((tk) => tk.completed))[0] ?? null
  const stop = (e: MouseEvent) => e.stopPropagation()

  return (
    <div
      data-testid={`team-member-${caretaker.id}`}
      onClick={onViewDetails}
      className={`relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-px hover:shadow-md ${
        hasPendingLeave ? 'border-amber-200' : 'border-neutral-200/70'
      }`}
    >
      <CaretakerStripe overdue={overdueCount} dueToday={dueTodayCount} />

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
      <div className="flex items-center gap-3 border-b border-emerald-100/60 bg-gradient-to-r from-emerald-50/80 via-emerald-50/30 to-white py-3.5 pl-5 pr-4">
        <CaretakerAvatar name={caretaker.name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-neutral-900">{caretaker.name}</h3>
          <p className="truncate text-xs text-neutral-500">
            {caretaker.email}
            {caretaker.joinedAt && ` · ${t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}`}
          </p>
        </div>
      </div>

      {/* Workload — the Tasks page's stat cards, small; each opens its list */}
      <div className="px-4 pb-3 pt-4">
        <TaskStatTiles
          size="sm"
          counts={{
            'due-today': dueTodayCount,
            overdue: overdueCount,
            upcoming: Math.max(0, openCount - overdueCount - dueTodayCount),
            completed: doneCount,
          }}
          onSelect={(key) => (onViewTile ? onViewTile(key) : onViewDetails())}
          testIdOf={(key) => `team-member-stat-${key}`}
        />
      </div>

      {/* Next task · last done */}
      <div className="px-4 pb-4">
        <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-100 bg-neutral-50/70 text-xs">
          <p data-testid="team-member-next" className="flex min-w-0 items-center gap-1.5 px-3 py-2 text-neutral-500">
            <CalendarClock className="size-3.5 flex-shrink-0 text-emerald-600" />
            <span className="w-20 flex-shrink-0">{t('ctNextTaskLabel')}</span>
            {next ? (
              <>
                <span className="min-w-0 truncate font-medium text-neutral-900">{next.title}</span>
                <span
                  className={`ml-auto flex-shrink-0 whitespace-nowrap pl-2 ${
                    next.dueDate < today ? 'font-medium text-red-600' : 'text-neutral-500'
                  }`}
                >
                  {next.dueDate === today ? t('planCheckToday') : formatDate(next.dueDate)}
                  {next.dueTime ? `, ${formatTimeString12h(next.dueTime)}` : ''}
                </span>
              </>
            ) : (
              <span>{t('ctNoOpenTasks')}</span>
            )}
          </p>
          <p data-testid="team-member-last-done" className="flex min-w-0 items-center gap-1.5 px-3 py-2 text-neutral-500">
            <History className="size-3.5 flex-shrink-0 text-neutral-400" />
            <span className="w-20 flex-shrink-0">{t('ctLastDoneLabel')}</span>
            {lastDone ? (
              <>
                <span className="min-w-0 truncate font-medium text-neutral-700">{lastDone.title}</span>
                <span className="ml-auto flex-shrink-0 whitespace-nowrap pl-2">{formatDateTime(lastDone.completedAt)}</span>
              </>
            ) : (
              <span>{t('ctNothingDoneYet')}</span>
            )}
          </p>
        </div>
      </div>

      {/* Actions — New Task first */}
      <div
        className="mt-auto flex flex-wrap items-center gap-2 border-t border-neutral-100 bg-neutral-50/40 px-4 py-3"
        onClick={stop}
      >
        <CtButton variant="primary" onClick={onCreateTask} disabled={busy}>
          <Plus />
          {t('newTaskButton')}
        </CtButton>
        <CtButton onClick={onAssignTask} disabled={busy} title={t('ctGiveTaskHint', { name: caretaker.name })}>
          <HandHelping />
          {t('assignTask')}
        </CtButton>
        <button
          type="button"
          data-testid="team-member-details"
          onClick={onViewDetails}
          className="ml-auto flex items-center gap-0.5 rounded-lg py-1.5 pl-2 pr-1 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800"
        >
          {t('ctViewDetails')}
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}
