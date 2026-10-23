import { useState, type FormEvent } from 'react'
import { WhoPicker } from '../../tasks/WhoPicker'
import { toast } from 'sonner'
import { Lock } from 'lucide-react'
import { Modal, ModalFooter } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { TextArea } from '../../ui/TextArea'
import { DateField } from '../../ui/DateField'
import { vaccinationRecordApi } from '../../../lib/api/vaccinationRecords'
import { taskApi } from '../../../lib/api/tasks'
import { VACCINATION_RECORD_ACTION } from '../../../lib/vaccinationRecordTasks'
import { getTodayString, formatDate, formatShortDate } from '../../../lib/dates'
import { useAuth } from '../../../hooks/useAuth'
import { useLanguage } from '../../../hooks/useLanguage'
import { completableFromOf, timingLabelOf, slotDateRangeOf, SOW_COLS, PIGLET_COLS } from '../../../lib/vaccinationTimeline'
import type { Caretaker, VaccinationCategory, VaccinationRecord, VaccinationRecordType } from '../../../lib/types'
import { CATEGORY_ORDER, CATEGORY_STYLES } from './categoryStyles'
import { StillNeeded } from '../../ui/FormNotes'
import { goToFirstProblem } from '../../../hooks/useFormCheck'
import { slotRecommendations } from '../../../lib/vaccinationRecommendations'

interface CreateModeProps {
  mode: 'create'
  sowId: string
  breedingId: string | null
  type: VaccinationRecordType
  /** Sow (or litter) display label for the slot-context header, e.g. "S-001"
   *  or "S-001's Litter" — mirrors the Figma prototype's `sowNumber` prop. */
  sowLabel: string
  /** Set when opened from a timeline column's own "+ Add" button — pre-fills
   *  and locks the slot; omitted for a true custom record (a no-cycle sow's
   *  "Add Record"), which leaves the date freely editable instead. */
  timingKey?: string
  /** Names already planned in this slot — their recommendation chips say so. */
  plannedNames?: string[]
  timingLabel?: string
  scheduledDate?: string
  /** The breeding cycle's own farrowing date (expected for an active cycle,
   *  actual for a completed one) — only set for a `type: 'sow'` record tied
   *  to a cycle. Used to compute the slot's own narrower sub-range — see
   *  `slotDateRangeOf`. Omitted for a no-cycle sow record or a piglet
   *  record, which stay unconstrained. */
  cycleAnchor?: string
  /** An After Farrowing record during gestation: no date (set from the
   *  actual farrowing day), and it can't be recorded as done yet. */
  awaitingFarrowing?: boolean
  /** Pre-fills Name/Category when opened from a Recommended Schedule card's
   *  own "+ Add" (see RecommendedVaxCard) — the user can still change
   *  either before saving; this only sets the initial value. */
  initialName?: string
  initialCategory?: VaccinationCategory
  /** "Record care given": already done, not on the schedule — no planning
   *  fields. */
  recordGiven?: boolean
  /** Care not on the schedule: the earliest date it can be dated (her
   *  breeding date in gestation, the farrowing date after). */
  givenMinDate?: string
}

interface EditModeProps {
  mode: 'edit'
  record: VaccinationRecord
  /** The record's cycle farrowing date (expected while in gestation, actual
   *  once farrowed) — lets the completion date respect the record's timing
   *  window. Optional; the server enforces the same rule regardless. */
  cycleAnchor?: string
  /** An After Farrowing record during gestation: no date (set from the
   *  actual farrowing day), and it can't be recorded as done yet. */
  awaitingFarrowing?: boolean
  /** Opened from my Tasks page: the sow (fixed) and "Who will do it?" — the
   *  caretaker picked (any active one) gets a task for this plan (it then
   *  leaves my list). */
  owner?: { sowLabel: string; caretakers: Caretaker[] }
}

type Props = (CreateModeProps | EditModeProps) & {
  /** See CreateModeProps.givenMinDate. */
  givenMinDate?: string
  onClose: () => void
  onSaved: (record: VaccinationRecord) => void
}

/** Shared Add/Edit form for a vaccination/medication/practice record —
 *  adapted from the Figma prototype's `AddTimelineModal` + `EditPracticeModal`
 *  into one component, using Sow2Track's own `Modal`/`Button`/`TextField`
 *  shell instead of Figma's bespoke fixed-position modal markup. Field
 *  order: Name, Category, Scheduled Date, Status, Completion Details (only
 *  when Completed), Notes, Save. */
export function AddEditVaxRecordModal(props: Props) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const isEdit = props.mode === 'edit'
  const existing = isEdit ? props.record : null
  const owner = props.mode === 'edit' ? (props.owner ?? null) : null
  // "Who will do it?" (Tasks page) — '' = yours, else the caretaker picked.
  const [who, setWho] = useState('')
  const ownerCaretakers = (owner?.caretakers ?? []).filter((c) => c.status === 'active')
  const givenTo = ownerCaretakers.find((c) => c.id === who) ?? null
  // A real timeline slot (a true custom record passes no timingKey at
  // all) — its date is fixed by the column that was clicked, mirroring the
  // Figma prototype's AddTimelineModal exactly.
  const isSlot = props.mode === 'create' && Boolean(props.timingKey)
  // Editing a record that was itself created from a timeline slot — its date
  // stays fixed too; moving it to a different slot means delete + recreate
  // from that slot, not an in-place date edit.
  const isTimelineLinkedEdit = isEdit && Boolean(existing?.timingKey)
  const isTimelineLinked = isSlot || isTimelineLinkedEdit
  const timelineLabel =
    props.mode === 'create' && isSlot
      ? (props.timingLabel ?? null)
      : isTimelineLinkedEdit
        ? timingLabelOf(existing?.type === 'piglet' ? PIGLET_COLS : SOW_COLS, existing!.timingKey!)
        : null
  const timelineDate =
    props.mode === 'create' && isSlot ? (props.scheduledDate ?? null) : isTimelineLinkedEdit ? existing!.scheduledDate : null
  // A sow-type slot creation on a cycle-linked sow gets a date picker
  // narrowed to that slot's own sub-range (e.g. "4 Wks Before Farrowing" →
  // its own 7-day window), computed dynamically from the timeline columns —
  // never the full cycle window, and never a single hardcoded date. Any
  // other timeline-linked case (a piglet slot, or editing an already-saved
  // linked record) falls back to the fully-fixed read-only display below.
  const slotRange =
    !props.awaitingFarrowing && props.mode === 'create' && isSlot && props.type === 'sow' && props.cycleAnchor
      ? slotDateRangeOf(SOW_COLS, props.timingKey!, props.cycleAnchor)
      : null

  const [name, setName] = useState(existing?.name ?? (props.mode === 'create' ? props.initialName ?? '' : ''))
  // Record Care Given is for medicine given when a sow needed it — saved as
  // Medication, no category to pick (vaccines and practices are planned).
  const [category, setCategory] = useState<VaccinationCategory>(
    existing?.category ??
      (props.mode === 'create' ? (props.recordGiven ? 'medication' : props.initialCategory ?? 'vaccine') : 'vaccine'),
  )
  const [notes, setNotes] = useState(existing?.notes ?? '')
  // "Planned" vs "Completed" — a new record always starts Planned.
  const recordGiven = props.mode === 'create' && Boolean(props.recordGiven)
  const [status, setStatus] = useState<'planned' | 'completed'>(recordGiven ? 'completed' : 'planned')
  // An After Farrowing record planned during gestation: no date yet — it's
  // set from the ACTUAL farrowing day once she farrows — and it can't be
  // recorded as done before that.
  const awaitingFarrowing = Boolean(props.awaitingFarrowing)
  const afterFarrowingDay = awaitingFarrowing
    ? (((isEdit ? existing!.type : props.type) === 'piglet' ? PIGLET_COLS : SOW_COLS).find(
        (c) => c.key === (isEdit ? existing!.timingKey : props.timingKey),
      )?.offsetDays ?? null)
    : null

  // Planning is for today or later (Philippine time, same as the server):
  // a slot whose window has partly passed opens its picker at today, and a
  // slot that has fully passed (or a fixed date already behind us) can only
  // be recorded as done.
  const today = getTodayString()
  const fixedSlotDate =
    props.mode === 'create' && isSlot && !slotRange && !awaitingFarrowing ? props.scheduledDate || null : null
  const planningClosed =
    props.mode === 'create' &&
    ((slotRange !== null && slotRange.maxDate < today) || (fixedSlotDate !== null && fixedSlotDate < today))
  const planMinDate = slotRange && slotRange.minDate > today ? slotRange.minDate : today

  const [scheduledDate, setScheduledDate] = useState(() => {
    if (existing) return existing.scheduledDate ?? ''
    const initial = props.mode === 'create' ? (props.scheduledDate ?? '') : ''
    // A window that's already open defaults to today, not a past day.
    return slotRange && !planningClosed && initial && initial < today ? today : initial
  })
  const [completedDate, setCompletedDate] = useState(existing?.completedDate ?? getTodayString())
  const [completionNotes, setCompletionNotes] = useState(existing?.completionNotes ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [nameError, setNameError] = useState<string | undefined>()
  // A planned date before today (the pickers stop it; a typed one can't).
  const [dateError, setDateError] = useState<string | undefined>()
  // One-tap recommendations for the slot that was clicked ("+ Add").
  const slotRecs =
    props.mode === 'create' && props.timingKey ? slotRecommendations(props.type, props.timingKey) : []
  const plannedLower = (props.mode === 'create' ? (props.plannedNames ?? []) : []).map((n) => n.trim().toLowerCase())

  // "Completed By" is never a free-text field — it's always the signed-in
  // user, shown as the fixed word "You" and submitted as their real
  // name/email, exactly as EditPracticeModal's own completedBy resolution
  // did, just no longer editable.
  const completedByValue = user?.displayName ?? user?.email ?? ''

  const isValidScheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)
  // A record can't be marked completed before its timing window opens (the
  // column's start date — e.g. a "2 Wks Before" record can be done from the
  // start of that week), else before its scheduled date. Same rule as the
  // server. Derived, so moving the date later reverts Completed to Planned.
  const completableFrom = completableFromOf(
    {
      type: isEdit ? existing!.type : props.type,
      timingKey: isEdit ? existing!.timingKey : (props.timingKey ?? null),
      scheduledDate: isValidScheduledDate ? scheduledDate : null,
      name,
    },
    props.cycleAnchor,
  )
  // Earliest completion date: the slot's window, else (care not on the
  // schedule) the start of her current stage.
  const completedMin =
    completableFrom ?? (!(isEdit ? existing!.timingKey : props.timingKey) ? (props.givenMinDate ?? null) : null)
  const scheduledInFuture =
    !recordGiven && (awaitingFarrowing || (completableFrom !== null && completableFrom > getTodayString()))
  const effectiveStatus = planningClosed ? 'completed' : scheduledInFuture ? 'planned' : status
  const isCompleted = effectiveStatus === 'completed'
  // Completion fields show in two cases: creating an already-completed
  // record (Status = Completed), or editing a record that's already
  // completed (mirrors EditPracticeModal, which only exposes these once
  // `record.completed`).
  const showCompletionFields = isEdit ? Boolean(existing?.completed) : isCompleted

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setNameError(t('recordNameRequired'))
      requestAnimationFrame(goToFirstProblem)
      return
    }
    setNameError(undefined)
    // Backstop for the pickers' minDate (the server enforces it too). An
    // overdue record keeps its unchanged date when only its name/notes change.
    const plannedDate = props.mode === 'create' ? (isCompleted ? '' : scheduledDate) : props.record.completed ? '' : scheduledDate
    if (plannedDate && plannedDate < today && plannedDate !== existing?.scheduledDate) {
      setDateError(t('vaxPastPlanError'))
      requestAnimationFrame(goToFirstProblem)
      return
    }
    setSubmitting(true)
    try {
      if (props.mode === 'create') {
        const record = await vaccinationRecordApi.create({
          sowId: props.sowId,
          breedingId: props.breedingId ?? undefined,
          type: props.type,
          category,
          name: name.trim(),
          notes: notes.trim() || undefined,
          timingKey: props.timingKey,
          isAdHoc: isCompleted,
          scheduledDate: isCompleted || awaitingFarrowing ? undefined : scheduledDate || undefined,
          completedDate: isCompleted ? completedDate : undefined,
          completedBy: isCompleted ? completedByValue || undefined : undefined,
          completionNotes: isCompleted ? completionNotes.trim() || undefined : undefined,
        })
        toast.success(t('recordSavedSuccess'))
        props.onSaved(record)
      } else {
        const record = await vaccinationRecordApi.update(props.record.id, {
          name: name.trim(),
          category,
          notes: notes.trim(),
          ...(props.record.completed
            ? {
                completedDate,
                completedBy: completedByValue || undefined,
                completionNotes: completionNotes.trim() || undefined,
              }
            : { scheduledDate: scheduledDate || null }),
        })
        // Given to her caretaker: a task for this plan, due on its date.
        if (owner && givenTo && !record.completed) {
          await taskApi.create({
            title: record.name,
            description: '',
            category: 'vaccination',
            sowId: record.sowId,
            dueDate: record.scheduledDate ?? getTodayString(),
            dueTime: '09:00',
            assignedTo: givenTo.id,
            action: VACCINATION_RECORD_ACTION,
            vaccinationRecordId: record.id,
          })
        }
        toast.success(t('recordUpdatedSuccess'))
        props.onSaved(record)
      }
      props.onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setSubmitting(false)
    }
  }

  const slotRangeText = slotRange
    ? slotRange.minDate === slotRange.maxDate
      ? formatDate(slotRange.minDate)
      : `${formatDate(slotRange.minDate)} – ${formatDate(slotRange.maxDate)}`
    : null
  const slotDescription =
    props.mode === 'create' && isSlot
      ? t('vaxModalSlotContext', {
          sow: props.sowLabel,
          timing: props.timingLabel ?? '',
          date: props.awaitingFarrowing
            ? props.timingKey === 'farrowing'
              ? t('vaxOnFarrowingDay')
              : t('vaxDateAfterFarrowing')
            : (slotRangeText ?? formatDate(props.scheduledDate ?? null)),
        })
      : undefined

  return (
    <Modal
      open
      onClose={props.onClose}
      title={
        owner && existing
          ? t('editItemTitle', { name: existing.name })
          : t(isEdit ? 'editVaxRecordTitle' : recordGiven ? 'careRecordGivenTitle' : 'addVaxRecordTitle')
      }
      description={slotDescription}
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        {/* From my Tasks page: the sow (fixed), then who will do it — the
            same start as Edit Health Assessment Task. */}
        {owner && existing && (
          <>
            <div>
              <p className="mb-1 text-sm font-medium text-neutral-700">{t('taskSowLabel')}</p>
              <p data-testid="plan-edit-sow" className="text-sm font-semibold text-neutral-900">
                {owner.sowLabel}
              </p>
            </div>
            {!existing.completed && (
              <div data-testid="plan-edit-who">
                <WhoPicker
                  caretakers={ownerCaretakers.map((c) => ({ id: c.id, name: c.name }))}
                  value={who}
                  onChange={setWho}
                />
                {givenTo && (
                  <p className="mt-1.5 text-xs text-emerald-700">{t('planGiveNote', { name: givenTo.name })}</p>
                )}
              </div>
            )}
          </>
        )}
        {/* 1. Name */}
        <TextField
          label={
            <>
              {t('recordNameLabel')} <span className="text-red-500">*</span>
            </>
          }
          required
          error={nameError}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setNameError(undefined)
          }}
          placeholder={t(recordGiven ? 'careGivenNamePlaceholder' : 'recordNamePlaceholder')}
          autoFocus
        />

        {/* This slot's recommendations — tap to fill the name and category. */}
        {props.mode === 'create' && props.timingKey && !props.recordGiven && slotRecs.length > 0 && (
          <div data-testid="slot-recommendations">
            <p className="mb-1.5 text-xs font-medium text-neutral-500">{t('recommendedForSlot')}</p>
            <div className="flex flex-wrap gap-2">
              {slotRecs.map((item) => {
                const planned = plannedLower.includes(item.name.toLowerCase())
                const chosen = name.trim().toLowerCase() === item.name.toLowerCase()
                return (
                  <button
                    key={item.name}
                    type="button"
                    data-testid={`slot-rec-${item.name}`}
                    disabled={planned}
                    onClick={() => {
                      setName(item.name)
                      setNameError(undefined)
                      setCategory(item.category)
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      chosen
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {item.name}
                    {planned && <span className="ml-1 text-neutral-400">· {t('alreadyPlannedChip')}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* 2. Category (not in Record Care Given — always Medication there) */}
        {!recordGiven && (
        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('categoryLabel')}</span>
          <div className="flex gap-2">
            {CATEGORY_ORDER.map((c) => {
              const cfg = CATEGORY_STYLES[c]
              const selected = category === c
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  <cfg.Icon className="size-3.5" />
                  {t(cfg.labelKey)}
                </button>
              )
            })}
          </div>
        </div>
        )}

        {/* 3. Scheduled Date — a timeline-linked record whose slot has no
            dynamic sub-range (a piglet slot, or editing an already-saved
            linked record) shows a fully fixed, read-only date — matches
            the Figma prototype's AddTimelineModal, extended to Edit per
            explicit instruction: moving a linked record to another slot
            means delete + recreate, not an in-place edit. */}
        {awaitingFarrowing && (
          <div data-testid="vax-date-after-farrowing">
            <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('scheduledDateLabel')}</span>
            <div className="flex items-center gap-2.5 rounded-xl border border-pink-100 bg-pink-50 px-4 py-3">
              <Lock className="size-4 flex-shrink-0 text-pink-400" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-neutral-700">{timelineLabel}</div>
                <div className="text-xs text-pink-700">
                  {afterFarrowingDay === 0
                    ? t('vaxOnFarrowingDayNote', { date: formatDate(props.cycleAnchor ?? null) })
                    : t('vaxDateAfterFarrowingNote', { day: afterFarrowingDay ?? '' })}
                </div>
              </div>
            </div>
          </div>
        )}

        {!awaitingFarrowing &&
          ((!isEdit && isTimelineLinked && !slotRange) || (isEdit && !existing?.completed && isTimelineLinked)) && (
          <div>
            <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('scheduledDateLabel')}</span>
            <div className="flex items-center gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
              <Lock className="size-4 flex-shrink-0 text-neutral-400" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-neutral-700">{timelineLabel}</div>
                <div className="text-xs text-neutral-500">{formatDate(timelineDate)}</div>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-neutral-400">{t('vaxTimelineLinkedDateNote')}</p>
          </div>
        )}

        {/* A sow-type slot creation on a cycle-linked sow: still tied to
            that slot (its `timingKey` is sent as-is on submit), but free to
            pick any date within the slot's own dynamically-computed
            sub-range rather than a single fixed day. */}
        {!isEdit && isSlot && slotRange && !planningClosed && (
          <div>
            <DateField
              label={t('scheduledDateLabel')}
              value={scheduledDate}
              onChange={(d) => {
                setScheduledDate(d)
                setDateError(undefined)
              }}
              minDate={planMinDate}
              maxDate={slotRange.maxDate}
              error={dateError}
            />
            <p className="mt-1.5 text-[11px] text-neutral-400">
              {t('vaxDateRangeHelper', { min: formatShortDate(planMinDate), max: formatShortDate(slotRange.maxDate) })}
            </p>
          </div>
        )}

        {/* A true custom record (no timeline slot at all) keeps a normal,
            freely editable date field — only reachable today via a
            no-cycle sow's "Add Record"/Edit, which never has a cycle to
            constrain against. */}
        {((!isEdit && !isTimelineLinked && !recordGiven) || (isEdit && !existing?.completed && !isTimelineLinked)) && (
          <DateField
            label={t('scheduledDateLabel')}
            value={scheduledDate}
            onChange={(d) => {
              setScheduledDate(d)
              setDateError(undefined)
            }}
            minDate={isEdit && existing?.scheduledDate && existing.scheduledDate < today ? existing.scheduledDate : today}
            error={dateError}
          />
        )}

        {/* 4. Status (create-only — editing an existing record's completion
            state happens via Mark Done/Undo on its card, not here). */}
        {!isEdit && !recordGiven && (
          <div>
            <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('vaxStatusLabel')}</span>
            <div className="flex gap-2">
              <button
                type="button"
                data-testid="vax-status-planned"
                disabled={planningClosed}
                onClick={() => setStatus('planned')}
                className={`flex-1 rounded-xl border py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  effectiveStatus === 'planned'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50'
                }`}
              >
                {t('vaxStatusPlanned')}
              </button>
              <button
                type="button"
                disabled={scheduledInFuture}
                onClick={() => setStatus('completed')}
                className={`flex-1 rounded-xl border py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  effectiveStatus === 'completed'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50'
                }`}
              >
                {t('vaxStatusCompleted')}
              </button>
            </div>
            {scheduledInFuture && (
              <p className="mt-1.5 text-[11px] text-neutral-500">
                {t(awaitingFarrowing ? 'vaxDoneAfterFarrowingLabel' : 'vaxCannotCompleteBeforeScheduledNote')}
              </p>
            )}
            {planningClosed && (
              <p data-testid="vax-planning-closed" className="mt-1.5 text-[11px] text-amber-700">
                {t('vaxPlanningClosedNote')}
              </p>
            )}
          </div>
        )}

        {/* 5-8. Completion Details — only when Completed, and visually
            secondary (a plain top-border separator, not its own card) so it
            reads as supplementary info rather than a form of its own. */}
        {showCompletionFields && (
          <div className="space-y-3 border-t border-neutral-100 pt-3">
            <p className="text-xs font-medium text-neutral-500">{t('completionDetailsLabel')}</p>
            <div>
              <DateField
                label={t('vaxCompletedDateLabel')}
                value={completedDate}
                onChange={setCompletedDate}
                minDate={completedMin ?? undefined}
                maxDate={getTodayString()}
              />
              {completedMin && (
                <p data-testid="vax-completed-range" className="mt-1.5 text-[11px] text-neutral-400">
                  {t('vaxDateRangeHelper', { min: formatShortDate(completedMin), max: formatShortDate(getTodayString()) })}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-500">{t('vaxCompletedByLabel')}</span>
              <span className="font-medium text-neutral-700">{t('vaxCompletedByValue')}</span>
            </div>
            {/* Record Care Given: one notes box (what was given and why). */}
            <TextArea
              label={recordGiven ? t('careGivenNotesLabel') : t('vaxCompletionNotesLabel')}
              rows={2}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              placeholder={recordGiven ? t('careGivenNotesPlaceholder') : undefined}
            />
          </div>
        )}

        {/* 9. Notes — instructions for planned care (not when it was already given) */}
        {!recordGiven && (
          <TextArea
            label={t('notesLabel')}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('recordNotesPlaceholder')}
          />
        )}

        {/* 10. Save */}
        <ModalFooter>
          <StillNeeded items={name.trim() ? [] : [t('recordNameLabel')]} tried={Boolean(nameError)} />
          <Button type="submit" fullWidth size="lg" loading={submitting}>
            {t('save')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
