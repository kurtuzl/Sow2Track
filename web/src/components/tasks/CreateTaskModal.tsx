import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { taskApi } from '../../lib/api/tasks'
import { getTodayString, isPastTimeToday, nextFullHour } from '../../lib/dates'
import { canBeAssessed, taskSowIneligibility } from '../../lib/taskSowEligibility'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
import { SowStageChip } from '../sows/SowStageChip'
import { HealthAssessmentTaskToggle } from './HealthAssessmentTaskToggle'
import {
  HEALTH_MONITORING_CATEGORY,
  healthAssessmentTaskError,
} from '../../lib/healthAssessmentTasks'
import { HEAT_CHECK_CATEGORY, heatCheckSowIneligibility, heatRoundOfDue, heatTaskTitle } from '../../lib/heatCheckTasks'
import { HeatCheckTaskFields, type HeatWho } from './HeatCheckTaskFields'
import { AutoTaskName } from './AutoTaskName'
import { WhoPicker } from './WhoPicker'
import { ReminderNote } from './ReminderNote'
import { NotificationSettingsModal } from '../settings/NotificationSettingsModal'
import { formatTimeString12h } from '../../lib/dates'
import { breedingApi } from '../../lib/api/breedings'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { attemptChecks, dayOf as checkDayOf, nextCheckWindow, type OpenHeatTask, type PregnancyCheck, heatCheckTimeOf } from '../../lib/pregnancyCheck'
import type { Breeding } from '../../lib/types'
import { getMyProfile } from '../../lib/api/users'
import { formatReadableDate } from '../../lib/dates'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'
import { FieldNote, StillNeeded } from '../ui/FormNotes'
import { goToFirstProblem } from '../../hooks/useFormCheck'
import { TaskKindsGuide } from './TaskKindsGuide'
import { compareSowTags } from '../../lib/sowOrder'

interface CreateTaskModalProps {
  sows: Sow[]
  /** For the "Assign to" dropdown — the Owner's full caretaker list; this
   *  component filters it down to active-only itself (see `assignable`
   *  below). Issue 11 — only an active caretaker may receive a task; a
   *  pending or declined relationship's id already exists from the moment
   *  of invitation, but is not assignable. */
  caretakers: Caretaker[]
  onClose: () => void
  /** Fires once per created task — one task per selected sow, none selected → one unassigned task. */
  onCreated: (tasks: Task[]) => void
}

// Figma Make `CreateTaskModal`: title, category, a searchable multi-select of
// active sows (creates one task per selected sow), description, due date + time.
export function CreateTaskModal({ sows, caretakers, onClose, onCreated }: CreateTaskModalProps) {
  const { t, language } = useLanguage()
  const activeSows = sows.filter((s) => !s.archived)
  const assignable = caretakers.filter((c) => c.status === 'active')

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState(getTodayString())
  // 9:00 AM — or, today and that has passed, the next full hour.
  const [dueTime, setDueTime] = useState(() => (isPastTimeToday(getTodayString(), '09:00') ? nextFullHour() : '09:00'))
  // Plain tasks only — General or Cleaning (other kinds are made on their
  // own pages).
  const category = 'general' as TaskCategory
  const [assignedTo, setAssignedTo] = useState('')
  const [selectedSowIds, setSelectedSowIds] = useState<string[]>([])
  const [sowSearch, setSowSearch] = useState('')
  const [showSowDropdown, setShowSowDropdown] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string; sow?: string }>({})
  // Health Assessment task(s) — one per selected sow, each completed by the
  // assigned caretaker submitting that sow's Health Risk Assessment.
  // On by default: a Health Monitoring task for a caretaker is usually "check
  // this sow" — turn it off for a plain health task.
  const [isHealthAssessment, setIsHealthAssessment] = useState(true)
  const healthAssessment = isHealthAssessment && category === HEALTH_MONITORING_CATEGORY
  // Heat Check task(s) — one per selected sow waiting for her pregnancy
  // check; done by recording the check. No assignee = the Owner's own.
  const heatCheck = category === HEAT_CHECK_CATEGORY
  // Heat Check: '' = Me, else the caretaker the Owner picks.
  const [heatWho, setHeatWho] = useState<HeatWho>('')
  // The due date follows the sow's check window until the Owner changes it.
  const [dueTouched, setDueTouched] = useState(false)
  // Heat shows best in the morning, at feeding — 7:00 AM unless changed.
  const [timeTouched, setTimeTouched] = useState(false)
  // "Reminder: 15 min before" — the Owner's Task reminder setting.
  const [taskReminderMinutes, setTaskReminderMinutes] = useState<number | null>(null)
  // The farm's Heat Check Time (Settings): new heat check tasks start then.
  const [heatHour, setHeatHour] = useState<number | null>(null)
  // "Change" on the reminder line opens Notification Timing; its new times
  // apply here when it closes.
  const [showTiming, setShowTiming] = useState(false)
  const [prefsVersion, setPrefsVersion] = useState(0)
  const [heatData, setHeatData] = useState<{
    breedings: Breeding[]
    checks: PregnancyCheck[]
    openTasks: OpenHeatTask[]
  } | null>(null)
  useEffect(() => {
    if (!heatCheck || heatData) return
    let alive = true
    Promise.all([breedingApi.list(), pregnancyCheckApi.overview()])
      .then(([breedings, overview]) => alive && setHeatData({ breedings, ...overview }))
      .catch(() => alive && setHeatData({ breedings: [], checks: [], openTasks: [] }))
    return () => {
      alive = false
    }
  }, [heatCheck, heatData])
  useEffect(() => {
    if (!heatCheck) return
    let alive = true
    getMyProfile()
      .then((res) => {
        if (!alive) return
        setTaskReminderMinutes(res.user.notificationSettings?.taskReminderMinutes ?? 15)
        setHeatHour(res.user.notificationSettings?.heatCheckReminderHour ?? 6)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [heatCheck, prefsVersion])
  const today = getTodayString()
  const waitingBreedingOf = (sowId: string) =>
    heatData?.breedings.find((b) => b.sowId === sowId && !b.completed && b.pregnancyStatus === 'pending') ?? null
  const heatWindowOf = (sowId: string) => {
    const b = waitingBreedingOf(sowId)
    return b ? nextCheckWindow(b.breedingDate, attemptChecks(heatData!.checks, b.id, b.breedingDate), today) : null
  }
  /** Her window's first day (not before today). */
  const heatDueOf = (sowId: string) => {
    const w = heatWindowOf(sowId)
    return w ? (w.from > today ? w.from : today) : null
  }
  const firstHeatDue = heatCheck && selectedSowIds.length > 0 ? heatDueOf(selectedSowIds[0]) : null
  const effectiveDueDate = heatCheck && !dueTouched && firstHeatDue ? firstHeatDue : dueDate
  const effectiveDueTime = heatCheck && !timeTouched ? heatCheckTimeOf(heatHour) : dueTime
  const firstWindow = heatCheck && selectedSowIds.length > 0 ? heatWindowOf(selectedSowIds[0]) : null
  const outsideWindow =
    firstWindow !== null && (effectiveDueDate < firstWindow.from || effectiveDueDate > firstWindow.to)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const dropdownRef = useRef<HTMLDivElement>(null)
  // Each sow's stage tag (In Gestation / Lactating / Open).
  const stageOf = useSowStages()

  // By tag, numbers counted (2 before 10).
  const filteredSows = activeSows
    .filter(
      (s) =>
        s.tagId.toLowerCase().includes(sowSearch.toLowerCase()) ||
        s.breed.toLowerCase().includes(sowSearch.toLowerCase()),
    )
    .sort(compareSowTags)
  // Related Sows: every sow of the farm (no sow assignment any more); for
  // Health Monitoring, the ones that can be assessed first.
  // A Health Assessment task: sows that can be assessed (every active sow, at
  // any stage) first; an archived one greyed with why.
  const sowSections: { key: string; heading: string; sows: Sow[] }[] = heatCheck
    ? [
        {
          key: 'heat-waiting',
          heading: t('heatCheckSowsWaiting'),
          sows: filteredSows.filter((s) => !s.archived && stageOf(s.id) === 'awaiting'),
        },
        {
          key: 'heat-other',
          heading: t('healthNotAssessable'),
          sows: filteredSows.filter((s) => s.archived || stageOf(s.id) !== 'awaiting'),
        },
      ].filter((section) => section.key !== 'heat-other' || section.sows.length > 0)
    : healthAssessment
    ? [
        {
          key: 'assessable',
          heading: t('healthCanBeAssessed'),
          sows: filteredSows.filter((s) => canBeAssessed(s, stageOf(s.id))),
        },
        {
          key: 'not-assessable',
          heading: t('healthNotAssessable'),
          sows: filteredSows.filter((s) => !canBeAssessed(s, stageOf(s.id))),
        },
        // "Not available" only appears when a sow is (an archived one).
      ].filter((section) => section.key !== 'not-assessable' || section.sows.length > 0)
    : [{ key: 'all', heading: t('ctSowTabAll'), sows: filteredSows }]
  // Health Monitoring: any active sow; Heat Check: only sows waiting for
  // their check. Any caretaker can be given any sow. Other categories: any sow.
  const ineligibility = (sow: Sow, assessment: boolean, heat: boolean, caretakerId: string) =>
    heat
      ? heatCheckSowIneligibility(sow, caretakerId, stageOf(sow.id))
      : taskSowIneligibility(sow, assessment, caretakerId, stageOf(sow.id))
  const isSelectable = (sow: Sow) => ineligibility(sow, healthAssessment, heatCheck, assignedTo) === null

  /** Drops selections a new category/caretaker no longer allows. */
  function pruneSelection(assessment: boolean, caretakerId: string, heat: boolean = heatCheck) {
    setSelectedSowIds((prev) =>
      prev.filter((id) => {
        const sow = activeSows.find((s) => s.id === id)
        return sow ? ineligibility(sow, assessment, heat, caretakerId) === null : false
      }),
    )
  }

  useEffect(() => {
    function handler(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowSowDropdown(false)
        setSowSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function toggleSow(sowId: string) {
    const sow = activeSows.find((s) => s.id === sowId)
    if (sow && !isSelectable(sow) && !selectedSowIds.includes(sowId)) return
    setSelectedSowIds((prev) =>
      prev.includes(sowId) ? prev.filter((id) => id !== sowId) : [...prev, sowId],
    )
  }

  const selectAll = () => setSelectedSowIds(filteredSows.filter((s) => isSelectable(s)).map((s) => s.id))
  const clearAll = () => setSelectedSowIds([])

  // Early warnings (before Create): what's still needed, a picked sow that
  // can't get this task (e.g. after changing the caretaker), a past date.
  const liveSowError =
    healthAssessment && selectedSowIds.length > 0
      ? healthAssessmentTaskError(activeSows, selectedSowIds, assignedTo || null)
      : null
  const pastDue = Boolean(effectiveDueDate && effectiveDueDate < today)
  // Today, at a time that has already passed.
  const pastTime = !pastDue && isPastTimeToday(effectiveDueDate, effectiveDueTime)
  const stillNeeded = [
    ...(!title.trim() && !healthAssessment && !heatCheck ? [t('taskTitleLabel')] : []),
    ...((healthAssessment || heatCheck) && selectedSowIds.length === 0 ? [t('sow')] : []),
    ...(!effectiveDueDate ? [t('dueDate')] : []),
  ]
  // Missing fields turn red on Create; these already say why, right away.
  const createBlocked = Boolean(liveSowError) || pastDue || pastTime

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (createBlocked) return
    const nextErrors: { title?: string; dueDate?: string; sow?: string } = {}
    // A Health Assessment task may leave the title blank — each task then
    // defaults to "Health Assessment - <its sow's tag>".
    if (!title.trim() && !healthAssessment && !heatCheck) nextErrors.title = t('taskTitleRequired')
    if (heatCheck && selectedSowIds.length === 0) nextErrors.sow = t('heatCheckTaskNeedsSow')
    if (healthAssessment && selectedSowIds.length === 0) nextErrors.sow = t('selectSowError')
    if (!effectiveDueDate) nextErrors.dueDate = t('dueDateRequired')
    if (healthAssessment) {
      const invalid = healthAssessmentTaskError(activeSows, selectedSowIds, assignedTo || null)
      if (invalid) nextErrors.sow = t(invalid.key, { sow: invalid.sow ?? '' })
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      requestAnimationFrame(goToFirstProblem)
      return
    }
    setErrors({})

    const base = {
      title: title.trim(),
      description: description.trim(),
      category,
      dueDate,
      dueTime: effectiveDueTime,
      assignedTo: assignedTo || null,
      ...(healthAssessment ? { action: 'health_assessment' as const } : {}),
      ...(heatCheck ? { action: 'heat_check' as const } : {}),
    }
    const titleFor = (sowId: string) => {
      if (base.title) return base.title
      const sow = activeSows.find((s) => s.id === sowId)?.tagId ?? ''
      if (!heatCheck) return t('healthAssessmentTaskDefaultTitle', { sow })
      // "1st heat check - Bella" / "2nd …" — by the day it's due.
      const b = waitingBreedingOf(sowId)
      const due = dueTouched ? dueDate : (heatDueOf(sowId) ?? effectiveDueDate)
      return heatTaskTitle(t, sow, b ? heatRoundOfDue(b.breedingDate, due) : 1)
    }

    // Heat Check: whoever the Owner picked (or yourself), due on her own
    // window's first day unless the Owner picked a date.
    const heatFields = (sowId: string) => {
      if (!heatCheck) return {}
      return {
        assignedTo: heatWho || null,
        dueDate: dueTouched ? dueDate : (heatDueOf(sowId) ?? effectiveDueDate),
      }
    }

    setSubmitting(true)
    try {
      const created =
        selectedSowIds.length === 0
          ? [await taskApi.create(base)]
          : await Promise.all(
              selectedSowIds.map((sowId) =>
                taskApi.create({ ...base, title: titleFor(sowId), sowId, ...heatFields(sowId) }),
              ),
            )
      toast.success(
        created.length > 1
          ? t('tasksCreatedSuccess', { n: created.length })
          : t('taskCreatedSuccess'),
      )
      onCreated(created)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
    {showTiming && (
      <NotificationSettingsModal
        onClose={() => {
          setShowTiming(false)
          setPrefsVersion((v) => v + 1)
        }}
      />
    )}
    <Modal open onClose={onClose} title={t('createTask')}>
      {/* The fields scroll inside the Modal panel's single scroll
       *  container (see `../ui/Modal`); the submit button sits in its own
       *  sticky footer below them — the same `sticky` technique the
       *  panel's own header already uses — so it's always visible without
       *  scrolling past a long field list (e.g. several selected sows). */}
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-5 p-6">
          {/* Plain tasks only — vaccine, health, heat-check and farrowing
              work is assigned on its own page (the guide links there). */}
          <TaskKindsGuide />


          <HealthAssessmentTaskToggle
            category={category}
            checked={isHealthAssessment}
            onChange={(checked) => {
              setIsHealthAssessment(checked)
              pruneSelection(checked && category === HEALTH_MONITORING_CATEGORY, assignedTo)
              setErrors((p) => ({ ...p, sow: undefined }))
            }}
          />

          {!heatCheck && !healthAssessment && (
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
          )}

          {category === 'farrowing' && (
            <p data-testid="farrowing-task-help" className="-mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-800">
              {t('farrowingTaskHelp')}
            </p>
          )}

          {heatCheck && (
            <p data-testid="heat-check-task-help" className="-mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-800">
              {t('heatCheckTaskHelp')}
            </p>
          )}

          {heatCheck && (
            <HeatCheckTaskFields
              sows={activeSows.filter((x) => stageOf(x.id) === 'awaiting')}
              caretakers={assignable}
              openTasks={heatData?.openTasks ?? []}
              selectedSowIds={selectedSowIds}
              onSelect={(ids) => {
                setSelectedSowIds(ids)
                setErrors((p) => ({ ...p, sow: undefined }))
              }}
              who={heatWho}
              onWho={setHeatWho}
              windowHint={selectedSowIds.length === 1 ? heatWindowOf(selectedSowIds[0]) : null}
              dayOf={(sowId) => {
                const b = waitingBreedingOf(sowId)
                return b ? checkDayOf(b.breedingDate, today) : null
              }}
              error={errors.sow}
            />
          )}



          {!heatCheck && (
            <WhoPicker
              caretakers={assignable}
              value={assignedTo}
              onChange={(value) => {
                setAssignedTo(value)
                pruneSelection(healthAssessment, value)
                // An old "assign it to …" message no longer applies.
                setErrors((p) => ({ ...p, sow: undefined }))
              }}
            />
          )}

          {/* Related Sows — multi-select */}
          {!heatCheck && (
          <div ref={dropdownRef} className="relative">
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('relatedSowsLabel')}{' '}
              {healthAssessment ? (
                <span className="text-red-500">*</span>
              ) : (
                <span className="font-normal text-neutral-400">({t('optional')})</span>
              )}
            </label>

            <button
              type="button"
              onClick={() => setShowSowDropdown((v) => !v)}
              aria-invalid={errors.sow ? true : undefined}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent ${
                showSowDropdown
                  ? 'border-emerald-500 ring-2 ring-emerald-500'
                  : errors.sow
                    ? 'border-red-400'
                    : 'border-neutral-300 hover:border-neutral-400'
              }`}
            >
              <span className={selectedSowIds.length === 0 ? 'text-neutral-400' : 'text-neutral-900'}>
                {selectedSowIds.length === 0
                  ? t('selectSowsPlaceholder')
                  : t(
                      selectedSowIds.length === 1 ? 'sowsSelectedCountOne' : 'sowsSelectedCountMany',
                      { n: selectedSowIds.length },
                    )}
              </span>
              <ChevronDown
                className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${
                  showSowDropdown ? 'rotate-180' : ''
                }`}
              />
            </button>

            {selectedSowIds.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedSowIds.map((id) => {
                  const sow = activeSows.find((s) => s.id === id)
                  if (!sow) return null
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 py-1 pl-2.5 pr-1 text-xs font-medium text-emerald-700"
                    >
                      {sow.tagId}
                      <button
                        type="button"
                        onClick={() => toggleSow(id)}
                        className="rounded p-0.5 transition-colors hover:bg-emerald-100"
                        aria-label={t('removeSowAria', { tag: sow.tagId })}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )
                })}
              </div>
            )}

            {errors.sow && <p role="alert" className="mt-1.5 text-sm text-red-600">{errors.sow}</p>}

            {showSowDropdown && (
              <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
                <div className="space-y-2 border-b border-neutral-100 p-2.5">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={sowSearch}
                      onChange={(e) => setSowSearch(e.target.value)}
                      placeholder={t('searchSowsPlaceholder')}
                      className="w-full rounded-lg border border-neutral-200 py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={selectAll}
                      className="flex-1 rounded-lg bg-emerald-50 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                    >
                      {t('selectAll')}
                    </button>
                    <button
                      type="button"
                      onClick={clearAll}
                      className="flex-1 rounded-lg bg-neutral-50 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100"
                    >
                      {t('clearAll')}
                    </button>
                  </div>
                </div>

                {healthAssessment && (
                  <p
                    data-testid="health-sow-restriction"
                    className="space-y-0.5 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800"
                  >
                    <span className="block">{t('healthSowNotInGestation')}</span>
                  </p>
                )}

                <ul className="max-h-60 overflow-y-auto">
                  {filteredSows.length === 0 ? (
                    <li className="px-4 py-4 text-center text-xs text-neutral-400">{t('noSowsFoundShort')}</li>
                  ) : (
                    sowSections.flatMap(({ key, heading, sows: group }) => [
                      <li
                        key={`heading-${key}`}
                        data-testid={`sow-section-${key}`}
                        className="sticky top-0 z-10 bg-neutral-50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500"
                      >
                        {heading} ({group.length})
                      </li>,
                      ...group.map((sow) => {
                        const selected = selectedSowIds.includes(sow.id)
                        const reason = ineligibility(sow, healthAssessment, heatCheck, assignedTo)
                        const selectable = reason === null
                        const status = reason ? t(reason) : ''
                        return (
                          <li key={sow.id}>
                            <button
                              type="button"
                              onClick={() => toggleSow(sow.id)}
                              disabled={!selectable}
                              aria-disabled={!selectable}
                              title={selectable ? undefined : status}
                              data-testid={`sow-option-${sow.id}`}
                              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                                selectable ? 'hover:bg-neutral-50' : 'cursor-not-allowed opacity-50'
                              }`}
                            >
                              <div
                                className={`flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                                  selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                                }`}
                              >
                                {selected && <Check className="size-2.5 text-white" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="text-sm font-medium text-neutral-900">{sow.tagId}</span>
                                <span className="ml-1.5 text-xs text-neutral-400">· {sow.breed || '—'}</span>
                                <div
                                  className={`text-[11px] ${selectable ? 'text-neutral-500' : 'font-medium text-amber-700'}`}
                                >
                                  {status}
                                </div>
                              </div>
                              {stageOf(sow.id) ? (
                                <SowStageChip stage={stageOf(sow.id)!} size="sm" />
                              ) : (
                                <span
                                  className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    sow.status === 'In Gestation'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  {t(sow.status === 'In Gestation' ? 'inGestation' : 'openStatus')}
                                </span>
                              )}
                            </button>
                          </li>
                        )
                      }),
                    ])
                  )}
                </ul>
              </div>
            )}
          </div>
          )}

          {/* Heat Check: "When?" only once a sow is picked. */}
          {(!heatCheck || selectedSowIds.length > 0) && (
          <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label={t('dueDateStar')}
              required
              error={errors.dueDate}
              value={effectiveDueDate}
              onChange={(value) => {
                setDueDate(value)
                setDueTouched(true)
                setErrors((p) => ({ ...p, dueDate: undefined }))
              }}
              minDate={today}
              highlightRange={firstWindow ? { from: firstWindow.from, to: firstWindow.to } : undefined}
            />
            <div>
              <label
                htmlFor="task-due-time"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
              >
                {t('timeLabel')}
              </label>
              <input
                id="task-due-time"
                type="time"
                required
                value={effectiveDueTime}
                onChange={(e) => {
                  setDueTime(e.target.value)
                  setTimeTouched(true)
                }}
                className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
          </div>
          )}
          {heatCheck && selectedSowIds.length > 0 && (
            <div className="-mt-3 space-y-1 text-xs">
              {outsideWindow && firstWindow && (
                <p data-testid="heat-outside-window" className="text-amber-700">
                  {t('heatOutsideWindow', { from: short(firstWindow.from), to: short(firstWindow.to) })}
                </p>
              )}
              {(() => {
                // Who gets the reminder, and when: the caretaker picked (their
                // own setting) or you (yours — known once your settings load).
                const caretaker = assignable.find((c) => c.id === heatWho) ?? null
                if (caretaker) {
                  return (
                    <ReminderNote
                      text={t('remindCaretakerBefore', { name: caretaker.name, time: formatTimeString12h(effectiveDueTime) })}
                      onChange={() => setShowTiming(true)}
                    />
                  )
                }
                if (taskReminderMinutes === null) return null
                const [h, m] = effectiveDueTime.split(':').map(Number)
                const at = new Date(2000, 0, 1, h, m - taskReminderMinutes)
                const time = formatTimeString12h(
                  `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`,
                )
                return <ReminderNote text={t('remindYouAt', { time })} onChange={() => setShowTiming(true)} />
              })()}
            </div>
          )}

          <TextArea
            label={t(heatCheck ? 'noteOptional' : 'descriptionOptional')}
            rows={heatCheck ? 2 : 3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(heatCheck ? 'notePlaceholder' : 'addMoreDetailsPlaceholder')}
          />

          {(heatCheck || healthAssessment) && (
            <AutoTaskName
              autoName={
                (heatCheck
                  ? heatTaskTitle(
                      t,
                      activeSows.find((x) => x.id === selectedSowIds[0])?.tagId ?? '…',
                      (() => {
                        const b = selectedSowIds[0] ? waitingBreedingOf(selectedSowIds[0]) : null
                        return b ? heatRoundOfDue(b.breedingDate, effectiveDueDate) : (firstWindow?.round ?? 1)
                      })(),
                    )
                  : t('healthAssessmentTaskDefaultTitle', {
                      sow: activeSows.find((x) => x.id === selectedSowIds[0])?.tagId ?? '…',
                    })) + (selectedSowIds.length > 1 ? ' …' : '')
              }
              value={title}
              onChange={setTitle}
            />
          )}
        </div>

        {/* Sticky footer — mirrors the Modal header's own `sticky top-0`
         *  treatment, so Save/Create stays reachable without scrolling
         *  even when the field list above grows tall. */}
        <div className="sticky bottom-0 z-10 border-t border-neutral-200 bg-white px-6 py-4">
          {liveSowError && (
            <div className="mb-2">
              <FieldNote tone="error" testId="task-sow-error">
                {t(liveSowError.key, { sow: liveSowError.sow ?? '' })}
              </FieldNote>
            </div>
          )}
          {pastDue && (
            <div className="mb-2">
              <FieldNote tone="error" testId="task-past-due">
                {t('dueDateFromToday')}
              </FieldNote>
            </div>
          )}
          {pastTime && (
            <div className="mb-2">
              <FieldNote tone="error" testId="task-past-time">
                {t('pickLaterTime')}
              </FieldNote>
            </div>
          )}
          <StillNeeded items={stillNeeded} tried={Object.values(errors).some(Boolean)} />
          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={createBlocked}>
            {selectedSowIds.length > 1
              ? t('createTasksCount', { n: selectedSowIds.length })
              : t('createTask')}
          </Button>
        </div>
      </form>
    </Modal>
    </>
  )
}
