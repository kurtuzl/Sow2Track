import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Circle, Edit, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { taskApi } from '../../lib/api/tasks'
import { sowApi } from '../../lib/api/sows'
import { categoryConfig, TASK_CATEGORY_OPTIONS } from '../../lib/taskCategories'
import { formatDate, getManilaToday, parseISODate } from '../../lib/dates'
import type { Sow, Task, TaskCategory } from '../../lib/types'

type Filter = 'all' | 'missing' | 'completed'

function isOverdue(task: Task): boolean {
  if (task.completed) return false
  return parseISODate(task.dueDate).getTime() < getManilaToday().getTime()
}

function sortByDeadline(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) =>
    `${a.dueDate}T${a.dueTime || '00:00'}`.localeCompare(`${b.dueDate}T${b.dueTime || '00:00'}`),
  )
}

export function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [sows, setSows] = useState<Sow[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [filter, setFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all')
  const [showCreate, setShowCreate] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [taskList, sowList] = await Promise.all([taskApi.list(), sowApi.list()])
      setTasks(sortByDeadline(taskList))
      setSows(sowList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load tasks.')
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks])
  const completedTasks = useMemo(() => tasks.filter((t) => t.completed), [tasks])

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

  function handleCreated(created: Task[]) {
    setTasks((prev) => sortByDeadline([...prev, ...created]))
    setShowCreate(false)
  }

  function handleUpdated(task: Task) {
    setTasks((prev) => sortByDeadline(prev.map((t) => (t.id === task.id ? task : t))))
    setEditingTask(null)
  }

  async function toggleCompletion(task: Task) {
    setBusyId(task.id)
    try {
      const updated = task.completed
        ? await taskApi.reopen(task.id)
        : await taskApi.complete(task.id)
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)))
      toast.success(updated.completed ? 'Task completed' : 'Task marked as incomplete')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the task.')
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
      toast.success('Task deleted')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the task.')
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
            <h1 className="text-2xl font-bold text-neutral-900">Tasks</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {activeTasks.length} active, {completedTasks.length} completed
            </p>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-4" />
            New Task
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'missing', label: 'Missing' },
                { value: 'completed', label: 'Completed' },
              ] as { value: Filter; label: string }[]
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
                {option.label}
              </button>
            ))}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'all')}
            className="cursor-pointer rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm text-neutral-700 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Categories</option>
            {TASK_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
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
            Loading tasks…
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' &&
          (filteredTasks.length === 0 ? (
            <div className="rounded-2xl bg-white py-12 text-center">
              <CheckCircle2 className="mx-auto mb-4 size-16 text-neutral-300" />
              <p className="mb-2 font-semibold text-neutral-900">
                {filter === 'completed'
                  ? 'No Completed Tasks'
                  : filter === 'missing'
                    ? 'No Missing Tasks'
                    : 'No Tasks Found'}
              </p>
              <p className="text-sm text-neutral-500">
                {filter === 'completed'
                  ? 'Tasks you complete will appear here.'
                  : filter === 'missing'
                    ? "Great! You're on track with all your tasks."
                    : 'Create a task to get started.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredTasks.map((task) => {
                const overdue = isOverdue(task)
                const cfg = categoryConfig(task.category)
                const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null

                return (
                  <div
                    key={task.id}
                    className={`rounded-2xl border bg-white p-4 shadow-sm transition-all duration-200 ${
                      task.completed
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
                              {cfg.label}
                            </span>
                          )}
                          {sow && (
                            <span className="rounded-full border border-pink-200 bg-pink-50 px-2 py-1 text-xs text-pink-600">
                              {sow.tagId}
                            </span>
                          )}
                          <span
                            className={`text-xs ${overdue ? 'font-medium text-red-600' : 'text-neutral-500'}`}
                          >
                            {overdue ? 'Overdue - ' : ''}
                            {formatDate(task.dueDate)}
                            {task.dueTime && ` at ${task.dueTime}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-shrink-0 gap-1">
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            title="Edit task"
                            className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
                          >
                            <Edit className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingId(task.id)}
                          title="Delete task"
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
        <CreateTaskModal sows={sows} onClose={() => setShowCreate(false)} onCreated={handleCreated} />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          sows={sows}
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
                <h3 className="mb-1 font-semibold text-neutral-900">Delete this task?</h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  This task and its recorded details will be permanently removed.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busyId === deletingId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
