import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, Circle, Edit, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { taskApi } from '../../lib/api/tasks'
import { sowApi } from '../../lib/api/sows'
import { caretakerApi } from '../../lib/api/caretakers'
import {
  categoryConfig,
  isStillOwnerTask,
  sortByCompletedDesc,
  TASK_CATEGORY_OPTIONS,
  taskStatus,
} from '../../lib/taskCategories'
import { formatDate, formatTimeString12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'

type Filter = 'all' | 'missing' | 'completed'

// Delegates to the shared taskStatus() (lib/taskCategories.ts) — also used
// by the Calendar page's own Status display — so "overdue" is defined once,
// not recalculated separately per page.
function isOverdue(task: Task): boolean {
  return taskStatus(task) === 'overdue'
}

function sortByDeadline(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) =>
    `${a.dueDate}T${a.dueTime || '00:00'}`.localeCompare(`${b.dueDate}T${b.dueTime || '00:00'}`),
  )
}


export function TasksPage() {
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [tasks, setTasks] = useState<Task[]>([])
  const [sows, setSows] = useState<Sow[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [filter, setFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all')
  const [showCreate, setShowCreate] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [taskList, sowList, caretakerList] = await Promise.all([
        taskApi.list(),
        sowApi.list(),
        caretakerApi.list(),
      ])
      setTasks(sortByDeadline(taskList))
      setSows(sowList)
      setCaretakers(caretakerList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadTasks'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks])
  const completedTasks = useMemo(() => sortByCompletedDesc(tasks.filter((t) => t.completed)), [tasks])

  const filteredTasks = useMemo(() => {
    const byStatus =
      filter === 'completed'
        ? completedTasks
        : filter === 'missing'
          ? activeTasks.filter((t) => isOverdue(t))
          : activeTasks
    if (categoryFilter === 'all') return byStatus
    return byStatus.filter((t) => t.category === categoryFilter)
  }, [filter, categoryFilter, activeTasks, completedTasks])

  // Never infers the completer from `assignedTo` — `completedByName`/
  // `completedByRole` are resolved server-side from the task's actual
  // `completedBy` (or `ownerId` when null), which is the caller's own
  // verified uid at the moment they completed it. When a name can't be
  // resolved (e.g. a deleted account), falls back to a truthful generic
  // "Completed by Owner/Caretaker" label rather than guessing a name.
  function completionLine(task: Task): string {
    // A Caretaker-assigned task only ever appears on this page while the
    // OWNER is the one who completed it (see backend isOwnerTask) — call
    // that out explicitly rather than the generic name+date line below.
    if (task.assignedTo && task.completedByRole === 'owner') {
      return t('completedByYouCaretakerTaskLabel')
    }
    if (task.completedByName) {
      return t('completedByNameOnDate', {
        name: task.completedByName,
        date: task.completedAt ? formatDate(task.completedAt) : '',
      })
    }
    if (task.completedByRole === 'owner') return t('completedByOwnerLabel')
    if (task.completedByRole === 'caretaker') return t('completedByCaretakerLabel')
    return ''
  }

  // Opened via a task notification (NotificationBell passes `openTaskId` in
  // navigation state, which is `null` for the two "deleted" types) —
  // resolves the task's CURRENT status from the already-loaded list and
  // selects the matching filter tab, rather than trusting whatever status
  // the notification implied when it was created. Also clears any active
  // category filter so the target can't be hidden by it, then hands off to
  // the effect below to scroll it into view and highlight it. The key is
  // checked with `in` (not just truthiness) so a `null` openTaskId — arrived
  // from a notification whose task no longer exists — is distinguished from
  // navigation state that was never set at all.
  //
  // This page lists only the Owner's own tasks, so a notification about a
  // task assigned to a caretaker (completed/created/reopened by them, or its
  // reminder/overdue alert) is looked up in the existing caretaker-management
  // list and forwarded to that caretaker's detail view on the Caretakers page
  // (the same `?caretakerId=` destination the Dashboard uses), focused on the
  // task. Only a task found in neither list is reported as unavailable.
  useEffect(() => {
    const state = location.state as { openTaskId?: string | null } | null
    if (!state || !('openTaskId' in state) || status !== 'ready') return
    const targetId = state.openTaskId
    // Clear the nav state so this only ever runs once per notification tap.
    navigate(location.pathname, { replace: true, state: null })
    const target = targetId ? tasks.find((t) => t.id === targetId) : undefined
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilter(target.completed ? 'completed' : isOverdue(target) ? 'missing' : 'all')
      setCategoryFilter('all')
      setHighlightedTaskId(target.id)
      return
    }
    if (!targetId) {
      toast.error(t('taskNoLongerAvailable'))
      return
    }
    // Clearing the nav state above re-runs this effect, so the lookup is
    // only abandoned if the page itself goes away (see mountedRef).
    taskApi
      .listCaretakerManagement()
      .then((caretakerTasks) => {
        if (!mountedRef.current) return
        const caretakerTask = caretakerTasks.find((t) => t.id === targetId)
        if (caretakerTask?.assignedTo) {
          const params = new URLSearchParams({
            caretakerId: caretakerTask.assignedTo,
            taskId: caretakerTask.id,
          })
          navigate(`/caretaker?${params.toString()}`, { replace: true })
        } else {
          toast.error(t('taskNoLongerAvailable'))
        }
      })
      .catch(() => {
        if (mountedRef.current) toast.error(t('taskNoLongerAvailable'))
      })
  }, [location, navigate, tasks, status, t])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Scrolls the highlighted task card into view once it's actually rendered
  // (filter/categoryFilter have already been set to guarantee it's in
  // `filteredTasks`), then clears the highlight on its own after a few
  // seconds — a single fade-out, not a repeating flash.
  useEffect(() => {
    if (!highlightedTaskId) return
    const el = document.getElementById(`task-${highlightedTaskId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
    highlightTimeoutRef.current = setTimeout(() => setHighlightedTaskId(null), 2500)
    return () => {
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
    }
  }, [highlightedTaskId, filteredTasks])

  function handleCreated(created: Task[]) {
    setTasks((prev) => sortByDeadline([...prev, ...created]))
    setShowCreate(false)
  }

  function handleUpdated(task: Task) {
    setTasks((prev) =>
      isStillOwnerTask(task)
        ? sortByDeadline(prev.map((t) => (t.id === task.id ? task : t)))
        : prev.filter((t) => t.id !== task.id),
    )
    setEditingTask(null)
  }

  async function toggleCompletion(task: Task) {
    setBusyId(task.id)
    try {
      const updated = task.completed
        ? await taskApi.reopen(task.id)
        : await taskApi.complete(task.id)
      // Undoing an Owner's completion of a Caretaker-assigned task clears
      // completedByRole, so the task is no longer an Owner task (its
      // assignedTo was never touched by complete/reopen — it was always a
      // Caretaker task underneath). It must leave this list, the same way
      // handleUpdated already drops a task whose assignment changed, rather
      // than being patched in place and incorrectly lingering under Owner
      // Active Tasks.
      setTasks((prev) =>
        isStillOwnerTask(updated)
          ? prev.map((t) => (t.id === task.id ? updated : t))
          : prev.filter((t) => t.id !== task.id),
      )
      toast.success(updated.completed ? t('taskCompletedMessage') : t('taskMarkedIncomplete'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete() {
    if (!deletingId) return
    const id = deletingId
    setBusyId(id)
    try {
      await taskApi.remove(id)
      setTasks((prev) => prev.filter((t) => t.id !== id))
      toast.success(t('taskDeletedShort'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteTask'))
    } finally {
      setBusyId(null)
      setDeletingId(null)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="border-b border-neutral-200 bg-white px-6 pb-6 pt-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">{t('navTasks')}</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {t('tasksSubtitle', { active: activeTasks.length, completed: completedTasks.length })}
            </p>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-4" />
            {t('newTask')}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {(
              [
                { value: 'all', labelKey: 'filterAllTasks' },
                { value: 'missing', labelKey: 'filterMissing' },
                { value: 'completed', labelKey: 'filterCompleted' },
              ] as { value: Filter; labelKey: TranslationKey }[]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`flex-shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                  filter === option.value
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {t(option.labelKey)}
              </button>
            ))}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'all')}
            className="cursor-pointer rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm text-neutral-700 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">{t('allCategories')}</option>
            {TASK_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingTasks')}
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              {t('tryAgain')}
            </Button>
          </div>
        )}

        {status === 'ready' &&
          (filteredTasks.length === 0 ? (
            <div className="rounded-2xl bg-white py-12 text-center">
              <CheckCircle2 className="mx-auto mb-4 size-16 text-neutral-300" />
              <p className="mb-2 font-semibold text-neutral-900">
                {filter === 'completed'
                  ? t('noCompletedTasks')
                  : filter === 'missing'
                    ? t('noMissingTasks')
                    : t('noTasksFoundTitle')}
              </p>
              <p className="text-sm text-neutral-500">
                {filter === 'completed'
                  ? t('completedTasksAppearHere')
                  : filter === 'missing'
                    ? t('onTrackMissingTasks')
                    : t('createTaskToStart')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredTasks.map((task) => {
                const overdue = isOverdue(task)
                const cfg = categoryConfig(task.category)
                const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
                const assignee = task.assignedTo
                  ? caretakers.find((c) => c.id === task.assignedTo)
                  : null

                return (
                  <div
                    key={task.id}
                    id={`task-${task.id}`}
                    className={`rounded-2xl border bg-white p-4 shadow-sm transition-all duration-700 ${
                      highlightedTaskId === task.id
                        ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400 ring-offset-2'
                        : task.completed
                          ? 'border-neutral-100 opacity-60'
                          : overdue
                            ? 'border-red-200 bg-red-50/30 hover:shadow-md'
                            : 'border-neutral-100 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCompletion(task)}
                        disabled={busyId === task.id}
                        className="mt-1 flex-shrink-0 disabled:opacity-50"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="size-6 text-emerald-600" />
                        ) : (
                          <Circle className="size-6 text-neutral-300 hover:text-emerald-600" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`font-medium ${
                            task.completed ? 'text-neutral-500 line-through' : 'text-neutral-900'
                          }`}
                        >
                          {task.title}
                        </h3>
                        {task.description && (
                          <p className="mt-1 text-sm text-neutral-600">{task.description}</p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {task.category !== 'general' && (
                            <span
                              className={`rounded-full border px-2 py-1 text-xs capitalize ${cfg.badgeClass}`}
                            >
                              {t(cfg.labelKey)}
                            </span>
                          )}
                          {sow && (
                            <span className="rounded-full border border-pink-200 bg-pink-50 px-2 py-1 text-xs text-pink-600">
                              {sow.tagId}
                            </span>
                          )}
                          {/* "Created by" and "Assigned to" are separate facts:
                              the creator comes from createdByRole/createdByName
                              (resolved server-side from createdBy), never from
                              the assignee — an Owner may reassign a Caretaker's
                              own task. A Caretaker's self-created, still
                              self-assigned task shows only "Created by" (the
                              Owner never assigned it), as before. Legacy tasks
                              with no createdBy were Owner-created. */}
                          {task.createdByRole === 'caretaker' && (
                            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-1 text-xs text-blue-600">
                              {t('createdByBadge', { name: task.createdByName ?? t('caretakerRoleWord') })}
                            </span>
                          )}
                          {assignee &&
                            !(task.createdByRole === 'caretaker' && task.createdByName === assignee.name) && (
                              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-1 text-xs text-blue-600">
                                {t('assignedToBadge', { name: assignee.name })}
                              </span>
                            )}
                          <span
                            className={`text-xs ${overdue ? 'font-medium text-red-600' : 'text-neutral-500'}`}
                          >
                            {overdue ? t('overdueDash') : ''}
                            {formatDate(task.dueDate)}
                            {task.dueTime && t('atTime', { time: formatTimeString12h(task.dueTime) })}
                          </span>
                        </div>

                        {task.completed && (
                          <div className="mt-3 space-y-2">
                            {task.completionNotes && (
                              <div className="rounded-xl bg-neutral-50 p-3">
                                <p className="mb-1 text-xs font-semibold text-neutral-500">
                                  {t('completionNotesLabel')}
                                </p>
                                <p className="text-sm text-neutral-700">{task.completionNotes}</p>
                              </div>
                            )}
                            <p className="text-xs text-neutral-400">{completionLine(task)}</p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-shrink-0 gap-1">
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            title={t('editTaskTitle')}
                            className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
                          >
                            <Edit className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingId(task.id)}
                          title={t('deleteTaskTitle')}
                          className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
      </div>

      {showCreate && (
        <CreateTaskModal
          sows={sows}
          caretakers={caretakers}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          sows={sows}
          caretakers={caretakers}
          onClose={() => setEditingTask(null)}
          onUpdated={handleUpdated}
        />
      )}

      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">{t('deleteThisTaskTitle')}</h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('deleteTaskWarning')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busyId === deletingId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
