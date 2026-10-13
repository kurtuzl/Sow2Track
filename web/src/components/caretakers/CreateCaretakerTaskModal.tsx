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
import { useSowStages } from '../../hooks/useSowStages'
import { sowStageLabelKey } from '../../lib/sowStageLabels'
import { HealthAssessmentTaskToggle } from '../tasks/HealthAssessmentTaskToggle'
import { useSowStageDetails } from '../../hooks/useSowStageDetails'
import { taskSowIneligibility } from '../../lib/taskSowEligibility'
import { PlanDueDate, VaxPlanTaskFields } from '../tasks/VaxPlanTaskPicker'
import {
  VACCINATION_CATEGORY,
  VACCINATION_RECORD_ACTION,
  vaxTaskTitleParams,
} from '../../lib/vaccinationRecordTasks'
import {
  HEALTH_MONITORING_CATEGORY,
  healthAssessmentTaskError,
} from '../../lib/healthAssessmentTasks'
import type { Caretaker, Sow, Task, TaskCategory, VaccinationRecord } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  sows: Sow[]
  onClose: () => void
  onCreated: (task: Task) => void
  /** Opened from a plan's "Assign to caretaker" (Health page): a
   *  Vaccination, Medication & Practice task for that plan — sow and plan
   *  fixed. */
  preset?: { plan: VaccinationRecord }
}

// Owner-side "Create Task" shortcut from a caretaker's card on the
// Caretakers page. Same fields as the Tasks page's own CreateTaskModal, but a
// single Related Sow (not a multi-select, since this always creates exactly
// one task) and `assignedTo` fixed to this caretaker's relationship id.
export function CreateCaretakerTaskModal({ caretaker, sows, onClose, onCreated, preset }: Props) {
  const { t } = useLanguage()
  const activeSows = sows.filter((s) => !s.archived)
  const stageOf = useSowStages()
  const presetTitle = preset
    ? t('vaxTaskDefaultTitle', vaxTaskTitleParams(preset.plan, activeSows.find((s) => s.id === preset.plan.sowId)))
    : ''

  const [title, setTitle] = useState(presetTitle)
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<TaskCategory>(preset ? VACCINATION_CATEGORY : 'general')
  const [sowId, setSowId] = useState('')
  const [dueDate, setDueDate] = useState(getTodayString())
  const [dueTime, setDueTime] = useState('09:00')
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string; sow?: string }>({})
  // Health Assessment task — the caretaker completes it by submitting the
  // sow's Health Risk Assessment (never by ticking it).
  // On by default: a Health Monitoring task for a caretaker is usually "check
  // this sow" — turn it off for a plain health task.
  const [isHealthAssessment, setIsHealthAssessment] = useState(true)
  const stageDetails = useSowStageDetails()
  const healthAssessment = isHealthAssessment && category === HEALTH_MONITORING_CATEGORY
  // Vaccination, Medication & Practice: one of this caretaker's sows with
  // planned care, one of her plans; due on the plan's date.
  const isVaccination = category === VACCINATION_CATEGORY
  const [vaxSowId, setVaxSowId] = useState(preset?.plan.sowId ?? '')
  // One task per ticked plan.
  const [plans, setPlans] = useState<VaccinationRecord[]>(preset ? [preset.plan] : [])
  const [autoTitle, setAutoTitle] = useState(presetTitle)
  const plan = plans.length === 1 ? plans[0] : null
  // Several plans: each task is named after its own plan.
  const manyPlans = isVaccination && plans.length > 1
  const planTitle = (p: VaccinationRecord) =>
    t('vaxTaskDefaultTitle', vaxTaskTitleParams(p, activeSows.find((s) => s.id === p.sowId)))

  /** Ticking one plan names the task after it (unless the Owner typed one). */
  function choosePlans(next: VaccinationRecord[]) {
    setPlans(next)
    setErrors((p) => ({ ...p, sow: undefined, title: undefined }))
    const wasAuto = !title.trim() || title === autoTitle
    if (!wasAuto) return
    const nextTitle = next.length === 1 ? planTitle(next[0]) : ''
    setTitle(nextTitle)
    setAutoTitle(nextTitle)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string; sow?: string } = {}
    const sow = activeSows.find((s) => s.id === sowId)
    // A Health Assessment task may leave the title blank — it defaults to
    // "Health Assessment - <sow tag>".
    const finalTitle =
      title.trim() ||
      (healthAssessment && sow ? t('healthAssessmentTaskDefaultTitle', { sow: sow.tagId }) : '')
    if (!finalTitle && !manyPlans) nextErrors.title = t('taskTitleRequired')
    if (!dueDate) nextErrors.dueDate = t('dueDateRequired')
    if (healthAssessment) {
      const invalid = healthAssessmentTaskError(activeSows, sowId ? [sowId] : [], caretaker.id)
      if (invalid) nextErrors.sow = t(invalid.key, { sow: invalid.sow ?? '' })
    }
    // A plan is required; its sow must be this caretaker's.
    const planSow = activeSows.find((s) => s.id === vaxSowId)
    if (isVaccination && (plans.length === 0 || !planSow || planSow.assignedTo !== caretaker.id)) {
      nextErrors.sow = t('vaxTaskChoosePlan')
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setErrors({})

    setSubmitting(true)
    if (isVaccination && plans.length > 1) {
      // One task per plan, each named after it and due on its date; keep
      // whichever succeed (like "Apply all").
      const results = await Promise.allSettled(
        plans.map((p) =>
          taskApi.create({
            title: planTitle(p),
            description: description.trim(),
            category,
            sowId: vaxSowId,
            dueDate: p.scheduledDate ?? dueDate,
            dueTime,
            assignedTo: caretaker.id,
            action: VACCINATION_RECORD_ACTION,
            vaccinationRecordId: p.id,
          }),
        ),
      )
      const created = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      const failed = results.length - created.length
      created.forEach((task) => onCreated(task))
      setSubmitting(false)
      if (failed === 0) {
        toast.success(t('vaxTasksCreated', { n: created.length }))
        onClose()
      } else if (created.length > 0) {
        toast.warning(t('vaxTasksPartlyCreated', { created: created.length, failed }))
        onClose()
      } else {
        const first = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined
        toast.error(first?.reason instanceof Error ? first.reason.message : t('couldNotCreateTask'))
      }
      return
    }
    try {
      const task = await taskApi.create({
        title: finalTitle,
        description: description.trim(),
        category,
        sowId: (isVaccination ? vaxSowId : sowId) || null,
        dueDate,
        dueTime,
        assignedTo: caretaker.id,
        ...(healthAssessment ? { action: 'health_assessment' as const } : {}),
        // A plan's task: due on the plan's date (the server sets it too).
        ...(isVaccination && plan
          ? {
              action: VACCINATION_RECORD_ACTION,
              vaccinationRecordId: plan.id,
              dueDate: plan.scheduledDate ?? dueDate,
            }
          : {}),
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
    <Modal open onClose={onClose} title={t('createTaskForCaretakerTitle', { name: caretaker.name })}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
        {manyPlans ? (
          <div data-testid="vax-many-titles">
            <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('taskTitleLabel')}</span>
            <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
              {t('vaxTaskTitlesFollowPlans', { n: plans.length })}
            </p>
          </div>
        ) : (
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
        )}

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
            onChange={(e) => {
              const next = e.target.value as TaskCategory
              setCategory(next)
              // Leaving / entering Vaccination, Medication & Practice starts
              // its sow and plan over.
              if (!preset && (next === VACCINATION_CATEGORY) !== isVaccination) {
                setVaxSowId('')
                choosePlans([])
              }
            }}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {TASK_CATEGORY_OPTIONS.filter((option) => !preset || option.value === VACCINATION_CATEGORY).map((option) => (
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

        {category === 'farrowing' && (
          <p data-testid="farrowing-task-help" className="-mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-800">
            {t('farrowingTaskHelp')}
          </p>
        )}

        {isVaccination && (
          <VaxPlanTaskFields
            sows={activeSows}
            caretakers={[caretaker]}
            fixedCaretakerId={caretaker.id}
            lockedPlan={preset?.plan ?? null}
            stageOf={stageOf}
            sowId={vaxSowId}
            plans={plans}
            onSowChange={setVaxSowId}
            onPlansChange={choosePlans}
            error={errors.sow}
          />
        )}

        <TextArea
          label={t('descriptionOptional')}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('addMoreDetailsPlaceholder')}
        />

        <div className="grid grid-cols-2 gap-4">
          {isVaccination ? (
            <PlanDueDate date={plan?.scheduledDate ?? null} label={t('dueDateStar')} count={plans.length} />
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

        {!isVaccination && (
          <div>
            <label
              htmlFor="caretaker-task-sow"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('relatedSowLabel')}{' '}
              {healthAssessment ? (
                <span className="text-red-500">*</span>
              ) : (
                <span className="font-normal text-neutral-400">({t('optional')})</span>
              )}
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
              {healthAssessment ? (
                // A Health Assessment task: this caretaker's sows — the ones
                // that can be assessed now first, the rest greyed with why.
                <>
                  <option value="">{t('selectSow')}</option>
                  {(['ok', 'no'] as const).map((group) => {
                    const mine = activeSows.filter((s) => s.assignedTo === caretaker.id)
                    const list = mine.filter(
                      (s) => (taskSowIneligibility(s, true, caretaker.id, stageDetails(s.id).stage) === null) === (group === 'ok'),
                    )
                    if (list.length === 0) return null
                    return (
                      <optgroup key={group} label={t(group === 'ok' ? 'healthCanBeAssessed' : 'healthNotAssessable')}>
                        {list.map((sow) => {
                          const info = stageDetails(sow.id)
                          const reason = taskSowIneligibility(sow, true, caretaker.id, info.stage)
                          return (
                            <option key={sow.id} value={sow.id} disabled={reason !== null}>
                              {sow.tagId} — {sow.breed || '—'} ·{' '}
                              {reason
                                ? t(reason, { name: caretaker.name })
                                : info.stage === 'lactating'
                                  ? t('healthSowLactationDay', { day: info.day ?? '—' })
                                  : t('healthSowGestationDay', { day: info.day ?? '—' })}
                            </option>
                          )
                        })}
                      </optgroup>
                    )
                  })}
                </>
              ) : (
                <option value="">{t('noSpecificSow')}</option>
              )}
              {!healthAssessment && activeSows.map((sow) => (
                <option key={sow.id} value={sow.id}>
                  {sow.tagId} — {sow.breed || '—'} ·{' '}
                  {stageOf(sow.id)
                    ? t(sowStageLabelKey(stageOf(sow.id)!))
                    : t(sow.status === 'In Gestation' ? 'inGestation' : 'openStatus')}
                </option>
              ))}
            </select>
            {errors.sow && <p role="alert" className="mt-1.5 text-xs text-red-600">{errors.sow}</p>}
          </div>
        )}

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {manyPlans ? t('vaxTaskCreateN', { n: plans.length }) : t('createTask')}
        </Button>
      </form>
    </Modal>
  )
}
