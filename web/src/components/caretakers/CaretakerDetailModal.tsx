import { useState } from 'react'
import { Calendar, CheckCircle2, Circle, ClipboardList, Edit, Plus, RotateCcw, Trash2, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { EditTaskModal } from '../tasks/EditTaskModal'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { categoryConfig } from '../../lib/taskCategories'
import { formatDate, formatTimeString12h, getManilaToday } from '../../lib/dates'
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
}

/** Figma `Caretaker.tsx`'s "Caretaker Details" view — a modal here (Figma
 *  Web itself uses a modal for this, matching this app's existing modal
 *  convention): profile summary, a 3-stat grid, Assigned Sows, Active Tasks
 *  (mark done / edit / delete inline), and Task History. Built entirely from
 *  the `sows`/`tasks` the page already loads — no new data fetch. */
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

  const assignedSows = sows.filter((s) => !s.archived && s.assignedTo === caretaker.id)
  const caretakerTasks = tasks.filter((t2) => t2.assignedTo === caretaker.id)
  const activeTasks = caretakerTasks.filter((t2) => !t2.completed)
  const completedTasks = caretakerTasks
    .filter((t2) => t2.completed)
    .sort((a, b) => (b.completedAt ?? b.dueDate).localeCompare(a.completedAt ?? a.dueDate))

  const today = getManilaToday()

  function isOverdue(dueDate: string): boolean {
    const d = new Date(`${dueDate}T00:00:00`)
    return d < today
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

  return (
    <>
      <Modal open onClose={onClose} title={t('caretakerDetailsTitle')} description={caretaker.name} size="2xl">
        <div className="max-h-[75vh] overflow-y-auto p-6">
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={onRemove}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
            >
              <UserX className="size-4" />
              {t('removeCaretaker')}
            </button>
          </div>

          <div className="mb-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex size-16 flex-shrink-0 items-center justify-center rounded-full border-2 border-emerald-200 bg-emerald-100">
                <span className="text-2xl font-bold text-emerald-700">
                  {caretaker.name.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-xl font-bold text-neutral-900">{caretaker.name}</h3>
                <p className="mt-0.5 text-sm text-neutral-600">{caretaker.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    {t('activeStatusLabel')}
                  </span>
                  {caretaker.joinedAt && (
                    <span className="flex items-center gap-1 text-xs text-neutral-500">
                      <Calendar className="size-3" />
                      {t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-neutral-100 bg-neutral-50 p-4 text-center">
              <div className="text-2xl font-bold text-neutral-900">{assignedSows.length}</div>
              <div className="mt-1 text-xs text-neutral-500">{t('assignedSowsLabel')}</div>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-center">
              <div className="text-2xl font-bold text-amber-700">{activeTasks.length}</div>
              <div className="mt-1 text-xs text-amber-600">{t('activeTasksLabel')}</div>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-center">
              <div className="text-2xl font-bold text-emerald-700">{completedTasks.length}</div>
              <div className="mt-1 text-xs text-emerald-600">{t('completedTasksLabel')}</div>
            </div>
          </div>

          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-neutral-700">{t('assignedSowsLabel')}</h4>
              <button
                type="button"
                onClick={onAssignSows}
                className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                <Edit className="size-3.5" />
                {t('assignSowButton')}
              </button>
            </div>
            {assignedSows.length === 0 ? (
              <div className="rounded-xl border border-neutral-100 bg-neutral-50 p-4 text-center">
                <p className="text-sm text-neutral-400">{t('noSowsAssignedYet')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {assignedSows.map((sow) => (
                  <div
                    key={sow.id}
                    className="rounded-xl border border-neutral-100 bg-white p-3 shadow-sm"
                  >
                    <span
                      className="rounded-full border px-2 py-0.5 text-xs font-bold"
                      style={{ backgroundColor: '#fdf2f8', color: '#EC4899', borderColor: '#f9a8d4' }}
                    >
                      {sow.tagId}
                    </span>
                    <p className="mt-1.5 text-xs text-neutral-500">{sow.breed}</p>
                    <span
                      className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        sow.status === 'In Gestation'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {sow.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Phase 2 — VIEW/ASSIGNED/PERMISSION/MANAGEMENT stay separate
              concepts: sow assignment (above) never implies Farrowing
              permission, and this toggle never assigns/unassigns a sow. */}
          <div className="mb-6">
            <h4 className="mb-3 text-sm font-semibold text-neutral-700">{t('permissionsLabel')}</h4>
            <div className="space-y-3 rounded-xl border border-neutral-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <div className="pr-4">
                  <div className="text-sm font-medium text-neutral-900">
                    {t('healthAssessmentPermissionLabel')}
                  </div>
                </div>
                <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {t('permissionAllowedLabel')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="pr-4">
                  <div className="text-sm font-medium text-neutral-900">
                    {t('farrowingPermissionLabel')}
                  </div>
                  <div className="mt-0.5 text-xs text-neutral-500">{t('farrowingPermissionHelpText')}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={canRecordFarrowing}
                  disabled={permissionSaving}
                  onClick={() => void handleToggleFarrowing()}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                    canRecordFarrowing ? 'bg-emerald-600' : 'bg-neutral-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
                      canRecordFarrowing ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-neutral-700">
                {t('activeTasksCountHeader', { n: activeTasks.length })}
              </h4>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onAssignTask}
                  className="flex items-center gap-1.5 rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                >
                  <ClipboardList className="size-3.5" />
                  {t('assignTask')}
                </button>
                <button
                  type="button"
                  onClick={onCreateTask}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="size-3.5" />
                  {t('newTaskButton')}
                </button>
              </div>
            </div>
            {activeTasks.length === 0 ? (
              <div className="rounded-xl border border-neutral-100 bg-neutral-50 p-4 text-center">
                <p className="text-sm text-neutral-400">{t('noActiveTasks')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {activeTasks.map((task) => {
                  const relatedSow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
                  const overdue = isOverdue(task.dueDate)
                  const cfg = categoryConfig(task.category)
                  return (
                    <div
                      key={task.id}
                      className={`rounded-xl border p-4 shadow-sm ${
                        overdue ? 'border-red-200 bg-red-50/30' : 'border-neutral-100 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Circle className="mt-0.5 size-5 flex-shrink-0 text-neutral-300" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
                          {task.description && (
                            <p className="mt-0.5 text-xs text-neutral-500">{task.description}</p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs capitalize ${cfg.badgeClass}`}
                            >
                              {task.category.replace(/-/g, ' ')}
                            </span>
                            {relatedSow && (
                              <span
                                className="rounded-full border px-2 py-0.5 text-xs"
                                style={{
                                  backgroundColor: '#fdf2f8',
                                  color: '#EC4899',
                                  borderColor: '#f9a8d4',
                                }}
                              >
                                {relatedSow.tagId}
                              </span>
                            )}
                            <span
                              className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'text-neutral-400'}`}
                            >
                              {overdue ? `${t('overdueLabel')} · ` : ''}
                              {formatDate(task.dueDate)}
                              {task.dueTime ? ` ${t('atTimeLabel', { time: formatTimeString12h(task.dueTime) })}` : ''}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-end gap-2 border-t border-neutral-100 pt-3">
                        <button
                          type="button"
                          onClick={() => void handleMarkDone(task.id)}
                          disabled={busyTaskId === task.id}
                          className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <CheckCircle2 className="size-3.5" />
                          {t('markDoneButton')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTask(task)}
                          className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                        >
                          <Edit className="size-3.5" />
                          {t('editButton')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTaskId(task.id)}
                          className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                        >
                          <Trash2 className="size-3.5" />
                          {t('delete')}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2">
              <h4 className="text-sm font-semibold text-neutral-700">
                {t('taskHistoryCountHeader', { n: completedTasks.length })}
              </h4>
            </div>
            {completedTasks.length === 0 ? (
              <div className="rounded-xl border border-neutral-100 bg-neutral-50 p-4 text-center">
                <p className="text-sm text-neutral-400">{t('noCompletedTasks')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {completedTasks.map((task) => {
                  const relatedSow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
                  const byOwner = task.completedByRole === 'owner'
                  const cfg = categoryConfig(task.category)
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-neutral-100 bg-neutral-50/60 p-4 opacity-80 shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 size-5 flex-shrink-0 text-emerald-500" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-neutral-500 line-through">
                            {task.title}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs capitalize ${cfg.badgeClass}`}
                            >
                              {task.category.replace(/-/g, ' ')}
                            </span>
                            {relatedSow && (
                              <span
                                className="rounded-full border px-2 py-0.5 text-xs"
                                style={{
                                  backgroundColor: '#fdf2f8',
                                  color: '#EC4899',
                                  borderColor: '#f9a8d4',
                                }}
                              >
                                {relatedSow.tagId}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                byOwner ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {completedByLabel(task)}
                            </span>
                            {task.completedAt && (
                              <span className="text-xs text-neutral-400">
                                {formatDate(task.completedAt)}
                              </span>
                            )}
                          </div>
                          {task.completionNotes && (
                            <div className="mt-2 rounded-xl bg-white p-3">
                              <p className="mb-1 text-xs font-semibold text-neutral-500">
                                {t('completionNotesLabel')}
                              </p>
                              <p className="text-sm text-neutral-700">{task.completionNotes}</p>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-shrink-0 items-start gap-2">
                          {byOwner && (
                            <button
                              type="button"
                              onClick={() => void handleReopenTask(task.id)}
                              disabled={busyTaskId === task.id}
                              className="flex items-center gap-1.5 self-start rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <RotateCcw className="size-3.5" />
                              {t('reopenTaskButton')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeletingTaskId(task.id)}
                            className="flex items-center gap-1.5 self-start rounded-lg bg-red-50/70 px-2.5 py-1 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
                          >
                            <Trash2 className="size-3.5" />
                            {t('delete')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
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
