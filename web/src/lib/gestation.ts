import { getManilaToday, parseISODate, toISODate } from './dates'

/** Default gestation length used by the Figma prototype. */
export const DEFAULT_GESTATION_DAYS = 114

/** Selectable gestation lengths in the "Create Breeding" form (105–125). */
export const GESTATION_DAY_OPTIONS = Array.from({ length: 21 }, (_, i) => 105 + i)

const MS_PER_DAY = 1000 * 60 * 60 * 24

/**
 * Expected farrowing date = breeding date + gestation days (calendar days).
 * Mirrors `CreateBreedingModal` in the prototype. Returns `YYYY-MM-DD`.
 */
export function expectedFarrowingDate(
  breedingDate: string,
  gestationDays: number = DEFAULT_GESTATION_DAYS,
): string {
  const d = parseISODate(breedingDate)
  d.setDate(d.getDate() + gestationDays)
  return toISODate(d)
}

/**
 * Current gestation day = whole days elapsed since the breeding date, clamped
 * to ≥ 0. `today` defaults to Philippine time.
 */
export function gestationDay(breedingDate: string, today: Date = getManilaToday()): number {
  const diff = today.getTime() - parseISODate(breedingDate).getTime()
  return Math.max(0, Math.floor(diff / MS_PER_DAY))
}

/**
 * Days until the expected farrowing date. Negative once the EFD has passed.
 */
export function daysUntilFarrowing(
  expected: string,
  today: Date = getManilaToday(),
): number {
  const diff = parseISODate(expected).getTime() - today.getTime()
  return Math.ceil(diff / MS_PER_DAY)
}

/** Gestation completion as a 0–100 integer percentage. */
export function gestationProgress(
  day: number,
  gestationDays: number = DEFAULT_GESTATION_DAYS,
): number {
  if (gestationDays <= 0) return 0
  return Math.min(100, Math.round((day / gestationDays) * 100))
}

/**
 * 1-based gestation week for a given [day] — Week 1 covers Days 1–7, Week 2
 * covers Days 8–14, and so on. Day 0 (just bred) still reads as Week 1
 * rather than "Week 0".
 */
export function gestationWeek(day: number): number {
  return Math.max(1, Math.ceil(day / 7))
}

/** Total weeks spanned by a [gestationDays]-day cycle (e.g. 114 days → 17 weeks). */
export function totalGestationWeeks(gestationDays: number = DEFAULT_GESTATION_DAYS): number {
  return Math.max(1, Math.ceil(gestationDays / 7))
}

export type FarrowingUrgency = 'overdue' | 'near' | 'onTrack'

/**
 * Urgency band for the days-remaining pill, matching the prototype's
 * `getStatusColor`: ≤ 0 overdue, 1–7 near, else on track.
 */
export function farrowingUrgency(daysRemaining: number): FarrowingUrgency {
  if (daysRemaining < 0) return 'overdue'
  if (daysRemaining <= 7) return 'near'
  return 'onTrack'
}
