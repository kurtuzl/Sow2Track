import { useEffect, useMemo, useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { formatDate, getTodayString } from '../../../lib/dates'
import {
  addDaysToDate,
  daysBetween,
  findTodayColKey,
  groupColsByPhase,
  type TimelineCol,
} from '../../../lib/vaccinationTimeline'
import type { TranslationKey } from '../../../lib/i18n/translations'
import type { VaccinationRecord } from '../../../lib/types'
import { CATEGORY_STYLES } from './categoryStyles'
import { VaxRecordCard } from './VaxRecordCard'

const COL_W = 184

// Phase band labels — the same keys used for the sow/piglet view's section
// headers before this restore; reused here as the timeline's own spanning
// header band, matching the Figma prototype's PHASE_CFG exactly.
const PHASE_LABEL_KEYS: Record<string, TranslationKey> = {
  before: 'beforeFarrowingPhase',
  farrowing: 'farrowingPhase',
  after: 'afterFarrowingPhase',
  birth: 'pigletBirthPhase',
  early: 'pigletEarlyPhase',
  mid: 'pigletMidPhase',
  late: 'pigletLaterPhase',
}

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
  /** True while viewing a completed (history) cycle — hides every "+ Add"
   *  affordance (including Add Custom) but keeps Mark Done/Undo/Edit/Delete
   *  available on existing records, matching the Figma prototype exactly. */
  readOnly?: boolean
  onAddToCol: (timingKey: string, scheduledDate: string, timingLabel: string) => void
  onComplete: (record: VaccinationRecord) => void
  onUndo: (record: VaccinationRecord) => void
  onEdit: (record: VaccinationRecord) => void
  onDelete: (id: string) => void
}

/** The actual Before/Farrowing/After (or Birth/Early/Mid/Late) horizontal
 *  timeline grid — ported from the Figma prototype's `VaxTimeline` (fixed
 *  date columns, phase header band, Today indicator + auto-scroll, legend,
 *  per-column "+ Add", an "Other Records" strip for untimed records, and an
 *  "Add Custom" footer) instead of the simplified vertical phase buckets
 *  used in the previous pass. */
export function VaxTimeline({
  cols,
  refDate,
  records,
  busyId,
  readOnly,
  onAddToCol,
  onComplete,
  onUndo,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useLanguage()
  const scrollRef = useRef<HTMLDivElement>(null)
  const today = getTodayString()
  const todayKey = useMemo(() => findTodayColKey(cols, refDate, today), [cols, refDate, today])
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

  const totalW = cols.length * COL_W
  const otherRecords = recordsByKey['__none__'] ?? []

  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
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
                  style={{ width: `${g.count * COL_W}px` }}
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
              const isPast = daysBetween(today, colDate) < -3

              return (
                <div
                  key={col.key}
                  className={`relative flex-shrink-0 border-r border-neutral-100 px-3 py-3 transition-colors last:border-r-0 ${
                    isToday
                      ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-400'
                      : isPast
                        ? 'bg-neutral-50'
                        : 'bg-white'
                  }`}
                  style={{ width: `${COL_W}px` }}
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
                    {col.label}
                  </div>
                  {col.subLabel && (
                    <div
                      className={`mt-0.5 text-center text-[11px] ${
                        isToday ? 'font-semibold text-emerald-600' : 'text-neutral-400'
                      }`}
                    >
                      {col.subLabel}
                    </div>
                  )}
                  <div
                    className={`mt-1 text-center text-xs font-medium ${
                      isToday ? 'font-bold text-emerald-700' : isPast ? 'text-neutral-400' : 'text-neutral-500'
                    }`}
                  >
                    {formatDate(colDate)}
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
              const colLabel = `${col.label} ${col.subLabel}`.trim()
              const isToday = col.key === todayKey
              const isPast = daysBetween(today, colDate) < -3
              const colRecords = recordsByKey[col.key] ?? []

              return (
                <div
                  key={col.key}
                  className={`flex flex-shrink-0 flex-col gap-2 border-r border-neutral-100 px-3 py-3 last:border-r-0 ${
                    isToday ? 'bg-emerald-50/40' : isPast ? 'bg-neutral-50/60' : 'bg-white'
                  }`}
                  style={{ width: `${COL_W}px`, minHeight: '200px' }}
                >
                  {colRecords.map((r) => (
                    <VaxRecordCard
                      key={r.id}
                      record={r}
                      busy={busyId === r.id}
                      onComplete={() => onComplete(r)}
                      onUndo={() => onUndo(r)}
                      onEdit={() => onEdit(r)}
                      onDelete={() => onDelete(r.id)}
                    />
                  ))}
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => onAddToCol(col.key, colDate, colLabel)}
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

      {/* Other Records — untimed (no timingKey) records, as compact chips. */}
      {otherRecords.length > 0 && (
        <div className="border-t border-neutral-100 px-5 py-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-400">
            {t('vaxOtherRecordsLabel')}
          </p>
          <div className="flex flex-wrap gap-2">
            {otherRecords.map((r) => {
              const cat = CATEGORY_STYLES[r.category]
              return (
                <div
                  key={r.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                    r.completed ? 'border-emerald-200 bg-emerald-50' : 'border-neutral-200 bg-white'
                  }`}
                >
                  <cat.Icon className={`size-4 ${r.completed ? 'text-emerald-500' : 'text-neutral-400'}`} />
                  <span className="font-semibold text-neutral-800">{r.name}</span>
                  {r.completed && r.completedDate && (
                    <span className="text-xs text-neutral-400">{formatDate(r.completedDate)}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(r.id)}
                    aria-label={t('delete')}
                    className="ml-1 text-neutral-300 hover:text-red-400"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Add custom practice outside the timeline. */}
      {!readOnly && (
        <div className="flex items-center justify-between border-t border-neutral-100 bg-neutral-50/60 px-5 py-3.5">
          <span className="text-sm text-neutral-500">{t('vaxCustomPracticeHint')}</span>
          <button
            type="button"
            onClick={() => onAddToCol('__none__', getTodayString(), 'Custom')}
            className="flex items-center gap-2 rounded-xl border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-white"
          >
            <Plus className="size-4" />
            {t('vaxAddCustomButton')}
          </button>
        </div>
      )}
    </div>
  )
}
