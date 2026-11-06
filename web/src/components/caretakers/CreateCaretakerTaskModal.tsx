import { isWeaningPlan } from '../../lib/vaccinationTimeline'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { taskApi } from '../../lib/api/tasks'
import { getTodayString, isPastTimeToday, nextFullHour } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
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
import { FieldError, FieldNote, StillNeeded } from '../ui/FormNotes'
import { selectClass } from '../../lib/formStyles'
import { goToFirstProblem } from '../../hooks/useFormCheck'
import { TaskKindsGuide } from '../tasks/TaskKindsGuide'
import { WhoPicker } from '../tasks/WhoPicker'
import { SowMultiPicker } from '../tasks/SowMultiPicker'

interface Props {
  /** The caretaker it's for (from their card) — or, with [chooseFrom], none:
   *  "Who will do it?" is picked right here. */
  caretaker?: Caretaker
  /** Give a plan to a caretaker (Vaccination & Care): pick who in the form —
   *  one caretaker is picked already; with several, nobody until you choose. */
  chooseFrom?: Caretaker[]
  sows: Sow[]
  onClose: () => void
  onCreated: (task: Task) => void
  /** Opened from a plan's "Assign to caretaker" (Vaccination & Care): a
   *  task for that plan — sow and plan fixed. Or from a sow's "Assign" on
   *  the Health page: a Health Assessment task for her — sow fixed.
   *  Without a preset it's a plain task (other kinds are made on their own
   *  pages). */
  preset?: { plan: VaccinationRecord } | { healthSow: Sow }
}

// Owner-side "Create Task" shortcut from a caretaker's card on the
// Caretakers page. Same fields as the Tasks page's own CreateTaskModal — a
// plain task takes several sows (one task per sow, like the Tasks page) — and
// `assignedTo` fixed to this caretaker's relationship id.
export function CreateCaretakerTaskModal({ caretaker: fixed, chooseFrom, sows, onClose, onCreated, preset }: Props) {
  const { t } = useLanguage()
  const [pickedId, setPickedId] = useState(chooseFrom ? (chooseFrom.length === 1 ? chooseFrom[0].id : '') : '')
  // Who gets it: the card's caretaker, or the one picked here (none yet = '').
  const caretaker: Caretaker | null = chooseFrom ? (chooseFrom.find((c) => c.id === pickedId) ?? null) : (fixed ?? null)
  const caretakerId = caretaker?.id ?? ''
  const activeSows = sows.filter((s) => !s.archived)
  const stageOf = useSowStages()
  const presetPlan = preset && 'plan' in preset ? preset.plan : null
  const presetHealthSow = preset && 'healthSow' in preset ? preset.healthSow : null
  const presetTitle = presetPlan
    ? isWeaningPlan(presetPlan)
      ? t('weanTaskTitle', { sow: activeSows.find((s) => s.id === presetPlan.sowId)?.tagId ?? '' })
      : t('vaxTaskDefaultTitle', vaxTaskTitleParams(presetPlan, activeSows.find((s) => s.id === presetPlan.sowId)))
    : ''

  const [title, setTitle] = useState(presetTitle)
  const [description, setDescription] = useState('')
  const category: TaskCategory = presetPlan
    ? VACCINATION_CATEGORY
    : presetHealthSow
      ? HEALTH_MONITORING_CATEGORY
      : 'general'
  const [sowId, setSowId] = useState(presetHealthSow?.id ?? '')
  // A plain task: any sows of the farm — one task per sow (none = one task).
  const [sowIds, setSowIds] = useState<string[]>([])
  const [dueDate, setDueDate] = useState(getTodayString())
  // 9:00 AM — or, today and that has passed, the next full hour.
  const [dueTime, setDueTime] = useState(() => (isPastTimeToday(getTodayString(), '09:00') ? nextFullHour() : '09:00'))
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string; sow?: string; who?: string }>({})
  // Health Assessment task — the caretaker completes it by submitting the
  // sow's Health Risk Assessment (never by ticking it).
  // On by default: a Health Monitoring task for a caretaker is usually "check
  // this sow" — turn it off for a plain health task.
  const isHealthAssessment = true
  const stageDetails = useSowStageDetails()
  const healthAssessment = isHealthAssessment && category === HEALTH_MONITORING_CATEGORY
  // Vaccination, Medication & Practice: one of this caretaker's sows with
  // planned care, one of her plans; due on the plan's date.
  const isVaccination = category === VACCINATION_CATEGORY
  const [vaxSowId, setVaxSowId] = useState(presetPlan?.sowId ?? '')
  // One task per ticked plan.
  const [plans, setPlans] = useState<VaccinationRecord[]>(presetPlan ? [presetPlan] : [])
  const [autoTitle, setAutoTitle] = useState(presetTitle)
  const plan = plans.length === 1 ? plans[0] : null
  // Several plans: each task is named after its own plan.
  const manyPlans = isVaccination && plans.length > 1
  const plain = !isVaccination && !healthAssessment
  const manySows = plain && sowIds.length > 1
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

  // Early warnings (before Create): what's still needed, a sow that isn't
  // this caretaker's, a past date.
  const todayStr = getTodayString()
  const liveSow = activeSows.find((s) => s.id === sowId)
  const liveTitle =
    title.trim() ||
    (healthAssessment && liveSow ? t('healthAssessmentTaskDefaultTitle', { sow: liveSow.tagId }) : '')
  const liveSowError = healthAssessment && sowId ? healthAssessmentTaskError(activeSows, [sowId], caretakerId) : null
  const pastDue = !isVaccination && Boolean(dueDate && dueDate < todayStr)
  // Today, at a time that has already passed.
  const pastTime = !isVaccination && !pastDue && isPastTimeToday(dueDate, dueTime)
  const stillNeeded = [
    ...(!liveTitle && !manyPlans ? [t('taskTitleLabel')] : []),
    ...(healthAssessment && !sowId ? [t('sow')] : []),
    ...(isVaccination && plans.length === 0 ? [t('plannedCareItem')] : []),
    ...(!isVaccination && !dueDate ? [t('dueDate')] : []),
    ...(!caretaker ? [t('assignTo')] : []),
  ]
  // Missing fields turn red on Create; these already say why, right away.
  const createBlocked = Boolean(liveSowError) || pastDue || pastTime

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (createBlocked) return
    const nextErrors: { title?: string; dueDate?: string; sow?: string; who?: string } = {}
    const sow = activeSows.find((s) => s.id === sowId)
    if (!caretaker) nextErrors.who = t('chooseWhoDoesIt')
    if (healthAssessment && !sowId) nextErrors.sow = t('selectSowError')
    // A Health Assessment task may leave the title blank — it defaults to
    // "Health Assessment - <sow tag>".
    const finalTitle =
      title.trim() ||
      (healthAssessment && sow ? t('healthAssessmentTaskDefaultTitle', { sow: sow.tagId }) : '')
    if (!finalTitle && !manyPlans) nextErrors.title = t('taskTitleRequired')
    if (!dueDate && !isVaccination) nextErrors.dueDate = t('dueDateRequired')
    if (healthAssessment && sowId) {
      const invalid = healthAssessmentTaskError(activeSows, [sowId], caretakerId)
      if (invalid) nextErrors.sow = t(invalid.key, { sow: invalid.sow ?? '' })
    }
    // A plan is required (any sow of the farm — no sow assignment any more).
    const planSow = activeSows.find((s) => s.id === vaxSowId)
    if (isVaccination && (plans.length === 0 || !planSow)) {
      nextErrors.sow = t('vaxTaskChoosePlan')
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      requestAnimationFrame(goToFirstProblem)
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
            assignedTo: caretakerId,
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
    if (manySows) {
      // One task per sow, same name, date and time; keep whichever succeed.
      const results = await Promise.allSettled(
        sowIds.map((id) =>
          taskApi.create({
            title: finalTitle,
            description: description.trim(),
            category,
            sowId: id,
            dueDate,
            dueTime,
            assignedTo: caretakerId,
          }),
        ),
      )
      const created = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      const failed = results.length - created.length
      created.forEach((task) => onCreated(task))
      setSubmitting(false)
      if (failed === 0) {
        toast.success(t('tasksCreatedSuccess', { n: created.length }))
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
        sowId: (isVaccination ? vaxSowId : plain ? sowIds[0] : sowId) || null,
        dueDate,
        dueTime,
        assignedTo: caretakerId,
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
    <Modal
      open
      onClose={onClose}
      title={chooseFrom ? t('heatWhoChoose') : t('createTaskForCaretakerTitle', { name: caretaker?.name ?? '' })}
    >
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
          placeholder={t(preset ? 'taskTitlePlaceholder' : 'farmTaskTitlePlaceholder')}
        />
        )}

        {/* Plain tasks here — vaccine, health, heat-check and farrowing work
            is assigned on its own page (the guide links there). */}
        {!preset && <TaskKindsGuide />}

        {isVaccination && (
          <VaxPlanTaskFields
            sows={activeSows}
            caretakers={caretaker ? [caretaker] : []}
            fixedCaretakerId={chooseFrom ? undefined : caretakerId}
            whoSlot={
              chooseFrom ? (
                <div data-testid="vax-task-who" data-invalid={errors.who ? true : undefined}>
                  <WhoPicker
                    caretakers={chooseFrom.map((c) => ({ id: c.id, name: c.name }))}
                    value={pickedId}
                    onChange={(id) => {
                      setPickedId(id)
                      setErrors((p) => ({ ...p, who: undefined }))
                    }}
                    allowMe={false}
                    disabled={submitting}
                  />
                  <FieldError error={errors.who} />
                </div>
              ) : undefined
            }
            lockedPlan={presetPlan}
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
              minDate={todayStr}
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

        {plain && <SowMultiPicker sows={activeSows} value={sowIds} onChange={setSowIds} disabled={submitting} />}

        {healthAssessment && (
          <div>
            <label
              htmlFor="caretaker-task-sow"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('relatedSowLabel')} <span className="text-red-500">*</span>
            </label>
            <select
              id="caretaker-task-sow"
              value={sowId}
              onChange={(e) => {
                setSowId(e.target.value)
                setErrors((p) => ({ ...p, sow: undefined }))
              }}
              aria-invalid={errors.sow ? true : undefined}
              className={selectClass(errors.sow)}
            >
              {/* A Health Assessment task: any sow of the farm — the ones that
                  can be assessed now first, the rest greyed with why. */}
              <>
                  <option value="">{t('selectSow')}</option>
                  {(['ok', 'no'] as const).map((group) => {
                    const list = activeSows.filter(
                      (s) => (taskSowIneligibility(s, true, caretakerId, stageDetails(s.id).stage) === null) === (group === 'ok'),
                    )
                    if (list.length === 0) return null
                    return (
                      <optgroup key={group} label={t(group === 'ok' ? 'healthCanBeAssessed' : 'healthNotAssessable')}>
                        {list.map((sow) => {
                          const info = stageDetails(sow.id)
                          const reason = taskSowIneligibility(sow, true, caretakerId, info.stage)
                          return (
                            <option key={sow.id} value={sow.id} disabled={reason !== null}>
                              {sow.tagId} — {sow.breed || '—'} ·{' '}
                              {reason
                                ? t(reason, { name: caretaker?.name ?? '' })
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
            </select>
            {errors.sow && <p role="alert" className="mt-1.5 text-sm text-red-600">{errors.sow}</p>}
          </div>
        )}

        {liveSowError && (
          <FieldNote tone="error" testId="task-sow-error">
            {t(liveSowError.key, { sow: liveSowError.sow ?? '' })}
          </FieldNote>
        )}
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
          {manySows && caretaker && (
            <p data-testid="task-each-sow-note" className="mb-2 text-center text-xs text-neutral-500">
              {t('taskEachSowNote', { name: caretaker.name, n: sowIds.length })}
            </p>
          )}
          <StillNeeded items={stillNeeded} tried={Object.values(errors).some(Boolean)} />
          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={createBlocked}>
            {manyPlans
              ? t('vaxTaskCreateN', { n: plans.length })
              : manySows
                ? t('vaxTaskCreateN', { n: sowIds.length })
                : t('createTask')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
