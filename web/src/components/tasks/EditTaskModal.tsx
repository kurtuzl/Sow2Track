import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { PlanDueDate, VaxPlanTaskChip } from './VaxPlanTaskPicker'
import { isVaccinationRecordTask } from '../../lib/vaccinationRecordTasks'
import { useSowStages } from '../../hooks/useSowStages'
import { sowStageLabelKey } from '../../lib/sowStageLabels'
import { TASK_CATEGORY_OPTIONS } from '../../lib/taskCategories'
import { taskApi } from '../../lib/api/tasks'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'

interface EditTaskModalProps {
  task: Task
  sows: Sow[]
  /** For the "Assign to" dropdown — the Owner's full caretaker list; this
   *  component filters it down to active-only itself (see `assignmentOptions`
   *  below). Issue 11 — only an active caretaker may receive a NEW
   *  assignment; Issue 11F — if this task is already assigned to a caretaker
   *  who has since gone pending/declined, that caretaker is kept as an option
   *  solely so the existing assignment keeps displaying correctly, not so
   *  they can be freshly re-selected. Optional so this modal's other caller
   *  (CalendarPage — out of scope for this phase) keeps compiling unchanged;
   *  it just shows "Unassigned" only. */
  caretakers?: Caretaker[]
  onClose: () => void
  onUpdated: (task: Task) => void
}

// Figma Make `EditTaskModal`: same fields as Create, but a single Related Sow
// dropdown instead of a multi-select (editing applies to one task record).
export function EditTaskModal({
  task,
  sows,
  caretakers = [],
  onClose,
  onUpdated,
}: EditTaskModalProps) {
  const { t } = useLanguage()
  const activeSows = sows.filter((s) => !s.archived)

  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [dueTime, setDueTime] = useState(task.dueTime || '09:00')
  const [category, setCategory] = useState<TaskCategory>(task.category)
  const [sowId, setSowId] = useState(task.sowId ?? '')
  const [assignedTo, setAssignedTo] = useState(task.assignedTo ?? '')

  const active = caretakers.filter((c) => c.status === 'active')
  // The current assignee is kept as an option even when inactive, so the
  // existing assignment keeps displaying correctly — it appears only because
  // it's already selected, and disappears once a different one is chosen.
  const currentInactive = caretakers.find(
    (c) => c.id === assignedTo && c.status !== 'active',
  )
  const assignmentOptions = currentInactive ? [currentInactive, ...active] : active
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string }>({})

  // A task made for a planned vaccine / medicine / practice: its sow,
  // category and due date come from the plan (the server enforces it).
  const forPlan = isVaccinationRecordTask(task)
  const stageOf = useSowStages()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string } = {}
    if (!title.trim()) nextErrors.title = t('taskTitleRequired')
    if (!dueDate) nextErrors.dueDate = t('dueDateRequired')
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
        assignedTo: assignedTo || null,
      })
      toast.success(t('taskUpdatedSuccess'))
      onUpdated(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskGeneric'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editTaskModalTitle')}>
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        {forPlan && task.vaccinationRecord && (
          <div data-testid="vax-plan-task-locked" className="space-y-1">
            <VaxPlanTaskChip plan={task.vaccinationRecord} />
            <p className="text-xs text-neutral-500">{t('vaxTaskEditLocked')}</p>
          </div>
        )}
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
          placeholder={t('taskTitleExamplePlaceholder')}
        />

        <TextArea
          label={t('descriptionLabel')}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('taskDescriptionPlaceholder')}
        />

        <div className="grid grid-cols-2 gap-4">
          {forPlan ? (
            <PlanDueDate date={dueDate} label={t('dueDateStar')} />
          ) : (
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
          )}
          <div>
            <label
              htmlFor="edit-task-due-time"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('dueTimeLabel')}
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
            {t('categoryLabel')}
          </label>
          <select
            id="edit-task-category"
            value={category}
            disabled={forPlan}
            onChange={(e) => setCategory(e.target.value as TaskCategory)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {TASK_CATEGORY_OPTIONS.filter((option) => forPlan || option.value !== 'vaccination').map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-task-sow"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('relatedSowLabel')} <span className="font-normal text-neutral-400">({t('optional')})</span>
          </label>
          <select
            id="edit-task-sow"
            value={sowId}
            disabled={forPlan}
            onChange={(e) => setSowId(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">{t('noSpecificSow')}</option>
            {activeSows.map((sow) => (
              <option key={sow.id} value={sow.id}>
                {sow.tagId} — {sow.breed || '—'}
                {stageOf(sow.id) ? ` · ${t(sowStageLabelKey(stageOf(sow.id)!))}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-task-assigned-to"
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('assignTo')} <span className="font-normal text-neutral-400">({t('optional')})</span>
          </label>
          <select
            id="edit-task-assigned-to"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">{t('unassignedLabel')}</option>
            {assignmentOptions.map((caretaker) => (
              <option key={caretaker.id} value={caretaker.id}>
                {caretaker.name}
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('updateTask')}
        </Button>
      </form>
    </Modal>
  )
}
