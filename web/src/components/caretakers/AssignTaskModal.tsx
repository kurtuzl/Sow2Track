import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { taskApi } from '../../lib/api/tasks'
import { formatDate, formatTimeString12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Task } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  onClose: () => void
  onAssigned: (tasks: Task[]) => void
}

// Owner-side "Assign Task" shortcut from a caretaker's card — lists existing
// unassigned, incomplete tasks and assigns the selected ones to this
// caretaker's relationship id (PATCH /api/tasks/:id per selection).
export function AssignTaskModal({ caretaker, onClose, onAssigned }: Props) {
  const { t } = useLanguage()
  const [tasks, setTasks] = useState<Task[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    taskApi
      .list()
      .then((all) => {
        if (cancelled) return
        setTasks(all.filter((task) => !task.assignedTo && !task.completed))
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  function toggle(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function handleAssign() {
    if (selectedIds.length === 0) return
    setSubmitting(true)
    try {
      const updated = await Promise.all(
        selectedIds.map((id) => taskApi.update(id, { assignedTo: caretaker.id })),
      )
      toast.success(
        updated.length > 1
          ? t('tasksAssignedSuccessCount', { n: updated.length })
          : t('taskAssignedSuccess'),
      )
      onAssigned(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotAssignTask'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('assignTask')} description={caretaker.email}>
      <div className="space-y-4 p-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-8 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingTasks')}
          </div>
        )}

        {status === 'error' && (
          <p className="py-8 text-center text-sm text-neutral-600">{t('couldNotLoadTasks')}</p>
        )}

        {status === 'ready' && (
          <>
            <p className="text-sm text-neutral-500">{t('selectTasksToAssignHint')}</p>

            {tasks.length === 0 ? (
              <p className="rounded-xl bg-neutral-50 py-8 text-center text-sm text-neutral-400">
                {t('unassignedTasksEmpty')}
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {tasks.map((task) => {
                  const selected = selectedIds.includes(task.id)
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => toggle(task.id)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50'
                            : 'border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                            selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="size-2.5 text-white" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-neutral-900">
                            {task.title}
                          </div>
                          <div className="text-xs text-neutral-500">
                            {formatDate(task.dueDate)}
                            {task.dueTime && t('atTime', { time: formatTimeString12h(task.dueTime) })}
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <Button
              type="button"
              fullWidth
              size="lg"
              loading={submitting}
              disabled={selectedIds.length === 0}
              onClick={() => void handleAssign()}
            >
              {t('assignSelectedButton')}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
