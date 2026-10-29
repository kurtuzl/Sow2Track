import type { Breeding } from './types'

/** How a boar performs, from every breeding attempt he was used in.
 *  - took: she got pregnant (confirmed, farrowed — or pregnant then lost
 *    later: the boar did his part; not when the loss shows she never was —
 *    neverPregnant below);
 *  - decided: took + didn't take; attempts still waiting don't count yet;
 *  - a rebreed with another boar counts each attempt for its own boar;
 *  - avg born alive: his litters only (the attempt that took was his). */
export interface BoarStats {
  attempts: number
  sows: number
  took: number
  /** Of those that took, how many were lost later. */
  lostLater: number
  decided: number
  /** Whole percent of decided attempts that took, or null when none decided. */
  tookPct: number | null
  /** Average born alive per litter (one decimal), or null with no litters. */
  avgBornAlive: number | null
  lastUsed: { date: string; sowNumber: string } | null
  /** Sows waiting for their check with him right now. */
  waiting: string[]
}

interface AttemptLike {
  date: string
  boarId?: string | null
  result: 'pending' | 'confirmed' | 'unsuccessful'
  lostDate?: string | null
  lostReason?: string | null
  lostNote?: string | null
}

/** This boar's attempts in one breeding (an old record with no attempts:
 *  the breeding itself, with his id on it). */
export function boarAttemptsOf(b: Breeding, boarId: string): AttemptLike[] {
  const attempts = (b.breedingAttempts ?? []) as AttemptLike[]
  if (attempts.length > 0) return attempts.filter((a) => a.boarId === boarId)
  if (b.boarId !== boarId) return []
  return [
    {
      date: b.breedingDate,
      boarId,
      result: b.completed ? 'confirmed' : (b.pregnancyStatus as AttemptLike['result']),
    },
  ]
}

/** A "lost" pregnancy that was never one: a scan showed she wasn't
 *  pregnant, or she didn't farrow (by her due date, or her farrowing record
 *  was removed). That didn't take. */
export const neverPregnant = (a: { lostReason?: string | null; lostNote?: string | null }) =>
  a.lostReason === 'negative-scan' ||
  a.lostReason === 'not-farrowed' ||
  (a.lostReason === 'other' && (a.lostNote ?? '').startsWith('Farrowing record removed'))

const tookOf = (a: AttemptLike) => a.result === 'confirmed' || (Boolean(a.lostDate) && !neverPregnant(a))

export function boarStatsOf(breedings: Breeding[], boarId: string): BoarStats {
  let attempts = 0
  let took = 0
  let lostLater = 0
  let decided = 0
  let litters = 0
  let bornAlive = 0
  let lastUsed: BoarStats['lastUsed'] = null
  const sows = new Set<string>()
  const waiting: string[] = []
  for (const b of breedings) {
    const mine = boarAttemptsOf(b, boarId)
    if (mine.length === 0) continue
    sows.add(b.sowId)
    for (const a of mine) {
      attempts += 1
      if (a.result !== 'pending') decided += 1
      if (tookOf(a)) took += 1
      if (a.lostDate && tookOf(a)) lostLater += 1
      if (!lastUsed || a.date > lastUsed.date) lastUsed = { date: a.date, sowNumber: b.sowNumber }
    }
    if (!b.completed && b.pregnancyStatus === 'pending' && mine.some((a) => a.result === 'pending')) waiting.push(b.sowNumber)
    // His litter: the breeding farrowed, and its last attempt (the one that
    // took) was his.
    const all = (b.breedingAttempts ?? []) as AttemptLike[]
    const last = all.length > 0 ? all[all.length - 1] : null
    const hisLitter = last ? last.boarId === boarId : b.boarId === boarId
    if (b.completed && b.bornAlive != null && hisLitter) {
      litters += 1
      bornAlive += b.bornAlive
    }
  }
  return {
    attempts,
    sows: sows.size,
    took,
    lostLater,
    decided,
    tookPct: decided > 0 ? Math.round((took / decided) * 100) : null,
    avgBornAlive: litters > 0 ? Math.round((bornAlive / litters) * 10) / 10 : null,
    lastUsed,
    waiting,
  }
}
