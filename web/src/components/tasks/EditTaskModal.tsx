import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { TASK_CATEGORY_OPTIONS } from '../../lib/taskCategories'
import { taskApi } from '../../lib/api/tasks'
import type { Sow, Task, TaskCategory } from '../../lib/types'

interface EditTaskModalProps {
  task: Task
  sows: Sow[]
  onClose: () => void
  onUpdated: (task: Task) => void
}

// Figma Make `EditTaskModal`: same fields as Create, but a single Related Sow
// dropdown instead of a multi-select (editing applies to one task record).
export function EditTaskModal({ task, sows, onClose, onUpdated }: EditTaskModalProps) {
  const activeSows = sows.filter((s) => !s.archived)

  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [dueTime, setDueTime] = useState(task.dueTime || '09:00')
  const [category, setCategory] = useState<TaskCategory>(task.category)
  const [sowId, setSowId] = useState(task.sowId ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string }>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string } = {}
    if (!title.trim()) nextErrors.title = 'Task title is required.'
    if (!dueDate) nextErrors.dueDate = 'Due date is required.'
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setErrors({})

    setSubmitting(true)
    try {
      const updated = await taskApi.update(task.id, {
        title: title.trim(),
        description: description.trim(),
        dueDate,
        dueTime,
        category,
        sowId: sowId || null,
      })
      toast.success('Task updated successfully')
      onUpdated(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the task.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit Task">
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <TextField
          label={
            <>
              Task Title <span className="text-red-500">*</span>
            </>
          }
          required
          error={errors.title}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setErrors((p) => ({ ...p, title: undefined }))
          }}
          placeholder="e.g., Clean farrowing pens"
        />

        <TextArea
          label="Description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Additional details about this task..."
        />

        <div className="grid grid-cols-2 gap-4">
          <DateField
            label="Due Date *"
            required
            error={errors.dueDate}
            value={dueDate}
            onChange={(value) => {
              setDueDate(value)
              setErrors((p) => ({ ...p, dueDate: undefined }))
            }}
          />
          <div>
            <label
              htmlFor="edit-task-due-time"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              Due Time
            </label>
            <input
              id="edit-task-due-time"
              type="time"
              required
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-task-category"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Category
          </label>
          <select
            id="edit-task-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as TaskCategory)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {TASK_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-task-sow"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Related Sow <span className="font-normal text-neutral-400">(Optional)</span>
          </label>
          <select
            id="edit-task-sow"
            value={sowId}
            onChange={(e) => setSowId(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">No specific sow</option>
            {activeSows.map((sow) => (
              <option key={sow.id} value={sow.id}>
                {sow.tagId} — {sow.breed || '—'}
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          Update Task
        </Button>
      </form>
    </Modal>
  )
}
