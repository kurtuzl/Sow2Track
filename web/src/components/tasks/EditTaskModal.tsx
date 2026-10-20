import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { PlanDueDate, VaxPlanTaskChip } from './VaxPlanTaskPicker'
import { isVaccinationRecordTask } from '../../lib/vaccinationRecordTasks'
import { useSowStages } from '../../hooks/useSowStages'
import { sowStageLabelKey } from '../../lib/sowStageLabels'
import { taskApi } from '../../lib/api/tasks'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'
import { SowTaskEditModal } from './SowTaskEditModal'
import { WhoPicker } from './WhoPicker'
import { FieldNote, StillNeeded } from '../ui/FormNotes'
import { goToFirstProblem } from '../../hooks/useFormCheck'
import { getTodayString, isPastTimeToday } from '../../lib/dates'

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

/** A Heat Check / Health Assessment task opens a simple form (who, when, a
 *  note, its name — the sow and kind of task stay); any other task the full
 *  one. */
export function EditTaskModal(props: EditTaskModalProps) {
  const { task } = props
  if ((task.action === 'heat_check' || task.action === 'health_assessment') && task.sowId) {
    return (
      <SowTaskEditModal
        task={task}
        sows={props.sows}
        caretakers={props.caretakers ?? []}
        onClose={props.onClose}
        onUpdated={props.onUpdated}
      />
    )
  }
  return <GeneralEditTaskModal {...props} />
}

// Figma Make `EditTaskModal`: same fields as Create, but a single Related Sow
// dropdown instead of a multi-select (editing applies to one task record).
function GeneralEditTaskModal({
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
  // A task keeps its kind (a farm task stays a Farm Task).
  const category: TaskCategory = task.category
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

  // Early warnings (before Update). A changed date can't be in the past; an
  // overdue task keeps its date when only other fields change.
  const todayStr = getTodayString()
  const pastDue = Boolean(dueDate && dueDate !== task.dueDate && dueDate < todayStr)
  // A changed date / time: not today at a time that has already passed.
  const pastTime =
    !pastDue && (dueDate !== task.dueDate || dueTime !== (task.dueTime || '09:00')) && isPastTimeToday(dueDate, dueTime)
  const stillNeeded = [...(title.trim() ? [] : [t('taskTitleLabel')]), ...(dueDate ? [] : [t('dueDate')])]

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string } = {}
    if (!title.trim()) nextErrors.title = t('taskTitleRequired')
    if (!dueDate) nextErrors.dueDate = t('dueDateRequired')
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      requestAnimationFrame(goToFirstProblem)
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
          placeholder={t('farmTaskTitlePlaceholder')}
        />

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

        <WhoPicker caretakers={assignmentOptions} value={assignedTo} onChange={setAssignedTo} />

        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>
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
        </div>

        <TextArea
          label={t('descriptionOptional')}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('taskDescriptionPlaceholder')}
        />

        {pastDue && (
          <FieldNote tone="error" testId="task-past-due">
            {t('dueDateFromToday')}
          </FieldNote>
        )}
        {pastTime && (
          <FieldNote tone="error" testId="task-past-time">
            {t('pickLaterTime')}
          </FieldNote>
        )}
        <ModalFooter>
          <StillNeeded items={stillNeeded} tried={Object.values(errors).some(Boolean)} />
          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={pastDue || pastTime}>
            {t('updateTask')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
