import { parseISODate, toISODate } from './dates'
import type { VaccinationRecord } from './types'
import type { TranslationKey } from './i18n/translations'

const MS_PER_DAY = 1000 * 60 * 60 * 24

/** Whole days from `a` to `b` (both `YYYY-MM-DD`); positive when `b` is later. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / MS_PER_DAY)
}

/** `dateStr` (YYYY-MM-DD) shifted by `days` calendar days. Port of the Figma
 *  prototype's `addDays`. */
export function addDaysToDate(dateStr: string, days: number): string {
  const d = parseISODate(dateStr)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** The date a record is grouped/sorted by: its scheduled date, falling back
 *  to its completion date for an ad-hoc record that was never scheduled. */
export function recordDisplayDate(
  record: Pick<VaccinationRecord, 'scheduledDate' | 'completedDate'>,
): string | null {
  return record.scheduledDate ?? record.completedDate ?? null
}

export type RecordUrgency = 'completed' | 'overdue' | 'dueSoon' | 'planned'

/** Visual urgency for a record's status pill/tint — completed is always
 *  "completed" regardless of date; otherwise overdue (< today), due soon
 *  (today..+3 days), or planned (no date, or further out). */
export function recordUrgency(
  record: Pick<VaccinationRecord, 'completed' | 'scheduledDate'>,
  today: string,
): RecordUrgency {
  if (record.completed) return 'completed'
  if (!record.scheduledDate) return 'planned'
  const diff = daysBetween(today, record.scheduledDate)
  if (diff < 0) return 'overdue'
  if (diff <= 3) return 'dueSoon'
  return 'planned'
}

// ── Timeline columns (ported verbatim from the Figma prototype's SOW_COLS/
// PIGLET_COLS — these are the actual fixed timeline slots, the information
// architecture this module exists to restore. Labels are plain English
// literals, matching the Figma source itself, which never ran these through
// its own translation layer either.) ────────────────────────────────────────

export type SowPhase = 'before' | 'farrowing' | 'after'
export type PigletPhase = 'birth' | 'early' | 'mid' | 'late'

export interface TimelineCol {
  key: string
  label: string
  subLabel: string
  /** Days offset from the reference date (expected/actual farrowing date for
   *  a sow column, litter farrowing date for a piglet column). */
  offsetDays: number
  phase: SowPhase | PigletPhase
}

// Phase band labels — the same keys used for the sow/piglet view's section
// headers; shared by the timeline's own spanning header band (VaxTimeline)
// and the Recommended Schedule modal's phase grouping, so the two never
// drift into different wording for the same phase.
export const PHASE_LABEL_KEYS: Record<string, TranslationKey> = {
  before: 'beforeFarrowingPhase',
  farrowing: 'farrowingPhase',
  after: 'afterFarrowingPhase',
  birth: 'pigletBirthPhase',
  early: 'pigletEarlyPhase',
  mid: 'pigletMidPhase',
  late: 'pigletLaterPhase',
}

export const SOW_COLS: TimelineCol[] = [
  { key: '4w-bf', label: '4 Wks', subLabel: 'Before Farr.', offsetDays: -28, phase: 'before' },
  { key: '3w-bf', label: '3 Wks', subLabel: 'Before Farr.', offsetDays: -21, phase: 'before' },
  { key: '2w-bf', label: '2 Wks', subLabel: 'Before Farr.', offsetDays: -14, phase: 'before' },
  { key: '10d-bf', label: '10 Days', subLabel: 'Before Farr.', offsetDays: -10, phase: 'before' },
  { key: '7d-bf', label: '7 Days', subLabel: 'Before Farr.', offsetDays: -7, phase: 'before' },
  { key: 'farrowing', label: 'Farrowing', subLabel: 'Day', offsetDays: 0, phase: 'farrowing' },
  { key: '1w-af', label: '1 Wk', subLabel: 'After Farr.', offsetDays: 7, phase: 'after' },
  { key: '2w-af', label: '2 Wks', subLabel: 'After Farr.', offsetDays: 14, phase: 'after' },
  { key: '4w-af', label: '4 Wks', subLabel: 'After Farr.', offsetDays: 28, phase: 'after' },
  { key: '30d-af', label: '30 Days', subLabel: 'After Farr.', offsetDays: 30, phase: 'after' },
  { key: '35d-af', label: 'Day 31–35', subLabel: 'After Farr.', offsetDays: 33, phase: 'after' },
]

export const PIGLET_COLS: TimelineCol[] = [
  { key: 'birth', label: 'Birth', subLabel: 'Day 0', offsetDays: 0, phase: 'birth' },
  { key: 'd3', label: 'Day 3', subLabel: '', offsetDays: 3, phase: 'early' },
  { key: 'd7', label: 'Day 7', subLabel: 'Week 1', offsetDays: 7, phase: 'early' },
  { key: 'd10', label: 'Day 10', subLabel: '', offsetDays: 10, phase: 'early' },
  { key: 'd14', label: 'Day 14', subLabel: 'Week 2', offsetDays: 14, phase: 'mid' },
  { key: 'd21', label: 'Day 21', subLabel: 'Week 3', offsetDays: 21, phase: 'mid' },
  { key: 'd24', label: 'Day 24', subLabel: '', offsetDays: 24, phase: 'late' },
  { key: 'd28', label: 'Day 28', subLabel: 'Week 4', offsetDays: 28, phase: 'late' },
  { key: 'd30', label: 'Day 30', subLabel: '', offsetDays: 30, phase: 'late' },
  { key: 'd37', label: 'Day 37', subLabel: 'Week 5', offsetDays: 37, phase: 'late' },
]

/** A column's own span of day-offsets, derived dynamically from its
 *  neighbors rather than hardcoded: a "before" column (negative offset)
 *  starts at its own offset and runs up to just before the next column; an
 *  "after" column (positive offset) starts just after the previous column
 *  and ends at its own offset; offset 0 (farrowing) is a single exact day.
 *  Shared by `slotDateRangeOf` (date-string range for a date picker) and
 *  `findTodayColKey` (offset containment check for the Today indicator). */
function slotOffsetRange(cols: TimelineCol[], index: number): { start: number; end: number } {
  const col = cols[index]
  if (col.offsetDays === 0) return { start: 0, end: 0 }
  if (col.offsetDays < 0) {
    const next = cols[index + 1]
    return { start: col.offsetDays, end: next ? next.offsetDays - 1 : col.offsetDays }
  }
  const prev = cols[index - 1]
  return { start: prev ? prev.offsetDays + 1 : col.offsetDays, end: col.offsetDays }
}

/** The column containing "today" (relative to `refDate`), or null when
 *  today falls outside every column's range — e.g. early gestation, long
 *  before the "4 Wks Before Farrowing" column's own window begins. Unlike a
 *  "nearest column" search, this never places the Today indicator on a
 *  column today isn't actually inside. */
export function findTodayColKey(cols: TimelineCol[], refDate: string, today: string): string | null {
  const todayOffset = daysBetween(refDate, today)
  for (let i = 0; i < cols.length; i++) {
    const { start, end } = slotOffsetRange(cols, i)
    if (todayOffset >= start && todayOffset <= end) return cols[i].key
  }
  return null
}

/** The display label for a timeline slot, e.g. "4 Wks Before Farr." — the
 *  same `label + subLabel` text the timeline grid shows for that column.
 *  Null when `timingKey` doesn't match any column (e.g. a stale/removed
 *  slot key, or a custom record with no timingKey at all). */
export function timingLabelOf(cols: TimelineCol[], timingKey: string): string | null {
  const col = cols.find((c) => c.key === timingKey)
  return col ? `${col.label} ${col.subLabel}`.trim() : null
}

/** A timeline slot's own exact default date (the same value VaxTimeline's
 *  own `colDate` already computes for its per-column "+ Add" button) — used
 *  by the Recommended Schedule feature to pick a scheduled date when
 *  bulk-applying a recommendation, without opening the Add modal for each
 *  one. Null when `timingKey` doesn't match any column. */
export function colDateOf(cols: TimelineCol[], timingKey: string, refDate: string): string | null {
  const col = cols.find((c) => c.key === timingKey)
  return col ? addDaysToDate(refDate, col.offsetDays) : null
}

export interface SlotDateRange {
  minDate: string
  maxDate: string
}

/** The actual pickable date range for one timeline slot, e.g. "4 Wks Before
 *  Farrowing" → 7 days ending a week before the next slot begins — computed
 *  dynamically from the column list and `refDate`, never hardcoded. Null
 *  when `timingKey` doesn't match any column. */
export function slotDateRangeOf(cols: TimelineCol[], timingKey: string, refDate: string): SlotDateRange | null {
  const index = cols.findIndex((c) => c.key === timingKey)
  if (index === -1) return null
  const { start, end } = slotOffsetRange(cols, index)
  return { minDate: addDaysToDate(refDate, start), maxDate: addDaysToDate(refDate, end) }
}

/** A sow "After Farrowing" column (1 Wk … Day 31–35). Planned during
 *  gestation, these records have no date yet: it's set automatically from
 *  the ACTUAL farrowing day when the farrowing is recorded (server side). */
export function isAfterFarrowingKey(type: 'sow' | 'piglet', timingKey: string | null | undefined): boolean {
  return type === 'sow' && SOW_COLS.some((c) => c.key === timingKey && c.phase === 'after')
}

/** The sow timeline split by stage: In Gestation shows Before Farrowing +
 *  Farrowing Day; Lactating shows After Farrowing. Each column keeps its own
 *  date window (always computed against the full SOW_COLS). */
export const SOW_GESTATION_COLS: TimelineCol[] = SOW_COLS.filter((c) => c.phase !== 'after')
export const SOW_AFTER_COLS: TimelineCol[] = SOW_COLS.filter((c) => c.phase === 'after')

/** The date a slot can still be PLANNED for: its column date, or today once
 *  that has passed but the window is still open. Null when the whole window
 *  has passed — such a slot can only be recorded as done. Same rule as the
 *  server (planned dates are today or later). */
export function planDateOf(cols: TimelineCol[], timingKey: string, refDate: string, today: string): string | null {
  const colDate = colDateOf(cols, timingKey, refDate)
  const range = slotDateRangeOf(cols, timingKey, refDate)
  if (!colDate || !range) return null
  if (colDate >= today) return colDate
  return range.maxDate >= today ? today : null
}

/** Collapses consecutive same-phase columns into {phase, count} runs, for
 *  rendering the spanning Before/Farrowing/After (or Birth/Early/Mid/Late)
 *  header band above the column grid. */
export function groupColsByPhase(cols: TimelineCol[]): Array<{ phase: string; count: number }> {
  const groups: Array<{ phase: string; count: number }> = []
  for (const col of cols) {
    const last = groups[groups.length - 1]
    if (last && last.phase === col.phase) last.count++
    else groups.push({ phase: col.phase, count: 1 })
  }
  return groups
}

// ── Gestation summary / piglet age (the Gestation Summary + Litter Info
// panels) ─────────────────────────────────────────────────────────────────

export type GestationPhase = 'completed' | 'unknown' | 'before' | 'farrowing' | 'overdue'

export interface GestationInfo {
  gestationDay: number
  gestationLength: number
  gestationWeek: number
  /** Null only when viewing a completed (history) cycle. */
  daysToFarrowing: number | null
  progress: number
  phase: GestationPhase
}

/** Pure port of VaxSowCentricView's inline `gestationInfo` useMemo — the
 *  Gestation Summary panel's data source. `breeding` needs only the three
 *  date/length fields; `isHistory` is `viewingCycleId !== 'current' ||
 *  breeding.completed` at the call site. */
export function computeGestationInfo(
  breeding: { breedingDate: string; expectedFarrowingDate: string; gestationDays?: number },
  isHistory: boolean,
  today: string,
): GestationInfo {
  const gestationLength = breeding.gestationDays ?? 115
  const gestationDay = Math.max(0, daysBetween(breeding.breedingDate, today))
  const gestationWeek = Math.ceil(gestationDay / 7)
  const daysToFarrowing = isHistory ? null : daysBetween(today, breeding.expectedFarrowingDate)
  const progress = Math.min(100, Math.round((gestationDay / gestationLength) * 100))
  const phase: GestationPhase = isHistory
    ? 'completed'
    : daysToFarrowing === null
      ? 'unknown'
      : daysToFarrowing > 0
        ? 'before'
        : daysToFarrowing === 0
          ? 'farrowing'
          : 'overdue'
  return { gestationDay, gestationLength, gestationWeek, daysToFarrowing, progress, phase }
}

export interface DateGestationInfo {
  gestationDay: number
  gestationWeek: number
}

/** Same `gestationDay`/`gestationWeek` formula as `computeGestationInfo`, but
 *  for an arbitrary `date` (e.g. a custom record's selected Scheduled Date)
 *  instead of "today" — the custom date picker's own gestation-aware
 *  caption. Not clamped to 0: a date before the breeding date (should not
 *  occur in practice, since the picker's own min/max already bound it) would
 *  surface as a negative day rather than being silently hidden. */
export function gestationInfoForDate(breedingDate: string, date: string): DateGestationInfo {
  const gestationDay = daysBetween(breedingDate, date)
  return { gestationDay, gestationWeek: Math.ceil(gestationDay / 7) }
}

export interface PigletAgeInfo {
  ageInDays: number
  ageInWeeks: number
}

/** Pure port of VaxSowCentricView's inline `pigletAgeInfo` useMemo. */
export function computePigletAgeInfo(farrowingDate: string, today: string): PigletAgeInfo {
  const ageInDays = Math.max(0, daysBetween(farrowingDate, today))
  return { ageInDays, ageInWeeks: Math.floor(ageInDays / 7) }
}

/** A minimal shape covering what `canUsePigletView` needs from a breeding —
 *  accepts the full `Breeding` type too (structural typing). */
interface FarrowedBreeding {
  completed: boolean
  farrowingDate?: string | null
}

/** Piglet records always belong to a specific litter (see the backend's
 *  `chk_vax_breeding_required_for_piglet`), so the Piglet view is only usable
 *  once the sow has at least one completed breeding with a recorded farrowing
 *  date — never for a sow mid-gestation or with no breeding history at all. */
export function canUsePigletView(mostRecentFarrowing: FarrowedBreeding | null): boolean {
  return Boolean(mostRecentFarrowing?.completed && mostRecentFarrowing.farrowingDate)
}

/** Most recent completed breeding with a farrowing date, or null. Breedings
 *  need not be pre-sorted — this scans for the latest `farrowingDate`. */
export function mostRecentFarrowingOf<T extends FarrowedBreeding>(breedings: T[]): T | null {
  const farrowed = breedings.filter((b) => b.completed && b.farrowingDate)
  if (farrowed.length === 0) return null
  return farrowed.reduce((latest, b) =>
    (b.farrowingDate as string) > (latest.farrowingDate as string) ? b : latest,
  )
}

// ── Timeline-aware date picker (Scheduled Date constraint) ─────────────────
// A cycle-linked sow record's scheduled date must fall within 4 weeks before
// to 4 weeks after the cycle's farrowing date — the anchor is the expected
// farrowing date for an active/current cycle, or the actual farrowing date
// for a completed/historical one (the caller resolves which, same as
// `VaxTimeline`'s own `refDate`). Not applied to piglet records (no
// Before/Farrowing/After concept) or to a sow with no breeding cycle at all
// (no anchor to constrain against).
const SCHEDULABLE_WINDOW_DAYS = 28

export interface SchedulableWindow {
  farrowingDate: string
  minDate: string
  maxDate: string
}

export function schedulableWindowOf(farrowingDate: string): SchedulableWindow {
  return {
    farrowingDate,
    minDate: addDaysToDate(farrowingDate, -SCHEDULABLE_WINDOW_DAYS),
    maxDate: addDaysToDate(farrowingDate, SCHEDULABLE_WINDOW_DAYS),
  }
}

export type DatePhase = 'before' | 'farrowing' | 'after'

export interface DateTimelinePosition {
  phase: DatePhase
  /** Absolute days from the farrowing date (0 on farrowing day). */
  days: number
}

/** Where `dateStr` sits relative to `farrowingDate` — the "automatically
 *  determine the appropriate timeline position" read-out shown once a date
 *  is picked (display-only: never changes a record's own `timingKey`). */
export function timelinePositionOf(dateStr: string, farrowingDate: string): DateTimelinePosition {
  const offset = daysBetween(farrowingDate, dateStr)
  if (offset === 0) return { phase: 'farrowing', days: 0 }
  return { phase: offset < 0 ? 'before' : 'after', days: Math.abs(offset) }
}

// ── Lifecycle (who can add / change records) ─────────────────────────────
// Same rules as the backend (utils/vaccinationRules.js), which enforces them:
//   'gestation' — an unfinished, CONFIRMED pregnancy: plan and complete sow
//                 records for that cycle (no piglets yet);
//   'lactating' — farrowed within LACTATION_WINDOW_DAYS and not rebred:
//                 after-farrowing sow records and piglet records;
//   'none'      — open / awaiting a check / unsuccessful / past weaning:
//                 records are view-only.

/** Lactation ends with the last scheduled column (piglet "Day 37"). */
export const LACTATION_WINDOW_DAYS = 37

export type SowLifecycle = 'gestation' | 'lactating' | 'none'

interface LifecycleBreeding {
  id: string
  completed: boolean
  pregnancyStatus: string
  farrowingDate?: string | null
}

export function sowLifecycleOf<B extends LifecycleBreeding>(
  breedings: B[],
  today: string,
): { status: SowLifecycle; breeding: B | null } {
  const active = breedings.find((b) => !b.completed)
  if (active) {
    // Rebred (or awaiting a check): never lactating any more.
    return active.pregnancyStatus === 'confirmed'
      ? { status: 'gestation', breeding: active }
      : { status: 'none', breeding: active }
  }
  const farrowed = mostRecentFarrowingOf(breedings.filter((b) => b.completed && b.farrowingDate) as (B & FarrowedBreeding)[])
  if (farrowed?.farrowingDate) {
    const age = daysBetween(farrowed.farrowingDate, today)
    if (age >= 0 && age <= LACTATION_WINDOW_DAYS) return { status: 'lactating', breeding: farrowed }
  }
  return { status: 'none', breeding: null }
}

/** Earliest date a record can be marked done: the start of its timing
 *  column's window, else its own scheduled date (null = no restriction). */
export function completableFromOf(
  record: { type: 'sow' | 'piglet'; timingKey: string | null; scheduledDate: string | null },
  refDate: string | null | undefined,
): string | null {
  if (record.timingKey && refDate) {
    const range = slotDateRangeOf(record.type === 'piglet' ? PIGLET_COLS : SOW_COLS, record.timingKey, refDate)
    if (range) return range.minDate
  }
  return record.scheduledDate
}
