import type { Breeding } from './types'

const timeValue = (value: string | null | undefined): number => {
  if (!value) return 0
  const t = new Date(value).getTime()
  return Number.isNaN(t) ? 0 : t
}

/** The order of a sow's reproductive cycles, oldest → newest — her own
 *  timeline, not the order they were typed in (old cycles entered later still
 *  land in the right place):
 *   1. the current, unfinished cycle is always the newest;
 *   2. then by breeding date;
 *   3. then by farrowing date;
 *   4. then by when it was entered (only so the order never changes).
 *  Cycle #1 is the first; the same rule everywhere a cycle number is shown. */
export function compareChronology(a: Breeding, b: Breeding): number {
  if (a.completed !== b.completed) return a.completed ? -1 : 1
  return (
    timeValue(a.breedingDate) - timeValue(b.breedingDate) ||
    timeValue(a.farrowingDate) - timeValue(b.farrowingDate) ||
    timeValue(a.createdAt) - timeValue(b.createdAt)
  )
}

/** Cycle number by breeding id (Cycle #1 = her first). */
export function cycleNumbersOf(sowBreedings: Breeding[]): Record<string, number> {
  const map: Record<string, number> = {}
  ;[...sowBreedings].sort(compareChronology).forEach((b, i) => {
    map[b.id] = i + 1
  })
  return map
}
