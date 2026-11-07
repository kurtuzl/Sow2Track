import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDate, getTodayString } from '../../../lib/dates'
import {
  addDaysToDate,
  completableFromOf,
  daysBetween,
  findTodayColKey,
  groupColsByPhase,
  PHASE_LABEL_KEYS,
  timelineWords,
  type TimelineCol,
} from '../../../lib/vaccinationTimeline'
import type { VaccinationRecord } from '../../../lib/types'
import { farrowingDaySuggestions } from '../../../lib/vaccinationRecommendations'
import { VaxRecordCard } from './VaxRecordCard'

const COL_W = 184

// Pale, restrained phase-band tints — structural section dividers, not
// "category" colors (Sow2Track's "no blue/purple category colors" rule is
// about vaccine/medication/practice badges, which stay neutral+icon-only;
// see categoryStyles.ts).
const PHASE_BAND_STYLES: Record<string, { bg: string; text: string }> = {
  before: { bg: 'bg-blue-50', text: 'text-blue-700' },
  farrowing: { bg: 'bg-amber-50', text: 'text-amber-700' },
  after: { bg: 'bg-teal-50', text: 'text-teal-700' },
  birth: { bg: 'bg-pink-50', text: 'text-pink-700' },
  early: { bg: 'bg-orange-50', text: 'text-orange-700' },
  mid: { bg: 'bg-sky-50', text: 'text-sky-700' },
  late: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
}

interface Props {
  cols: TimelineCol[]
  /** The date every column's offsetDays is measured against — the
   *  breeding's (expected or actual) farrowing date for a sow timeline, or
   *  the litter's farrowing date for a piglet timeline. */
  refDate: string
  records: VaccinationRecord[]
  busyId: string | null
  /** True while viewing a completed (history) cycle — hides every per-column
   *  "+ Add" affordance but keeps Mark Done/Undo/Edit/Delete available on
   *  existing records, matching the Figma prototype exactly. */
  readOnly?: boolean
  /** Rendered above the legend, inside the same card (tabs, Recommended). */
  header?: ReactNode
  /** Drop the card's own border/shadow when nested inside another card. */
  bare?: boolean
  /** After Farrowing planned during gestation: no column dates yet (they
   *  come from the actual farrowing day), no Today marker, and records
   *  can't be marked done until she farrows. */
  awaitingFarrowing?: boolean
  /** Only these columns wait for the actual farrowing day (e.g. the
   *  Farrowing Day column in the gestation timeline). */
  awaitingKeys?: string[]
  /** This cycle has farrowed: open before-farrowing records are "Missed". */
  farrowedCycle?: boolean
  /** View-only cycle that has ended: open plans show "Not done · cycle
   *  ended" with "Record as done". */
  ended?: boolean
  /** Flushing once she's bred again: shown "Not needed · already bred". */
  notNeededOf?: (record: VaccinationRecord) => boolean
  /** Columns that can't be added to (Flushing, once she's bred again). */
  noAddKeys?: string[]
  onRecordDone?: (record: VaccinationRecord) => void
  onAddToCol: (timingKey: string, scheduledDate: string, timingLabel: string) => void
  onComplete: (record: VaccinationRecord) => void
  onUndo: (record: VaccinationRecord) => void
  onEdit: (record: VaccinationRecord) => void
  onDelete: (id: string) => void
  /** "Assign to caretaker" on a plan (opens Create Task for it). */
  onAssign?: (record: VaccinationRecord) => void
  /** Why a plan can't be assigned yet (shown on the card), or undefined. */
  assignBlockedReasonOf?: (record: VaccinationRecord) => string | undefined
  /** "Unassign" a plan's caretaker task (the plan stays). */
  onUnassign?: (record: VaccinationRecord) => void
}

/** The actual Before/Farrowing/After (or Birth/Early/Mid/Late) horizontal
 *  timeline grid — ported from the Figma prototype's `VaxTimeline` (fixed
 *  date columns, phase header band, Today indicator + auto-scroll, legend,
 *  per-column "+ Add") instead of the simplified vertical phase buckets
 *  used in the previous pass. Every record here is timeline-linked — a
 *  cycle-linked sow/piglet has no "Other Records"/"Add Custom" affordance.
 *  Shows ONLY actual saved records — Recommended Schedule suggestions live
 *  entirely in their own section above this component (VaccinationTab's
 *  banner + RecommendedScheduleModal), never inside the timeline grid, so
 *  the two never visually blend together. */
export function VaxTimeline({
  cols,
  refDate,
  records,
  busyId,
  readOnly,
  header,
  bare,
  awaitingFarrowing = false,
  awaitingKeys,
  farrowedCycle = false,
  ended = false,
  notNeededOf,
  noAddKeys,
  onRecordDone,
  onAddToCol,
  onComplete,
  onUndo,
  onEdit,
  onDelete,
  onAssign,
  assignBlockedReasonOf,
  onUnassign,
}: Props) {
  const { t, language } = useLanguage()
  const scrollRef = useRef<HTMLDivElement>(null)
  const today = getTodayString()
  const awaits = (key: string) => awaitingFarrowing || Boolean(awaitingKeys?.includes(key))
  // No "Today" marker on a column whose date isn't known yet.
  const rawTodayKey = useMemo(() => findTodayColKey(cols, refDate, today), [cols, refDate, today])
  const todayKey = rawTodayKey && !awaits(rawTodayKey) ? rawTodayKey : null
  const phaseGroups = useMemo(() => groupColsByPhase(cols), [cols])

  const recordsByKey = useMemo(() => {
    const map: Record<string, VaccinationRecord[]> = {}
    for (const r of records) {
      const k = r.timingKey ?? '__none__'
      ;(map[k] ??= []).push(r)
    }
    return map
  }, [records])

  // Auto-scroll to the Today column on mount / whenever the cycle changes.
  useEffect(() => {
    const idx = cols.findIndex((c) => c.key === todayKey)
    if (scrollRef.current && idx >= 0) {
      scrollRef.current.scrollLeft = Math.max(0, idx * COL_W - 160)
    }
  }, [cols, todayKey])

  // Minimum width; columns grow (equally) to fill wider cards.
  const totalW = cols.length * COL_W

  return (
    <div
      className={
        bare ? 'overflow-hidden bg-white' : 'overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm'
      }
    >
      {header}
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-neutral-100 bg-neutral-50/80 px-5 py-3">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
          {t('vaxLegendLabel')}
        </span>
        <div className="flex items-center gap-2">
          <span className="block size-3 rounded border border-amber-300 bg-amber-100" />
          <span className="text-xs text-neutral-600">{t('vaxDueSoonStatus')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="block size-3 rounded border border-red-300 bg-red-100" />
          <span className="text-xs text-neutral-600">{t('vaxOverdueStatus')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="block size-3 rounded border border-emerald-300 bg-emerald-100" />
          <span className="text-xs text-neutral-600">{t('vaxCompletedStatus')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="block size-3 rounded bg-emerald-50 ring-2 ring-emerald-500" />
          <span className="text-xs text-neutral-600">{t('vaxTodayLegendLabel')}</span>
        </div>
        <span className="ml-auto text-[11px] italic text-neutral-400">{t('vaxClickCardHint')}</span>
      </div>

      <div
        ref={scrollRef}
        className="overflow-x-auto [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-neutral-100 [&::-webkit-scrollbar]:h-2"
      >
        <div style={{ minWidth: `${totalW}px` }}>
          {/* Phase header band — spans runs of same-phase columns. */}
          <div className="flex border-b border-neutral-200">
            {phaseGroups.map((g, i) => {
              const band = PHASE_BAND_STYLES[g.phase]
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center border-r border-neutral-200 py-3 last:border-r-0 ${band.bg}`}
                  style={{ flex: `${g.count} 0 ${g.count * COL_W}px`, minWidth: 0 }}
                >
                  <span className={`text-[11px] font-bold uppercase tracking-[0.12em] ${band.text}`}>
                    {t(PHASE_LABEL_KEYS[g.phase])}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Column header row — label, sub-label, exact date, Today badge. */}
          <div className="flex border-b border-neutral-200">
            {cols.map((col) => {
              const colDate = addDaysToDate(refDate, col.offsetDays)
              const isToday = col.key === todayKey
              const colAwaits = awaits(col.key)
              const isPast = !colAwaits && daysBetween(today, colDate) < -3

              return (
                <div
                  key={col.key}
                  className={`relative border-r border-neutral-100 px-3 py-3 transition-colors last:border-r-0 ${
                    isToday
                      ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-400'
                      : isPast
                        ? 'bg-neutral-50'
                        : 'bg-white'
                  }`}
                  style={{ flex: `1 0 ${COL_W}px`, minWidth: 0 }}
                >
                  {isToday && (
                    <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-full">
                      <div className="whitespace-nowrap rounded-t-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white">
                        ▼ {t('vaxTodayBadge')}
                      </div>
                    </div>
                  )}
                  <div
                    className={`text-center text-sm font-bold ${
                      isToday ? 'text-emerald-800' : isPast ? 'text-neutral-400' : 'text-neutral-700'
                    }`}
                  >
                    {timelineWords(col.label, language)}
                  </div>
                  {col.subLabel && (
                    <div
                      className={`mt-0.5 text-center text-[11px] ${
                        isToday ? 'font-semibold text-emerald-600' : 'text-neutral-400'
                      }`}
                    >
                      {timelineWords(col.subLabel, language)}
                    </div>
                  )}
                  <div
                    className={`mt-1 text-center text-xs font-medium ${
                      isToday ? 'font-bold text-emerald-700' : isPast ? 'text-neutral-400' : 'text-neutral-500'
                    }`}
                  >
                    {colAwaits
                      ? col.offsetDays === 0
                        ? t('vaxWhenSheFarrows')
                        : t('vaxDateAfterFarrowing')
                      : formatDate(colDate)}
                    {colAwaits && col.offsetDays === 0 && (
                      <span className="mt-0.5 block text-[10px] font-medium text-amber-700">
                        {daysBetween(colDate, today) > 0
                          ? t('vaxExpectedOverdueLabel', {
                              date: formatDate(colDate),
                              n: daysBetween(colDate, today),
                            })
                          : t('vaxExpectedDateLabel', { date: formatDate(colDate) })}
                      </span>
                    )}
                  </div>
                  {isToday && (
                    <div className="mt-1.5 flex justify-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <span className="size-1.5 animate-pulse rounded-full bg-white" />
                        {t('vaxCurrentBadge')}
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Content row — each column's own records + its own "+ Add". */}
          <div className="flex items-stretch">
            {cols.map((col) => {
              const colDate = addDaysToDate(refDate, col.offsetDays)
              const colLabel = `${timelineWords(col.label, language)} ${timelineWords(col.subLabel, language)}`.trim()
              const isToday = col.key === todayKey
              const colAwaits = awaits(col.key)
              const isPast = !colAwaits && daysBetween(today, colDate) < -3
              const colRecords = recordsByKey[col.key] ?? []

              return (
                <div
                  key={col.key}
                  className={`flex flex-col gap-2 border-r border-neutral-100 px-3 py-3 last:border-r-0 ${
                    isToday ? 'bg-emerald-50/40' : isPast ? 'bg-neutral-50/60' : 'bg-white'
                  }`}
                  // minWidth 0: a long line wraps inside the card instead of
                  // stretching this column past its date header above.
                  style={{ flex: `1 0 ${COL_W}px`, minWidth: 0, minHeight: '200px' }}
                >
                  {colRecords.map((r) => (
                    <VaxRecordCard
                      key={r.id}
                      record={r}
                      busy={busyId === r.id}
                      readOnly={readOnly}
                      completableFrom={completableFromOf(r, refDate)}
                      awaitingFarrowing={colAwaits && !r.completed}
                      missed={farrowedCycle && col.phase === 'before' && !r.completed}
                      ended={ended}
                      notNeeded={notNeededOf?.(r) ?? false}
                      onRecordDone={onRecordDone ? () => onRecordDone(r) : undefined}
                      onComplete={() => onComplete(r)}
                      onUndo={() => onUndo(r)}
                      onEdit={() => onEdit(r)}
                      onDelete={() => onDelete(r.id)}
                      onAssign={onAssign ? () => onAssign(r) : undefined}
                      assignBlockedReason={assignBlockedReasonOf?.(r)}
                      onUnassign={onUnassign ? () => onUnassign(r) : undefined}
                    />
                  ))}
                  {/* An empty Farrowing Day column: before she farrows, what
                      the Farrowing Result form will ask; after, that nothing
                      was given. A light note, not a card. */}
                  {col.key === 'farrowing' && colRecords.length === 0 && !ended && colAwaits && (
                    <div
                      data-testid="vax-farrowing-asked"
                      className="rounded-xl border border-dashed border-neutral-200 px-3 py-2 text-[11px] leading-snug text-neutral-400"
                    >
                      {t('vaxFarrowingAskedNote')}
                      <span className="block font-medium text-neutral-500">
                        {farrowingDaySuggestions([]).map((s) => s.name).join(', ')}
                      </span>
                    </div>
                  )}
                  {col.key === 'farrowing' && colRecords.length === 0 && !ended && farrowedCycle && (
                    <p data-testid="vax-farrowing-nothing" className="text-center text-[11px] text-neutral-400">
                      {t('vaxFarrowingNothingGiven')}
                    </p>
                  )}
                  {!readOnly && !noAddKeys?.includes(col.key) && (
                    <button
                      type="button"
                      onClick={() => onAddToCol(col.key, colAwaits ? '' : colDate, colLabel)}
                      className="mt-auto flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-neutral-300 py-2 text-xs font-semibold text-neutral-400 transition-all hover:border-emerald-400 hover:bg-emerald-50/60 hover:text-emerald-600"
                    >
                      <Plus className="size-3.5" />
                      {t('vaxAddShort')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
