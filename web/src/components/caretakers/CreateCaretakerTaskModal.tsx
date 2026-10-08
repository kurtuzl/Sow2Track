import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { TASK_CATEGORY_OPTIONS } from '../../lib/taskCategories'
import { taskApi } from '../../lib/api/tasks'
import { getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { HealthAssessmentTaskToggle } from '../tasks/HealthAssessmentTaskToggle'
import {
  HEALTH_MONITORING_CATEGORY,
  healthAssessmentTaskError,
} from '../../lib/healthAssessmentTasks'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  sows: Sow[]
  onClose: () => void
  onCreated: (task: Task) => void
}

// Owner-side "Create Task" shortcut from a caretaker's card on the
// Caretakers page. Same fields as the Tasks page's own CreateTaskModal, but a
// single Related Sow (not a multi-select, since this always creates exactly
// one task) and `assignedTo` fixed to this caretaker's relationship id.
export function CreateCaretakerTaskModal({ caretaker, sows, onClose, onCreated }: Props) {
  const { t } = useLanguage()
  const activeSows = sows.filter((s) => !s.archived)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<TaskCategory>('general')
  const [sowId, setSowId] = useState('')
  const [dueDate, setDueDate] = useState(getTodayString())
  const [dueTime, setDueTime] = useState('09:00')
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string; sow?: string }>({})
  // Health Assessment task — the caretaker completes it by submitting the
  // sow's Health Risk Assessment (never by ticking it).
  const [isHealthAssessment, setIsHealthAssessment] = useState(false)
  const healthAssessment = isHealthAssessment && category === HEALTH_MONITORING_CATEGORY

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string; sow?: string } = {}
    const sow = activeSows.find((s) => s.id === sowId)
    // A Health Assessment task may leave the title blank — it defaults to
    // "Health Assessment - <sow tag>".
    const finalTitle =
      title.trim() ||
      (healthAssessment && sow ? t('healthAssessmentTaskDefaultTitle', { sow: sow.tagId }) : '')
    if (!finalTitle) nextErrors.title = t('taskTitleRequired')
    if (!dueDate) nextErrors.dueDate = t('dueDateRequired')
    if (healthAssessment) {
      const invalid = healthAssessmentTaskError(activeSows, sowId ? [sowId] : [], caretaker.id)
      if (invalid) nextErrors.sow = t(invalid.key, { sow: invalid.sow ?? '' })
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setErrors({})

    setSubmitting(true)
    try {
      const task = await taskApi.create({
        title: finalTitle,
        description: description.trim(),
        category,
        sowId: sowId || null,
        dueDate,
        dueTime,
        assignedTo: caretaker.id,
        ...(healthAssessment ? { action: 'health_assessment' as const } : {}),
      })
      toast.success(t('taskCreatedSuccess'))
      onCreated(task)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('createTask')} description={caretaker.email}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
        <TextField
          label={
            <>
              {t('taskTitleLabel')} <span className="text-red-500">*</span>
            </>
          }
          required
          error={errors.title}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setErrors((p) => ({ ...p, title: undefined }))
          }}
          placeholder={t('taskTitlePlaceholder')}
        />

        <div>
          <label
            htmlFor="caretaker-task-category"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('categoryLabel')}
          </label>
          <select
            id="caretaker-task-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as TaskCategory)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {TASK_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <HealthAssessmentTaskToggle
          category={category}
          checked={isHealthAssessment}
          onChange={(checked) => {
            setIsHealthAssessment(checked)
            setErrors((p) => ({ ...p, sow: undefined }))
          }}
        />

        <TextArea
          label={t('descriptionOptional')}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('addMoreDetailsPlaceholder')}
        />

        <div className="grid grid-cols-2 gap-4">
          <DateField
            label={t('dueDateStar')}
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
              htmlFor="caretaker-task-due-time"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('timeLabel')}
            </label>
            <input
              id="caretaker-task-due-time"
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
            htmlFor="caretaker-task-sow"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('relatedSowLabel')} <span className="font-normal text-neutral-400">({t('optional')})</span>
          </label>
          <select
            id="caretaker-task-sow"
            value={sowId}
            onChange={(e) => {
              setSowId(e.target.value)
              setErrors((p) => ({ ...p, sow: undefined }))
            }}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">{t('noSpecificSow')}</option>
            {activeSows.map((sow) => (
              <option key={sow.id} value={sow.id}>
                {sow.tagId} — {sow.breed || '—'} ·{' '}
                {t(sow.status === 'In Gestation' ? 'inGestation' : 'openStatus')}
              </option>
            ))}
          </select>
          {errors.sow && <p role="alert" className="mt-1.5 text-xs text-red-600">{errors.sow}</p>}
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('createTask')}
        </Button>
      </form>
    </Modal>
  )
}
