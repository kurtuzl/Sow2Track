import { useState } from 'react'
import { Check, CheckCircle2, ChevronDown, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDate, getTodayString } from '../../../lib/dates'
import { daysBetween, recordUrgency } from '../../../lib/vaccinationTimeline'
import type { VaccinationRecord } from '../../../lib/types'
import { CATEGORY_STYLES } from './categoryStyles'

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
}

// Planned-card urgency → compact tone tokens, same restrained-palette rule
// as everywhere else in Sow2Track: neutral by default, red/amber only once
// something is actually overdue/due-soon.
const PLANNED_STYLES: Record<'overdue' | 'dueSoon' | 'planned', { card: string; cardOpen: string; label: string }> = {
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
  readOnly = false,
  completableFrom = null,
  awaitingFarrowing = false,
}: Props) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const cat = CATEGORY_STYLES[record.category]
  const today = getTodayString()

  function toggle() {
    setOpen((v) => !v)
  }

  const notYetCompletable =
    !record.completed && (awaitingFarrowing || (completableFrom !== null && completableFrom > today))

  const details = open && readOnly && (record.notes || (record.completed && record.completionNotes)) && (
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
          {awaitingFarrowing
            ? t('vaxDoneAfterFarrowingLabel')
            : notYetCompletable
              ? t('vaxCompletableFromLabel', { date: formatDate(completableFrom) })
              : t('markDone')}
        </button>
      )}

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
    </div>
  )

  if (record.completed) {
    return (
      <div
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

  const urgency = recordUrgency(record, today)
  const tone = PLANNED_STYLES[urgency === 'completed' ? 'planned' : urgency]
  const daysUntil = record.scheduledDate ? daysBetween(today, record.scheduledDate) : null
  const statusText = awaitingFarrowing
    ? t('vaxDateAfterFarrowing')
    : daysUntil === null
      ? t('vaxPlannedStatus')
      : daysUntil < 0
        ? t('vaxOverdueDaysLabel', { n: -daysUntil })
        : daysUntil === 0
          ? t('vaxTodayExclaim')
          : daysUntil <= 3
            ? t('vaxDueInDaysLabel', { n: daysUntil })
            : t('vaxPlannedStatus')

  return (
    <div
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
      <div className={`mt-1 text-[11px] font-semibold ${tone.label}`}>{statusText}</div>
      {actions}
    </div>
  )
}
