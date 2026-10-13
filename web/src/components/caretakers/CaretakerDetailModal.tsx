import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardList,
  Edit,
  History,
  PiggyBank,
  Plus,
  RotateCcw,
  Shield,
  Stethoscope,
  Trash2,
  UserPlus,
  UserX,
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { EditTaskModal } from '../tasks/EditTaskModal'
import { CaretakerMetricsRow } from './CaretakerMetricsRow'
import { AssignedSowMiniCard } from './AssignedSowMiniCard'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { formatDate, formatLongDate, formatTime12h, formatTimeString12h, getManilaToday, toISODate } from '../../lib/dates'
import { sortByCompletedDesc } from '../../lib/taskCategories'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow, Task } from '../../lib/types'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { canBeAssessed } from '../../lib/taskSowEligibility'
import { useSowStages } from '../../hooks/useSowStages'
import { VaxPlanTaskChip } from '../tasks/VaxPlanTaskPicker'

interface Props {
  caretaker: Caretaker
  sows: Sow[]
  tasks: Task[]
  onClose: () => void
  onTaskChanged: (task: Task) => void
  onTaskDeleted: (id: string) => void
  onAssignSows: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onRemove: () => void
  /** The caretaker changed here (Care Planning switch). */
  onCaretakerUpdated?: (caretaker: Caretaker) => void
  /** When true, the modal scrolls straight to the Overdue Tasks section on
   *  open — set by the Team Member card's own Overdue Tasks statistic, which
   *  reuses this same scroll behavior rather than adding a second one. */
  initialScrollToOverdue?: boolean
  /** When set (a task notification forwarded from the Tasks page), the modal
   *  scrolls to that task — wherever it is (Overdue, Active or History) —
   *  and briefly highlights it, the same way the Tasks page does. */
  initialFocusTaskId?: string | null
}

/** Small uppercase section label, shared by every section below for a
 *  consistent "one system" look (matches the Dashboard's own subsection
 *  labels, e.g. Caretaker Management's "TEAM MEMBERS"). Sections are
 *  separated by spacing alone (no border dividers) per the redesign brief. */
function SectionHeader({
  label,
  icon: Icon,
  action,
}: {
  label: string
  icon?: LucideIcon
  action?: React.ReactNode
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-400">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </h4>
      {action}
    </div>
  )
}

/** Figma `Caretaker.tsx`'s "Caretaker Details" view — a modal here (Figma
 *  Web itself uses a modal for this, matching this app's existing modal
 *  convention). Section order: Profile → Statistics → Assigned Sows →
 *  Responsibilities → Overdue Tasks → Active Tasks → Task History — the order an
 *  Owner reviewing a caretaker would want. The 4-metric row and Assigned Sow cards
 *  are shared components also used by `TeamMemberCard`, so the two always
 *  look like one system. Built entirely from the `sows`/`tasks` the page
 *  already loads — no new data fetch. The Modal's own panel (see
 *  `../ui/Modal`) is the single scroll container — its header is sticky, so
 *  this component never wraps its body in a second `overflow-y-auto`. */
export function CaretakerDetailModal({
  caretaker,
  sows,
  tasks,
  onClose,
  onTaskChanged,
  onTaskDeleted,
  onAssignSows,
  onAssignTask,
  onCreateTask,
  onRemove,
  onCaretakerUpdated,
  initialScrollToOverdue = false,
  initialFocusTaskId = null,
}: Props) {
  const navigate = useNavigate()
  const stageOf = useSowStages()
  // A Health Assessment task is done by assessing its sow — any active sow,
  // at any stage; once she's archived it can be ticked done.
  const needsAssessment = (task: Task) => {
    if (!isHealthAssessmentTask(task)) return false
    const sow = sows.find((sw) => sw.id === task.sowId)
    return sow ? canBeAssessed(sow, stageOf(sow.id)) : true
  }
  const { t } = useLanguage()
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)
  const overdueSectionRef = useRef<HTMLDivElement>(null)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)

  // Same In Gestation / Open split used by Sow Management → Sows, filtered
  // client-side over this caretaker's own assigned sows (no new data, no
  // backend call).
  const [sowFilter, setSowFilter] = useState<'inGestation' | 'open'>('inGestation')

  const assignedSows = sows.filter((s) => !s.archived && s.assignedTo === caretaker.id)
  const assignedSowsInGestation = assignedSows.filter((sow) => sow.status === 'In Gestation')
  const assignedOpenSows = assignedSows.filter((sow) => sow.status !== 'In Gestation')
  const filteredAssignedSows = sowFilter === 'inGestation' ? assignedSowsInGestation : assignedOpenSows
  const caretakerTasks = tasks.filter((t2) => t2.assignedTo === caretaker.id)
  const activeTasksAll = caretakerTasks.filter((t2) => !t2.completed)
  const completedTasks = sortByCompletedDesc(caretakerTasks.filter((t2) => t2.completed))

  const today = getManilaToday()
  const todayISO = toISODate(today)

  function isOverdue(dueDate: string): boolean {
    const d = new Date(`${dueDate}T00:00:00`)
    return d < today
  }

  // Overdue tasks get their own section above Active Tasks, so a task never
  // shows up in both lists at once.
  const overdueTasks = activeTasksAll.filter((t2) => isOverdue(t2.dueDate))
  const activeTasks = activeTasksAll.filter((t2) => !isOverdue(t2.dueDate))

  function scrollToOverdue() {
    overdueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // This modal is always freshly mounted per caretaker (see the doc comment
  // above), so an empty dependency array is correct here — it runs exactly
  // once, right when the Team Member card's Overdue Tasks stat opened it.
  // requestAnimationFrame waits for layout so scrollIntoView has real
  // dimensions to work with.
  useEffect(() => {
    if (!initialScrollToOverdue) return
    const frame = requestAnimationFrame(scrollToOverdue)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Runs once on open, like the overdue scroll above. A task that isn't
  // (or is no longer) this caretaker's — e.g. deleted since the notification
  // was sent — gets the same message the Tasks page shows.
  useEffect(() => {
    if (!initialFocusTaskId) return
    if (!caretakerTasks.some((t2) => t2.id === initialFocusTaskId)) {
      toast.error(t('taskNoLongerAvailable'))
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHighlightedTaskId(initialFocusTaskId)
    const frame = requestAnimationFrame(() => {
      document
        .getElementById(`caretaker-task-${initialFocusTaskId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    const timeout = setTimeout(() => setHighlightedTaskId(null), 2500)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function highlightClass(taskId: string): string {
    return highlightedTaskId === taskId ? 'ring-2 ring-emerald-400 ring-offset-2 bg-emerald-50/60' : ''
  }

  // "Do Assessment": that sow's Health Risk Assessment, carrying the task.
  function openAssessment(task: Task) {
    navigate('/sow-condition', { state: { sowId: task.sowId, assessTaskId: task.id } })
  }

  async function handleMarkDone(taskId: string) {
    setBusyTaskId(taskId)
    try {
      const updated = await taskApi.complete(taskId)
      onTaskChanged(updated)
      toast.success(t('taskMarkedDoneMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTask'))
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleReopenTask(taskId: string) {
    setBusyTaskId(taskId)
    try {
      const updated = await taskApi.reopen(taskId)
      onTaskChanged(updated)
      toast.success(t('taskMarkedIncomplete'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTask'))
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleDeleteTask() {
    if (!deletingTaskId) return
    const id = deletingTaskId
    setBusyTaskId(id)
    try {
      await taskApi.remove(id)
      onTaskDeleted(id)
      toast.success(t('taskDeletedMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteTask'))
    } finally {
      setBusyTaskId(null)
      setDeletingTaskId(null)
    }
  }

  // Never infers the completer from ownerUid/assignedTo — completedByRole/
  // completedByName are resolved server-side from the task's actual
  // completedBy (or ownerId when null). Every task in this modal is, by
  // definition, assigned to `caretaker` (see caretakerTasks above), so
  // completedByRole === 'owner' here always means the Owner completed a task
  // that belongs to this Caretaker — worth calling out explicitly rather than
  // the generic "Completed by Owner" wording used elsewhere.
  function completedByLabel(task: Task): string {
    if (task.completedByRole === 'owner') return t('completedByYouCaretakerTaskLabel')
    if (task.completedByName) return t('completedByNameLabel', { name: task.completedByName })
    return t('completedByCaretakerLabel')
  }

  // completedAt is a full ISO timestamp — shown with the time of day so
  // same-day completions stay distinguishable, not just the date.
  function completedAtDisplay(task: Task): string | null {
    if (!task.completedAt) return null
    const d = new Date(task.completedAt)
    if (Number.isNaN(d.getTime())) return null
    return `${formatLongDate(d)}, ${formatTime12h(d)}`
  }

  function dueMeta(task: Task, overdue: boolean): { text: string; colorClass: string } {
    const timeStr = task.dueTime ? ` ${t('atTimeLabel', { time: formatTimeString12h(task.dueTime) })}` : ''
    if (overdue) {
      return { text: `${t('overdueLabel')} · ${formatDate(task.dueDate)}${timeStr}`, colorClass: 'text-red-600' }
    }
    return {
      text: `${formatDate(task.dueDate)}${timeStr}`,
      colorClass: task.dueDate === todayISO ? 'text-amber-600' : 'text-neutral-400',
    }
  }

  function taskMeta(task: Task) {
    const relatedSow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
    const bits = [task.category.replace(/-/g, ' ')]
    if (relatedSow) bits.push(relatedSow.tagId)
    // Every task here is assigned to this caretaker; one they created
    // themselves (createdByRole, from createdBy — never from assignedTo)
    // says so, so it isn't mistaken for an Owner-assigned task.
    if (task.createdByRole === 'caretaker') {
      bits.push(t('createdByBadge', { name: task.createdByName ?? t('caretakerRoleWord') }))
    }
    return bits.join(' · ')
  }

  /** One Active task row — a bordered card (matches the Figma prototype's
   *  per-task card treatment), so each task reads as a distinct, scannable
   *  unit without needing a filled background. Overdue tasks never reach
   *  this list (they live in the section above). */
  function renderActiveRow(task: Task) {
    const due = dueMeta(task, false)
    return (
      <li
        key={task.id}
        id={`caretaker-task-${task.id}`}
        className={`rounded-xl border border-neutral-100 bg-white p-3.5 transition-all duration-700 ${highlightClass(task.id)}`}
      >
        <div className="flex items-start gap-3">
          <Circle className="mt-0.5 size-4 flex-shrink-0 text-neutral-300" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
            {task.vaccinationRecord && (
              <div className="mt-1">
                <VaxPlanTaskChip plan={task.vaccinationRecord} />
              </div>
            )}
            <p className="mt-0.5 truncate text-xs capitalize text-neutral-500">{taskMeta(task)}</p>
            <p className={`mt-0.5 text-xs font-medium ${due.colorClass}`}>{due.text}</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-end gap-1.5">
          {needsAssessment(task) ? (
            // Completed only by doing the sow's assessment — never a tick.
            <button
              type="button"
              data-testid={`do-assessment-${task.id}`}
              onClick={() => openAssessment(task)}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Stethoscope className="size-3.5" />
              {t('doAssessmentButton')}
            </button>
          ) : (
          <button
            type="button"
            onClick={() => void handleMarkDone(task.id)}
            disabled={busyTaskId === task.id}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="size-3.5" />
            {t('markDoneButton')}
          </button>
          )}
          <button
            type="button"
            onClick={() => setEditingTask(task)}
            className="flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:bg-neutral-200"
          >
            <Edit className="size-3.5" />
            {t('editButton')}
          </button>
          <button
            type="button"
            onClick={() => setDeletingTaskId(task.id)}
            className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            <Trash2 className="size-3.5" />
            {t('delete')}
          </button>
        </div>
      </li>
    )
  }

  /** One Overdue task row — a flagged card (left accent + icon), not a
   *  heavily filled red block, so urgency reads as a signal rather than
   *  decoration. */
  function renderOverdueRow(task: Task) {
    const due = dueMeta(task, true)
    return (
      <li
        key={task.id}
        id={`caretaker-task-${task.id}`}
        className={`rounded-xl border border-neutral-100 border-l-2 border-l-red-400 bg-white p-3.5 transition-all duration-700 ${highlightClass(task.id)}`}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 flex-shrink-0 text-red-500" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
            {task.vaccinationRecord && (
              <div className="mt-1">
                <VaxPlanTaskChip plan={task.vaccinationRecord} />
              </div>
            )}
            <p className="mt-0.5 truncate text-xs capitalize text-neutral-500">{taskMeta(task)}</p>
            <p className={`mt-0.5 text-xs font-medium ${due.colorClass}`}>{due.text}</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-end gap-1.5">
          {needsAssessment(task) ? (
            // Completed only by doing the sow's assessment — never a tick.
            <button
              type="button"
              data-testid={`do-assessment-${task.id}`}
              onClick={() => openAssessment(task)}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Stethoscope className="size-3.5" />
              {t('doAssessmentButton')}
            </button>
          ) : (
          <button
            type="button"
            onClick={() => void handleMarkDone(task.id)}
            disabled={busyTaskId === task.id}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="size-3.5" />
            {t('markDoneButton')}
          </button>
          )}
          <button
            type="button"
            onClick={() => setEditingTask(task)}
            className="flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:bg-neutral-200"
          >
            <Edit className="size-3.5" />
            {t('editButton')}
          </button>
          <button
            type="button"
            onClick={() => setDeletingTaskId(task.id)}
            className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            <Trash2 className="size-3.5" />
            {t('delete')}
          </button>
        </div>
      </li>
    )
  }

  return (
    <>
      <Modal open onClose={onClose} title={t('caretakerDetailsTitle')} description={caretaker.name} size="3xl">
        <div className="px-6 py-5">
          {/* Profile hero — identity first, kept subtle: a faint tint (not a
              strong gradient) so it reads as a gentle backdrop rather than
              the dominant visual, with exactly one status pill and a plain
              joined-date line (not a second competing badge). Remove stays a
              quiet secondary action in the corner. */}
          <div className="rounded-2xl border border-neutral-100 bg-emerald-50/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex size-14 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 text-xl font-bold text-white shadow-sm">
                  {caretaker.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold leading-tight text-neutral-900">{caretaker.name}</h3>
                  <p className="text-sm text-neutral-500">{caretaker.email}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="flex items-center gap-1 font-semibold text-emerald-600">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      {t('activeStatusLabel')}
                    </span>
                    {caretaker.joinedAt && (
                      <span className="flex items-center gap-1 text-neutral-400">
                        <Calendar className="size-3" />
                        {t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRemove}
                className="flex flex-shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-red-500 transition-colors hover:bg-white hover:text-red-600"
              >
                <UserX className="size-3.5" />
                {t('removeCaretaker')}
              </button>
            </div>

            {/* Statistics — the current workload, right below identity. */}
            <div className="mt-4">
              <CaretakerMetricsRow
                assignedSows={assignedSows.length}
                activeTasks={activeTasksAll.length}
                overdueTasks={overdueTasks.length}
                completedTasks={completedTasks.length}
                onOverdueClick={scrollToOverdue}
              />
            </div>
          </div>

          {/* Assigned Sows + Permissions — side by side, each its own soft
              panel, so the two related "what are they responsible for /
              trusted with" facts read as a pair without stacking more
              nested cards than necessary. */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
              <SectionHeader
                label={t('assignedSowsLabel')}
                icon={PiggyBank}
                action={
                  <button
                    type="button"
                    onClick={onAssignSows}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <UserPlus className="size-3.5" />
                    {t('assignSowButton')}
                  </button>
                }
              />
              {assignedSows.length === 0 ? (
                <p className="py-2 text-center text-xs text-neutral-400">{t('noSowsAssignedYet')}</p>
              ) : (
                <>
                  {/* In Gestation / Open — same pill-switch visual language
                      as Sow Management → Sows, scaled down to fit this
                      panel. */}
                  <div className="mb-2 inline-flex gap-0 rounded-lg bg-neutral-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setSowFilter('inGestation')}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        sowFilter === 'inGestation'
                          ? 'bg-white text-neutral-900 shadow-sm'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      <span className="size-1.5 rounded-full bg-emerald-600" />
                      {t('inGestation')} ({assignedSowsInGestation.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSowFilter('open')}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        sowFilter === 'open'
                          ? 'bg-white text-neutral-900 shadow-sm'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      <span className="size-1.5 rounded-full bg-blue-600" />
                      {t('openStatus')} ({assignedOpenSows.length})
                    </button>
                  </div>

                  {/* Fixed height, not a cap — this panel stays the same
                      size whether the active filter matches 1 sow or 20, so
                      switching between In Gestation / Open never reflows
                      Permissions beside it. */}
                  <div
                    className="h-[220px] overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent"
                    style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
                  >
                    {filteredAssignedSows.length === 0 ? (
                      <div className="flex h-full items-center justify-center">
                        <p className="text-center text-xs text-neutral-400">
                          {sowFilter === 'inGestation' ? t('noAssignedSowsInGestation') : t('noAssignedSowsOpen')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredAssignedSows.map((sow) => (
                          <AssignedSowMiniCard key={sow.id} sow={sow} />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Responsibilities — read-only. Sow Assignment is the single
                rule: assigning a sow makes this caretaker responsible for its
                gestation monitoring and farrowing (there is no separate
                Farrowing Permission toggle anymore). Tasks are independent. */}
            <div className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
              <SectionHeader label={t('responsibilitiesLabel')} icon={Shield} />
              <p className="text-[11px] text-neutral-500">{t('responsibilitiesIntro')}</p>
              <div className="divide-y divide-neutral-200/70">
                {(
                  [
                    ['gestationResponsibilityLabel', 'gestationResponsibilityHelpText'],
                    ['farrowingResponsibilityLabel', 'farrowingResponsibilityHelpText'],
                  ] as const
                ).map(([label, help]) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-neutral-700">{t(label)}</div>
                      <div className="mt-0.5 text-[11px] text-neutral-400">{t(help)}</div>
                    </div>
                    <span className="flex-shrink-0 text-[11px] font-semibold text-emerald-600">
                      {t('assignedSowsScopeLabel')}
                    </span>
                  </div>
                ))}
              </div>
              {/* Care Planning — the one Owner switch: lets this caretaker
                  also plan, change and remove care for their sows (e.g.
                  while the Owner is away). */}
              <CarePlanningSwitch caretaker={caretaker} onUpdated={onCaretakerUpdated} />
              <DecidePregnancySwitch caretaker={caretaker} onUpdated={onCaretakerUpdated} />
              <p className="border-t border-neutral-200/70 pt-3 text-[11px] text-neutral-400">
                {t('tasksIndependentNote')}
              </p>
            </div>
          </div>

          {/* Overdue Tasks — always rendered (so the metrics-row stat has
              somewhere to scroll to), with a compact calm state at zero. */}
          <div className="mt-6" ref={overdueSectionRef}>
            <SectionHeader label={`${t('overdueTasksLabel')} (${overdueTasks.length})`} icon={AlertTriangle} />
            {overdueTasks.length === 0 ? (
              <p className="flex items-center gap-1.5 text-sm text-neutral-400">
                <CheckCircle2 className="size-4 text-emerald-500" />
                {t('noOverdueTasksLabel')}
              </p>
            ) : (
              <ul className="space-y-2">{overdueTasks.map(renderOverdueRow)}</ul>
            )}
          </div>

          {/* Active Tasks */}
          <div className="mt-6">
            <SectionHeader
              label={`${t('activeTasksLabel')} (${activeTasks.length})`}
              icon={ClipboardList}
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onAssignTask}
                    className="flex items-center gap-1 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-200"
                  >
                    <ClipboardList className="size-3.5" />
                    {t('assignTask')}
                  </button>
                  <button
                    type="button"
                    onClick={onCreateTask}
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <Plus className="size-3.5" />
                    {t('newTaskButton')}
                  </button>
                </div>
              }
            />
            {activeTasks.length === 0 ? (
              <p className="text-sm text-neutral-400">{t('noActiveTasks')}</p>
            ) : (
              <ul className="space-y-2">{activeTasks.map(renderActiveRow)}</ul>
            )}
          </div>

          {/* Task History — a compact activity-style list, kept visually
              subdued so it never reads as more important than the sections
              above, but still readable at a glance even with many rows. */}
          <div className="mt-6">
            <SectionHeader label={`${t('taskHistoryLabel')} (${completedTasks.length})`} icon={History} />
            {completedTasks.length === 0 ? (
              <p className="text-sm text-neutral-400">{t('noCompletedTasks')}</p>
            ) : (
              <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
                {completedTasks.map((task) => {
                  const byOwner = task.completedByRole === 'owner'
                  const completedAt = completedAtDisplay(task)
                  return (
                    <li
                      key={task.id}
                      id={`caretaker-task-${task.id}`}
                      className={`flex items-start gap-2.5 px-3.5 py-3 transition-all duration-700 hover:bg-neutral-50/70 ${highlightClass(task.id)}`}
                    >
                      <CheckCircle2 className="mt-0.5 size-4 flex-shrink-0 text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        {/* Primary: the task itself. */}
                        <p className="truncate text-sm font-medium text-neutral-500 line-through">
                          {task.title}
                        </p>
                        {/* Secondary: what it was, then who/when it was done — a
                            quiet tinted pill for "completed by" (readable at a
                            glance without competing with the task name above),
                            plain text for the date. */}
                        <p className="mt-0.5 truncate text-xs capitalize text-neutral-400">{taskMeta(task)}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              byOwner ? 'bg-neutral-100 text-neutral-600' : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {completedByLabel(task)}
                          </span>
                          {completedAt && <span className="text-[11px] text-neutral-400">{completedAt}</span>}
                        </div>
                        {task.completionNotes && (
                          <div className="mt-1.5 rounded-lg bg-neutral-50 px-2.5 py-2">
                            <p className="text-[11px] font-semibold text-neutral-400">
                              {t('completionNotesLabel')}
                            </p>
                            <p className="text-xs text-neutral-600">{task.completionNotes}</p>
                          </div>
                        )}
                      </div>
                      {/* Actions — compact labeled buttons, kept quiet (soft
                          tints, not the loudest thing in the row) but
                          clearly readable as actions, not bare icons. */}
                      <div className="flex flex-shrink-0 items-center gap-1.5">
                        {byOwner && (
                          <button
                            type="button"
                            onClick={() => void handleReopenTask(task.id)}
                            disabled={busyTaskId === task.id}
                            className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <RotateCcw className="size-3.5" />
                            {t('reopenTaskButton')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingTaskId(task.id)}
                          className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100"
                        >
                          <Trash2 className="size-3.5" />
                          {t('delete')}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          sows={sows}
          onClose={() => setEditingTask(null)}
          onUpdated={(updated) => {
            onTaskChanged(updated)
            setEditingTask(null)
          }}
        />
      )}

      {deletingTaskId && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">{t('deleteThisTaskTitle')}</h3>
                <p className="text-sm leading-relaxed text-neutral-500">{t('deleteTaskWarning')}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingTaskId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTask()}
                disabled={busyTaskId === deletingTaskId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Responsibilities → Care Planning: Owner switch for this caretaker. */
function CarePlanningSwitch({
  caretaker,
  onUpdated,
}: {
  caretaker: Caretaker
  onUpdated?: (caretaker: Caretaker) => void
}) {
  const { t } = useLanguage()
  // Shown flipped while saving; otherwise the caretaker's saved value.
  const [pending, setPending] = useState<boolean | null>(null)
  const on = pending ?? Boolean(caretaker.canManageCare)
  const saving = pending !== null
  const active = caretaker.status === 'active'

  async function toggle() {
    const next = !on
    setPending(next)
    try {
      const updated = await caretakerApi.setCarePermission(caretaker.id, next)
      onUpdated?.(updated)
      toast.success(t(next ? 'carePlanningOnToast' : 'carePlanningOffToast', { name: caretaker.name }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('carePlanningSaveError'))
    } finally {
      setPending(null)
    }
  }

  return (
    <div data-testid="care-planning-row" className="flex items-center justify-between gap-4 border-t border-neutral-200/70 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-neutral-700">{t('carePlanningLabel')}</div>
        <div className="mt-0.5 text-[11px] text-neutral-400">{t(on ? 'carePlanningOnHelp' : 'carePlanningOffHelp')}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('carePlanningLabel')}
        data-testid="care-planning-switch"
        disabled={saving || !active}
        onClick={toggle}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
          on ? 'bg-emerald-600' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
            on ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}

/** Responsibilities → Decide Pregnancy: Confirm Pregnant / Unsuccessful on
 *  their own sows (off by default). */
function DecidePregnancySwitch({
  caretaker,
  onUpdated,
}: {
  caretaker: Caretaker
  onUpdated?: (caretaker: Caretaker) => void
}) {
  const { t } = useLanguage()
  // Shown flipped while saving; otherwise the caretaker's saved value.
  const [pending, setPending] = useState<boolean | null>(null)
  const on = pending ?? Boolean(caretaker.canDecidePregnancy)
  const saving = pending !== null
  const active = caretaker.status === 'active'

  async function toggle() {
    const next = !on
    setPending(next)
    try {
      const updated = await caretakerApi.setPregnancyPermission(caretaker.id, next)
      onUpdated?.(updated)
      toast.success(t(next ? 'decidePregnancyOnToast' : 'decidePregnancyOffToast', { name: caretaker.name }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('decidePregnancySaveError'))
    } finally {
      setPending(null)
    }
  }

  return (
    <div data-testid="decide-pregnancy-row" className="flex items-center justify-between gap-4 border-t border-neutral-200/70 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-neutral-700">{t('decidePregnancyLabel')}</div>
        <div className="mt-0.5 text-[11px] text-neutral-400">{t(on ? 'decidePregnancyOnHelp' : 'decidePregnancyOffHelp')}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('decidePregnancyLabel')}
        data-testid="decide-pregnancy-switch"
        disabled={saving || !active}
        onClick={toggle}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
          on ? 'bg-emerald-600' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
            on ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}
