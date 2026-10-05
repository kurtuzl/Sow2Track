import { parseISODate, toISODate } from './dates'
import type { VaccinationRecord } from './types'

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

/** The column whose offset is closest to "today" relative to `refDate` —
 *  drives the timeline's Today ring/badge and auto-scroll target. */
export function findTodayColKey(cols: TimelineCol[], refDate: string, today: string): string {
  const todayOffset = daysBetween(refDate, today)
  return cols.reduce((best, col) =>
    Math.abs(col.offsetDays - todayOffset) < Math.abs(best.offsetDays - todayOffset) ? col : best,
  ).key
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
