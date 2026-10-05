import { useEffect, useRef, useState } from 'react'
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
  RotateCcw,
  Shield,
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
import { formatDate, formatTimeString12h, getManilaToday, toISODate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow, Task } from '../../lib/types'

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
  /** Phase 2 — fired after a successful Farrowing-permission change, so the
   *  page's own `caretakers` list stays in sync (e.g. for the next time this
   *  modal is reopened). The toggle's own on-screen state is managed locally
   *  below and does not depend on this prop updating `caretaker` itself. */
  onPermissionChanged: (updated: Caretaker) => void
  /** When true, the modal scrolls straight to the Overdue Tasks section on
   *  open — set by the Team Member card's own Overdue Tasks statistic, which
   *  reuses this same scroll behavior rather than adding a second one. */
  initialScrollToOverdue?: boolean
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
 *  Permissions → Overdue Tasks → Active Tasks → Task History — the order an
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
  onPermissionChanged,
  initialScrollToOverdue = false,
}: Props) {
  const { t } = useLanguage()
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)
  // Local, optimistic copy of the Farrowing permission — independent of the
  // `caretaker` prop staying fresh (nothing else in this page re-derives
  // `detailFor` from the `caretakers` list either; see onPermissionChanged's
  // own comment above). Seeded once per distinct caretaker, since this modal
  // is always fully unmounted/remounted between different caretakers (it's
  // conditionally rendered from a single `detailFor` state in the parent).
  const [canRecordFarrowing, setCanRecordFarrowing] = useState(caretaker.canRecordFarrowing)
  const [permissionSaving, setPermissionSaving] = useState(false)
  const overdueSectionRef = useRef<HTMLDivElement>(null)

  const assignedSows = sows.filter((s) => !s.archived && s.assignedTo === caretaker.id)
  const caretakerTasks = tasks.filter((t2) => t2.assignedTo === caretaker.id)
  const activeTasksAll = caretakerTasks.filter((t2) => !t2.completed)
  const completedTasks = caretakerTasks
    .filter((t2) => t2.completed)
    .sort((a, b) => (b.completedAt ?? b.dueDate).localeCompare(a.completedAt ?? a.dueDate))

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

  // Immediate-save (not draft+Save) to match this modal's existing per-click
  // action pattern (handleMarkDone/handleReopenTask/handleDeleteTask above).
  // Optimistic: flips the switch right away, reverts it if the request
  // fails. The `permissionSaving` guard (checked AND reflected via
  // `disabled` on the button) prevents a second click from firing a
  // duplicate request while one is already in flight. Sow assignment is
  // never touched here — this only ever calls the dedicated permission
  // endpoint, never sowApi.update.
  async function handleToggleFarrowing() {
    if (permissionSaving) return
    const next = !canRecordFarrowing
    setCanRecordFarrowing(next)
    setPermissionSaving(true)
    try {
      const updated = await caretakerApi.setFarrowingPermission(caretaker.id, next)
      setCanRecordFarrowing(updated.canRecordFarrowing)
      onPermissionChanged(updated)
      toast.success(
        updated.canRecordFarrowing
          ? t('farrowingPermissionGrantedMessage')
          : t('farrowingPermissionRevokedMessage'),
      )
    } catch (error) {
      setCanRecordFarrowing(!next)
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateFarrowingPermission'))
    } finally {
      setPermissionSaving(false)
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
    return bits.join(' · ')
  }

  /** One Active task row — compact, no per-row card/background. Overdue
   *  tasks never reach this list (they live in the section above). */
  function renderActiveRow(task: Task) {
    const due = dueMeta(task, false)
    return (
      <li key={task.id} className="py-3">
        <div className="flex items-start gap-3">
          <Circle className="mt-0.5 size-4 flex-shrink-0 text-neutral-300" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
            <p className="mt-0.5 truncate text-xs capitalize text-neutral-500">{taskMeta(task)}</p>
            <p className={`mt-0.5 text-xs font-medium ${due.colorClass}`}>{due.text}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => void handleMarkDone(task.id)}
            disabled={busyTaskId === task.id}
            className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="size-3.5" />
            {t('markDoneButton')}
          </button>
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

  /** One Overdue task row — a flagged list row (left accent + icon), not a
   *  filled red card, so urgency reads as a signal rather than decoration. */
  function renderOverdueRow(task: Task) {
    const due = dueMeta(task, true)
    return (
      <li
        key={task.id}
        className="rounded-r-lg border-l-2 border-red-300 bg-red-50/40 py-2.5 pl-3 pr-2 [&:not(:last-child)]:mb-1.5"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 flex-shrink-0 text-red-500" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
            <p className="mt-0.5 truncate text-xs capitalize text-neutral-500">{taskMeta(task)}</p>
            <p className={`mt-0.5 text-xs font-medium ${due.colorClass}`}>{due.text}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => void handleMarkDone(task.id)}
            disabled={busyTaskId === task.id}
            className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="size-3.5" />
            {t('markDoneButton')}
          </button>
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
      <Modal open onClose={onClose} title={t('caretakerDetailsTitle')} description={caretaker.name} size="2xl">
        <div className="px-6 py-5">
          {/* Profile — no colored container; name carries the strongest
              weight, Remove is a quiet secondary action in the corner. */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 text-lg font-bold text-white shadow-sm">
                {caretaker.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-neutral-900">{caretaker.name}</h3>
                <p className="text-sm text-neutral-500">{caretaker.email}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                  <span className="flex items-center gap-1 font-semibold text-emerald-600">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {t('activeStatusLabel')}
                  </span>
                  {caretaker.joinedAt && (
                    <span className="flex items-center gap-1">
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
              className="flex flex-shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-red-500 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <UserX className="size-3.5" />
              {t('removeCaretaker')}
            </button>
          </div>

          {/* Metrics — identical treatment to the Team Member card. */}
          <div className="mt-5">
            <CaretakerMetricsRow
              assignedSows={assignedSows.length}
              activeTasks={activeTasksAll.length}
              overdueTasks={overdueTasks.length}
              completedTasks={completedTasks.length}
              onOverdueClick={scrollToOverdue}
            />
          </div>

          {/* Assigned Sows */}
          <div className="mt-6">
            <SectionHeader
              label={t('assignedSowsLabel')}
              icon={PiggyBank}
              action={
                <button
                  type="button"
                  onClick={onAssignSows}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                >
                  <UserPlus className="size-3.5" />
                  {t('assignSowButton')}
                </button>
              }
            />
            {assignedSows.length === 0 ? (
              <p className="text-sm text-neutral-400">{t('noSowsAssignedYet')}</p>
            ) : (
              <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(150px,200px))]">
                {assignedSows.map((sow) => (
                  <AssignedSowMiniCard key={sow.id} sow={sow} />
                ))}
              </div>
            )}
          </div>

          {/* Permissions — a quiet settings card, deliberately lower-key
              than the Task sections (Phase 2 — VIEW/ASSIGNED/PERMISSION/
              MANAGEMENT stay separate concepts: sow assignment above never
              implies Farrowing permission, and this toggle never
              assigns/unassigns a sow). */}
          <div className="mt-6">
            <SectionHeader label={t('permissionsLabel')} icon={Shield} />
            <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
              <div className="flex items-center justify-between gap-4 p-3.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-neutral-700">
                    {t('healthAssessmentPermissionLabel')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-neutral-400">
                    {t('healthAssessmentPermissionHelpText')}
                  </div>
                </div>
                <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {t('permissionAllowedLabel')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 p-3.5">
                <div className="min-w-0 pr-2">
                  <div className="text-xs font-semibold text-neutral-700">{t('farrowingPermissionLabel')}</div>
                  <div className="mt-0.5 text-[11px] text-neutral-400">{t('farrowingPermissionHelpText')}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={canRecordFarrowing}
                  disabled={permissionSaving}
                  onClick={() => void handleToggleFarrowing()}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                    canRecordFarrowing ? 'bg-emerald-600' : 'bg-neutral-300'
                  }`}
                >
                  <span
                    className={`inline-block size-3.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                      canRecordFarrowing ? 'translate-x-[18px]' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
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
              <ul>{overdueTasks.map(renderOverdueRow)}</ul>
            )}
          </div>

          {/* Active Tasks */}
          <div className="mt-6">
            <SectionHeader
              label={`${t('activeTasksLabel')} (${activeTasks.length})`}
              icon={ClipboardList}
              action={
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onAssignTask}
                    className="text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-700"
                  >
                    {t('assignTask')}
                  </button>
                  <button
                    type="button"
                    onClick={onCreateTask}
                    className="text-xs font-semibold text-emerald-600 transition-colors hover:text-emerald-700"
                  >
                    + {t('newTaskButton')}
                  </button>
                </div>
              }
            />
            {activeTasks.length === 0 ? (
              <p className="text-sm text-neutral-400">{t('noActiveTasks')}</p>
            ) : (
              <ul className="divide-y divide-neutral-50">{activeTasks.map(renderActiveRow)}</ul>
            )}
          </div>

          {/* Task History — a compact activity-style list, kept visually
              subdued so it never reads as more important than the sections
              above. */}
          <div className="mt-6">
            <SectionHeader label={`${t('taskHistoryLabel')} (${completedTasks.length})`} icon={History} />
            {completedTasks.length === 0 ? (
              <p className="text-sm text-neutral-400">{t('noCompletedTasks')}</p>
            ) : (
              <ul className="divide-y divide-neutral-50">
                {completedTasks.map((task) => {
                  const byOwner = task.completedByRole === 'owner'
                  return (
                    <li key={task.id} className="py-2.5">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 size-4 flex-shrink-0 text-emerald-500" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-neutral-500 line-through">
                            {task.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs capitalize text-neutral-400">{taskMeta(task)}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {completedByLabel(task)}
                            {task.completedAt && ` · ${formatDate(task.completedAt)}`}
                          </p>
                          {task.completionNotes && (
                            <div className="mt-1.5 rounded-lg bg-neutral-50 px-2.5 py-2">
                              <p className="text-[11px] font-semibold text-neutral-400">
                                {t('completionNotesLabel')}
                              </p>
                              <p className="text-xs text-neutral-600">{task.completionNotes}</p>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-shrink-0 items-start gap-1.5">
                          {byOwner && (
                            <button
                              type="button"
                              onClick={() => void handleReopenTask(task.id)}
                              disabled={busyTaskId === task.id}
                              className="flex items-center gap-1 self-start rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <RotateCcw className="size-3.5" />
                              {t('reopenTaskButton')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeletingTaskId(task.id)}
                            className="flex items-center gap-1 self-start rounded-lg bg-red-50/70 px-2 py-1 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-100"
                          >
                            <Trash2 className="size-3.5" />
                            {t('delete')}
                          </button>
                        </div>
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
