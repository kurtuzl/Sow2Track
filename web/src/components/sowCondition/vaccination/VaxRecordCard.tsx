import { useState } from 'react'
import { Check, CheckCircle2, ChevronDown, Lock, Pencil, RotateCcw, Trash2, User, UserMinus, UserPlus } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDate, getTodayString } from '../../../lib/dates'
import { isFarrowingDayKey, isPenPrep, isWeaningPlan, vaxRecordStatus, vaxStatusLabel, type VaxStatusKind } from '../../../lib/vaccinationTimeline'
import type { VaccinationRecord } from '../../../lib/types'
import { CATEGORY_STYLES } from './categoryStyles'
import { addedByLabelOf } from '../../../lib/careSummary'
import { NOT_NEEDED_STATUS_KEY } from '../../../lib/notNeeded'

interface Props {
  record: VaccinationRecord
  busy: boolean
  onComplete: () => void
  onUndo: () => void
  onEdit: () => void
  onDelete: () => void
  /** View-only (sow not in gestation/lactating, or a past cycle): no Mark
   *  Done / Undo / Edit / Delete — the server refuses them too. */
  readOnly?: boolean
  /** Earliest date Mark Done is allowed (the timing window's start); before
   *  it the button is disabled with "Can be done from {date}". */
  completableFrom?: string | null
  /** An After Farrowing record planned during gestation: no date yet, and
   *  it can't be marked done until she farrows. */
  awaitingFarrowing?: boolean
  /** A before-farrowing plan she never reached (the cycle has farrowed). */
  missed?: boolean
  /** Not done and its cycle has ended: shown grey ("Not done · cycle
   *  ended"), with "Record as done" for care that was given but never ticked. */
  ended?: boolean
  /** Flushing once she's bred again: "Not needed · already bred", view only. */
  notNeeded?: boolean
  onRecordDone?: () => void
  /** Opens Create Task for this plan (a dated, open plan with no task yet). */
  onAssign?: () => void
  /** Why it can't be assigned yet (e.g. the sow has no caretaker) — shown
   *  under a greyed-out Assign, instead of an error after clicking. */
  assignBlockedReason?: string
  /** Removes the caretaker's (open) task for this plan; the plan stays. */
  onUnassign?: () => void
}

// Planned-card urgency → compact tone tokens, same restrained-palette rule
// as everywhere else in Sow2Track: neutral by default, red/amber only once
// something is actually overdue/due-soon.
// Shared status kind → this card's tone.
const STATUS_TONE: Record<VaxStatusKind, 'overdue' | 'dueSoon' | 'planned' | 'waiting'> = {
  done: 'planned',
  missed: 'planned',
  waiting: 'waiting',
  overdue: 'overdue',
  today: 'dueSoon',
  dueSoon: 'dueSoon',
  planned: 'planned',
}

const PLANNED_STYLES: Record<'overdue' | 'dueSoon' | 'planned' | 'waiting', { card: string; cardOpen: string; label: string }> = {
  overdue: {
    card: 'border-red-200 bg-red-50 hover:border-red-400 hover:shadow-sm',
    cardOpen: 'border-red-400 bg-red-50 shadow-md',
    label: 'text-red-600',
  },
  dueSoon: {
    card: 'border-amber-200 bg-amber-50 hover:border-amber-400 hover:shadow-sm',
    cardOpen: 'border-amber-400 bg-amber-50 shadow-md',
    label: 'text-amber-700',
  },
  planned: {
    card: 'border-neutral-200 bg-white hover:border-neutral-400 hover:shadow-sm',
    cardOpen: 'border-neutral-300 bg-white shadow-md',
    label: 'text-neutral-400',
  },
  // Its date comes from the actual farrowing day.
  waiting: {
    card: 'border-pink-200 bg-pink-50/60 hover:border-pink-300 hover:shadow-sm',
    cardOpen: 'border-pink-300 bg-pink-50/60 shadow-md',
    label: 'text-pink-700',
  },
}

/** Compact, expandable card for one vaccination/medication/practice record —
 *  ported from the Figma prototype's `PracticeCard`, including its two
 *  genuinely different layouts: a planned card leads with category, a
 *  completed card leads with a checkmark + name and shows its completion
 *  date/by-whom immediately, never hidden behind expansion. */
export function VaxRecordCard({
  record,
  busy,
  onComplete,
  onUndo,
  onEdit,
  onDelete,
  readOnly: readOnlyProp = false,
  notNeeded = false,
  completableFrom = null,
  awaitingFarrowing = false,
  missed = false,
  ended = false,
  onRecordDone,
  onAssign,
  assignBlockedReason,
  onUnassign,
}: Props) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const cat = CATEGORY_STYLES[record.category]
  const today = getTodayString()
  // Not needed any more (pregnancy lost, sow died…): history, view only.
  const notNeededReason = !record.completed ? (record.notNeededReason ?? null) : null
  const readOnly = readOnlyProp || (notNeeded && !record.completed) || notNeededReason !== null

  function toggle() {
    setOpen((v) => !v)
  }

  // The one shared status (same as the Calendar and the sow card).
  const status = vaxRecordStatus(record, {
    today,
    completableFrom,
    awaitingFarrowing,
    missed,
    ended: ended && !record.completed,
    notNeeded: (notNeeded || notNeededReason !== null) && !record.completed,
  })
  const notYetCompletable = !record.completed && status.blockedReason !== null
  // Planned automatically — the pen cleaning / pen move (part of every
  // pregnancy, done by whoever farrows her) and Weaning (part of every
  // litter): never edited or deleted.
  const penPrep = isPenPrep(record)
  const weaning = isWeaningPlan(record)
  const locked = penPrep || weaning
  // A dated, open plan with no task yet can be handed to the sow's caretaker
  // (not the pen plans — whoever farrows her does them).
  const canAssign =
    Boolean(onAssign) &&
    !penPrep &&
    !readOnly &&
    !record.completed &&
    !record.task &&
    Boolean(record.scheduledDate) &&
    !awaitingFarrowing
  // Who planned it: you, or which caretaker.
  const addedBy = addedByLabelOf(record)
  const addedByLine = (
    <div data-testid="vax-record-added-by" className="mt-1 truncate text-[10px] text-neutral-500">
      {t(addedBy.key, addedBy.values)}
    </div>
  )
  const assignedLine = record.task && !record.task.completed && (
    <div data-testid="vax-record-assigned" className="mt-1 flex items-start gap-1 text-[10px] font-medium text-teal-700">
      <User className="mt-px size-3 flex-shrink-0" />
      <span className="min-w-0 break-words">
        {t('vaxRecordAssignedTo', {
          name: record.task.assigneeName ?? t('caretakerRoleWord'),
          date: formatDate(record.task.dueDate),
        })}
      </span>
    </div>
  )

  const canRecordDone = ended && !record.completed && Boolean(onRecordDone)
  const details = open && readOnly && (record.notes || (record.completed && record.completionNotes) || canRecordDone) && (
    <div
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      role="presentation"
      className={`mt-3 space-y-2 border-t pt-3 ${record.completed ? 'border-emerald-200' : 'border-neutral-200'}`}
    >
      {record.notes && <p className="text-xs leading-relaxed text-neutral-600">{record.notes}</p>}
      {record.completed && record.completionNotes && (
        <p className="text-xs leading-relaxed text-neutral-500">{record.completionNotes}</p>
      )}
      {canRecordDone && (
        <button
          type="button"
          data-testid="vax-record-done"
          onClick={onRecordDone}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Check className="size-3.5" />
          {t('vaxRecordAsDone')}
        </button>
      )}
    </div>
  )

  const actions = readOnly ? details : open && (
    <div
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      role="presentation"
      className={`mt-3 space-y-2 border-t pt-3 ${record.completed ? 'border-emerald-200' : 'border-neutral-200'}`}
    >
      {record.notes && <p className="text-xs leading-relaxed text-neutral-600">{record.notes}</p>}
      {record.completed && record.completionNotes && (
        <p className="text-xs leading-relaxed text-neutral-500">{record.completionNotes}</p>
      )}

      {record.completed ? (
        <button
          type="button"
          onClick={onUndo}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="size-3.5" />
          {t('undoCompletion')}
        </button>
      ) : (
        <button
          type="button"
          onClick={onComplete}
          disabled={busy || notYetCompletable}
          data-testid="vax-mark-done"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
        >
          <Check className="size-3.5" />
          {status.blockedReason ? t(status.blockedReason.key, status.blockedReason.values) : t('markDone')}
        </button>
      )}

      {/* Same place as "Assign to caretaker": the caretaker's open task can
          be taken back (asks first; the plan stays). */}
      {onUnassign && !readOnly && record.task && !record.task.completed && (
        <button
          type="button"
          data-testid="vax-unassign"
          onClick={onUnassign}
          disabled={busy}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white py-2 text-xs font-semibold text-neutral-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserMinus className="size-3" />
          {t('vaxUnassignName', { name: record.task.assigneeName ?? t('caretakerRoleWord') })}
        </button>
      )}

      {canAssign && (
        <button
          type="button"
          data-testid="vax-assign-to-caretaker"
          onClick={onAssign}
          disabled={busy || Boolean(assignBlockedReason)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 py-2 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserPlus className="size-3" />
          {t('vaxAssignToCaretaker')}
        </button>
      )}
      {canAssign && assignBlockedReason && (
        <p data-testid="vax-assign-blocked" className="text-center text-[11px] text-neutral-500">
          {assignBlockedReason}
        </p>
      )}

      {locked ? (
        <p data-testid="vax-record-locked" className="flex items-start justify-center gap-1.5 text-center text-[11px] text-neutral-500">
          <Lock className="mt-px size-3 flex-shrink-0" aria-hidden="true" />
          {t(weaning ? 'weaningLocked' : 'penPrepLocked')}
        </p>
      ) : (
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onEdit}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-2 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Pencil className="size-3" />
          {t('edit')}
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-500 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Trash2 className="size-3" />
          {t('delete')}
        </button>
      </div>
      )}
    </div>
  )

  if (record.completed) {
    return (
      <div
        data-record-id={record.id}
        role="button"
        tabIndex={0}
        onClick={toggle}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggle()}
        className={`cursor-pointer select-none rounded-2xl border p-3 transition-all ${
          open
            ? 'border-emerald-400 bg-emerald-50 shadow-md'
            : 'border-emerald-200 bg-emerald-50 hover:border-emerald-400 hover:shadow-sm'
        }`}
      >
        <div className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 size-4 flex-shrink-0 text-emerald-500" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold leading-snug text-neutral-800">{record.name}</div>
            <div className="mt-1 flex items-center gap-1">
              <cat.Icon className="size-3 text-neutral-500" />
              <span className="text-[10px] font-semibold text-neutral-500">{t(cat.labelKey)}</span>
            </div>
            {/* Completion info — always visible, never hidden behind
                expansion (matches Figma's completed PracticeCard exactly). */}
            {record.completedDate && (
              <div className="mt-1 text-[11px] font-medium text-neutral-500">{formatDate(record.completedDate)}</div>
            )}
            {record.completedBy && (
              <div className="mt-0.5 truncate text-[10px] text-neutral-400">{record.completedBy}</div>
            )}
          </div>
          <ChevronDown
            className={`mt-0.5 size-3.5 flex-shrink-0 text-emerald-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
        {actions}
      </div>
    )
  }

  const tone = PLANNED_STYLES[STATUS_TONE[status.kind]]
  const statusText = notNeededReason ? t(NOT_NEEDED_STATUS_KEY[notNeededReason]) : vaxStatusLabel(status, t)
  const canDoEarly = status.canDoEarly

  return (
    <div
      data-record-id={record.id}
      role="button"
      tabIndex={0}
      onClick={toggle}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggle()}
      className={`cursor-pointer select-none rounded-2xl border p-3 transition-all ${open ? tone.cardOpen : tone.card}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <cat.Icon className="size-3 text-neutral-500" />
          <span className="text-[10px] font-bold text-neutral-500">{t(cat.labelKey)}</span>
        </div>
        <ChevronDown
          className={`size-3.5 flex-shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </div>
      <div className="mt-1.5 truncate text-xs font-bold leading-snug text-neutral-800">{record.name}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className={`text-[11px] font-semibold ${tone.label}`}>{statusText}</span>
        {canDoEarly && (
          <span
            data-testid="vax-can-do-early"
            className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
          >
            {completableFrom ? t('vaxCanDoEarlySince', { date: formatDate(completableFrom) }) : t('vaxCanDoEarly')}
          </span>
        )}
      </div>
      {notNeededReason && record.scheduledDate && (
        <div data-testid="vax-record-was-planned" className="mt-1 text-[10px] text-neutral-500">
          {t('vaxWasPlanned', { date: formatDate(record.scheduledDate) })}
        </div>
      )}
      {awaitingFarrowing && !record.completed && isFarrowingDayKey(record.type, record.timingKey) && (
        <div data-testid="vax-farrowing-form-hint" className="mt-1 text-[10px] font-medium text-pink-700">
          {t('farrowingDayFormHint')}
        </div>
      )}
      {assignedLine}
      {addedByLine}
      {actions}
    </div>
  )
}
