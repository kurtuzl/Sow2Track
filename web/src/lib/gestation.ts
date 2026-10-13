import { getManilaToday, getTodayString, parseISODate, toISODate } from './dates'
import type { TranslationKey } from './i18n/translations'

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

/**
 * Gestation day for the "X of Y days" / "Week X of Y" progress text, capped
 * at the cycle length so an overdue pregnancy reads "114 of 114 days"
 * (matching the 100%-capped bar) instead of "132 of 114". How far past the
 * due date it is goes in the countdown pill — see farrowingCountdownLabel.
 */
export function cappedGestationDay(
  day: number,
  gestationDays: number = DEFAULT_GESTATION_DAYS,
): number {
  return Math.min(Math.max(day, 0), gestationDays)
}

/**
 * Countdown pill text from the days left to the expected farrowing date —
 * "{n} days", "Due today", or "Overdue · {n} days" once it has passed.
 * Same as Mobile's `farrowingCountdownText`.
 */
export function farrowingCountdownLabel(
  daysLeft: number,
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
): string {
  if (daysLeft < 0) {
    const over = -daysLeft
    return over === 1 ? t('overdueByOneDay') : t('overdueByDays', { n: over })
  }
  if (daysLeft === 0) return t('dueToday')
  return t('farrowCountdown', { n: daysLeft })
}

/** Sows commonly return to heat about this many days after an unsuccessful
 *  breeding — guidance shown in the Rebreed form, never enforced. */
export const RETURN_TO_HEAT_MIN_DAYS = 18
export const RETURN_TO_HEAT_MAX_DAYS = 24

/** Whole calendar days from one `YYYY-MM-DD` date to another. */
export function daysBetweenDates(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / MS_PER_DAY)
}

/** A sow bred within this many days of farrowing is still nursing her
 *  piglets — New Breeding warns first (sows usually come into heat 3–7
 *  days after weaning, around Day 25–35). */
export const NURSING_WARNING_DAYS = 21

/** "Day N after she farrowed" for a new breeding on `breedingDate`, when
 *  that's within NURSING_WARNING_DAYS of her latest farrowing; else null.
 *  Same rule as Mobile's `nursingDayOf`. */
export function nursingDayOf(
  breedings: Array<{ sowId: string; farrowingDate?: string | null }>,
  sowId: string,
  breedingDate: string,
): number | null {
  const last = breedings
    .filter((b) => b.sowId === sowId && b.farrowingDate && b.farrowingDate <= breedingDate)
    .map((b) => b.farrowingDate as string)
    .sort()
    .pop()
  if (!last) return null
  const day = daysBetweenDates(last, breedingDate)
  return day < NURSING_WARNING_DAYS ? day : null
}

export type ReturnToHeatPhase = 'before' | 'window' | 'beyond'

export interface ReturnToHeatStatus {
  /** Whole days from the unsuccessful breeding to today (Philippine time), ≥ 0. */
  daysElapsed: number
  /** Unsuccessful breeding date + 18 and + 24 days (`YYYY-MM-DD`). */
  windowStart: string
  windowEnd: string
  phase: ReturnToHeatPhase
  /** 0–100 progress toward the end of the usual window (day 24). */
  progress: number
}

/**
 * Return-to-heat indicator for the Rebreed form — informational only, it
 * never blocks a rebreeding date. Measured from the unsuccessful breeding
 * date to TODAY (Philippine time), independent of the date being entered.
 * Before day 18 → 'before'; days 18–24 → 'window'; after day 24 → 'beyond'.
 * Same as Mobile's `returnToHeatStatus`.
 */
export function returnToHeatStatus(
  failedBreedingDate: string,
  today: string = getTodayString(),
): ReturnToHeatStatus {
  const daysElapsed = Math.max(0, daysBetweenDates(failedBreedingDate, today))
  const phase: ReturnToHeatPhase =
    daysElapsed < RETURN_TO_HEAT_MIN_DAYS
      ? 'before'
      : daysElapsed <= RETURN_TO_HEAT_MAX_DAYS
        ? 'window'
        : 'beyond'
  return {
    daysElapsed,
    windowStart: expectedFarrowingDate(failedBreedingDate, RETURN_TO_HEAT_MIN_DAYS),
    windowEnd: expectedFarrowingDate(failedBreedingDate, RETURN_TO_HEAT_MAX_DAYS),
    phase,
    progress: Math.min(100, Math.round((daysElapsed / RETURN_TO_HEAT_MAX_DAYS) * 100)),
  }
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
