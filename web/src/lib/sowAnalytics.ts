import type { Boar, Breeding, HealthAssessment, Sow, VaccinationRecord } from './types'
import { gestationTagOf } from './gestation'

// Sow Analytics — how the farm and each sow perform over time. Everything is
// worked out from records the app already keeps (breedings and their
// attempts, farrowings, health checks, care); nothing new is stored. The app
// only flags — the Owner decides (keep, vet check, cull).

export type Period = 'month' | 'quarter' | 'year'

/** The first day of the period that contains `today` (inclusive). */
export function periodStart(period: Period, today: string): string {
  const [y, m] = today.split('-').map(Number)
  if (period === 'year') return `${y}-01-01`
  if (period === 'month') return `${y}-${String(m).padStart(2, '0')}-01`
  // The last 3 months, this one included.
  const start = new Date(Date.UTC(y, m - 1 - 2, 1))
  return start.toISOString().slice(0, 10)
}

const inPeriod = (date: string | null | undefined, from: string, today: string) =>
  Boolean(date) && date! >= from && date! <= today

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null)
const avg = (xs: number[]) => (xs.length > 0 ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

export interface FarmPerformance {
  farrowings: number
  avgBornAlive: number | null
  bornAlive: number
  totalBorn: number
  stillbornPct: number | null
  stillborn: number
  mummifiedPct: number | null
  mummified: number
  /** Bred (first try decided in the period) → took at the first try. */
  tookFirstTry: number
  firstTriesDecided: number
  tookFirstTryPct: number | null
  /** Confirmed pregnancies that ended in the period: farrowed vs lost. */
  farrowed: number
  confirmedEnded: number
  farrowingRatePct: number | null
  lost: number
  avgGestation: number | null
  gestation: { early: number; normal: number; late: number }
}

/** Every pregnancy attempt across her breedings, oldest first. */
const attemptsOf = (breedings: Breeding[]) =>
  breedings
    .flatMap((b) => b.breedingAttempts.map((a) => ({ ...a, breeding: b })))
    .sort((a, b) => a.date.localeCompare(b.date))

export function farmPerformance(breedings: Breeding[], period: Period, today: string): FarmPerformance {
  const from = periodStart(period, today)
  const litters = breedings.filter((b) => b.completed && inPeriod(b.farrowingDate, from, today))
  const sum = (f: (b: Breeding) => number | null | undefined) => litters.reduce((s, b) => s + (f(b) ?? 0), 0)
  const totalBorn = sum((b) => b.totalBorn)
  const bornAlive = sum((b) => b.bornAlive)
  const stillborn = sum((b) => b.stillborn)
  const mummified = sum((b) => b.mummified)

  // First tries decided in the period: did it take?
  const firstTries = breedings
    .map((b) => b.breedingAttempts[0])
    .filter((a) => a && a.result !== 'pending' && inPeriod(a.date, from, today))
  const tookFirstTry = firstTries.filter((a) => a!.result === 'confirmed' && !a!.lostDate).length

  // Confirmed pregnancies that ended in the period: farrowed, or lost.
  const lostAttempts = attemptsOf(breedings).filter(
    (a) => a.lostDate && a.lostReason !== 'sow-archived' && inPeriod(a.lostDate, from, today),
  )
  const gestations = litters.map((b) => b.actualGestationDays).filter((d): d is number => d != null)
  const gestation = { early: 0, normal: 0, late: 0 }
  for (const d of gestations) {
    const tag = gestationTagOf(d)
    if (tag) gestation[tag] += 1
  }
  return {
    farrowings: litters.length,
    avgBornAlive: avg(litters.map((b) => b.bornAlive ?? 0)),
    bornAlive,
    totalBorn,
    stillbornPct: pct(stillborn, totalBorn),
    stillborn,
    mummifiedPct: pct(mummified, totalBorn),
    mummified,
    tookFirstTry,
    firstTriesDecided: firstTries.length,
    tookFirstTryPct: pct(tookFirstTry, firstTries.length),
    farrowed: litters.length,
    confirmedEnded: litters.length + lostAttempts.length,
    farrowingRatePct: pct(litters.length, litters.length + lostAttempts.length),
    lost: lostAttempts.length,
    avgGestation: avg(gestations),
    gestation,
  }
}

/** Why breedings didn't end in a litter (in the period). */
export function noLitterReasons(breedings: Breeding[], period: Period, today: string) {
  const from = periodStart(period, today)
  const counts = { notPregnantHeat: 0, notPregnantOther: 0, returnedToHeat: 0, aborted: 0, notFarrowed: 0, other: 0 }
  for (const a of attemptsOf(breedings)) {
    if (a.result !== 'unsuccessful') continue
    if (a.lostDate) {
      if (!inPeriod(a.lostDate, from, today) || a.lostReason === 'sow-archived') continue
      if (a.lostReason === 'returned-to-heat') counts.returnedToHeat += 1
      else if (a.lostReason === 'aborted') counts.aborted += 1
      else if (a.lostReason === 'not-farrowed') counts.notFarrowed += 1
      else counts.other += 1
    } else if (inPeriod(a.date, from, today)) {
      if (a.reason === 'heat-seen') counts.notPregnantHeat += 1
      else counts.notPregnantOther += 1
    }
  }
  return counts
}

export type SowFlag = 'top' | 'watch' | null

export interface SowRow {
  sow: Sow
  litters: number
  avgBornAlive: number | null
  lastLitter: number | null
  stillborn: number
  /** Breedings that didn't take (not pregnant). */
  failed: number
  /** Pregnancies lost after being confirmed. */
  losses: number
  gestation: 'early' | 'normal' | 'late' | null
  flag: SowFlag
  /** Why she's flagged "watch" (translation-free codes). */
  watchWhy: ('failed-in-a-row' | 'losses' | 'low-litters')[]
}

/** Top: avg born alive 11+. Watch: 2 failed breedings in a row, 2+ losses,
 *  or an average under 8. All time (not the period). */
export function sowRanking(sows: Sow[], breedings: Breeding[]): SowRow[] {
  const rows = sows
    .filter((s) => !s.archived)
    .map((sow): SowRow => {
      const hers = breedings.filter((b) => b.sowId === sow.id)
      const litters = hers
        .filter((b) => b.completed && b.farrowingDate)
        .sort((a, b) => (a.farrowingDate ?? '').localeCompare(b.farrowingDate ?? ''))
      const attempts = attemptsOf(hers).filter((a) => a.result !== 'pending')
      const failedList = attempts.map((a) => a.result === 'unsuccessful' && !a.lostDate)
      const failed = failedList.filter(Boolean).length
      const losses = attempts.filter((a) => a.lostDate && a.lostReason !== 'sow-archived').length
      const last = litters[litters.length - 1]
      const average = avg(litters.map((b) => b.bornAlive ?? 0))
      const inARow = failedList.length >= 2 && failedList[failedList.length - 1] && failedList[failedList.length - 2]
      const watchWhy: SowRow['watchWhy'] = [
        ...(inARow ? (['failed-in-a-row'] as const) : []),
        ...(losses >= 2 ? (['losses'] as const) : []),
        ...(average != null && average < 8 ? (['low-litters'] as const) : []),
      ]
      return {
        sow,
        litters: litters.length,
        avgBornAlive: average,
        lastLitter: last ? (last.bornAlive ?? 0) : null,
        stillborn: litters.reduce((s, b) => s + (b.stillborn ?? 0), 0),
        failed,
        losses,
        gestation: gestationTagOf(last?.actualGestationDays),
        flag: watchWhy.length > 0 ? 'watch' : average != null && average >= 11 ? 'top' : null,
        watchWhy,
      }
    })
  // Best first; sows with no litter yet last.
  return rows.sort((a, b) => (b.avgBornAlive ?? -1) - (a.avgBornAlive ?? -1) || a.sow.tagId.localeCompare(b.sow.tagId))
}

export interface BoarRow {
  boar: Boar
  services: number
  tookPct: number | null
  avgBornAlive: number | null
}

/** Each boar: how many times he was used, how often it took, his litters. */
export function boarPerformance(boars: Boar[], breedings: Breeding[]): BoarRow[] {
  const attempts = attemptsOf(breedings)
  return boars
    .map((boar) => {
      const his = attempts.filter((a) => a.boarId === boar.id)
      const decided = his.filter((a) => a.result !== 'pending')
      const took = decided.filter((a) => a.result === 'confirmed' || Boolean(a.lostDate)).length
      const litters = breedings.filter((b) => b.completed && b.boarId === boar.id)
      return {
        boar,
        services: his.length,
        tookPct: pct(took, decided.length),
        avgBornAlive: avg(litters.map((b) => b.bornAlive ?? 0)),
      }
    })
    .filter((r) => r.services > 0)
    .sort((a, b) => b.services - a.services)
}

/** Piglets born alive per month — the last 6 months, oldest first. */
export function bornAliveByMonth(breedings: Breeding[], today: string): { month: string; bornAlive: number; litters: number }[] {
  const [y, m] = today.split('-').map(Number)
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (5 - i), 1))
    const key = d.toISOString().slice(0, 7)
    const litters = breedings.filter((b) => b.completed && (b.farrowingDate ?? '').startsWith(key))
    return { month: key, bornAlive: litters.reduce((s, b) => s + (b.bornAlive ?? 0), 0), litters: litters.length }
  })
}

/** Health checks and care in the period. */
export function healthAndCare(
  assessments: HealthAssessment[],
  records: VaccinationRecord[],
  period: Period,
  today: string,
) {
  const from = periodStart(period, today)
  const highRisk = assessments.filter((a) => a.riskLevel === 'high' && inPeriod(a.assessmentDate, from, today))
  const done = records.filter((r) => r.completed && inPeriod(r.completedDate, from, today) && r.scheduledDate)
  const onTime = done.filter((r) => (r.completedDate ?? '') <= (r.scheduledDate ?? '')).length
  return {
    highRiskChecks: highRisk.length,
    highRiskSows: [...new Set(highRisk.map((a) => a.sowNumber))],
    careDone: done.length,
    careOnTime: onTime,
    careOnTimePct: pct(onTime, done.length),
    careLate: done.length - onTime,
  }
}
