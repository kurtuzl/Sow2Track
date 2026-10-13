import type { TranslationKey } from './i18n/translations'
import { addDays, attemptChecks, checkRowsOf, type PregnancyCheck } from './pregnancyCheck'

/** One heat check window on the calendar. */
export interface HeatWindowEntry {
  id: string
  breedingId: string
  sowId: string
  sowNumber: string
  round: 1 | 2
  from: string
  to: string
  /** The day it sits on: the window's first day; the check day once done;
   *  the last day once missed. */
  date: string
  state: 'upcoming' | 'due' | 'done' | 'missed'
  /** Done: what was found (heatRowNoHeat / heatRowHeat / …) and on which day. */
  doneKey?: TranslationKey
  doneDay?: number
  /** Done with a sign she isn't pregnant (heat seen / scan not pregnant). */
  bad?: boolean
}

interface BreedingLike {
  id: string
  sowId: string
  sowNumber: string
  breedingDate: string
  completed: boolean
  pregnancyStatus?: string | null
}

/** The calendar's heat check windows (Day 18–24, Day 38–45) — the same rules
 *  as the Gestation card, so the two always agree:
 *  - a bred sow waiting for her check: each window (upcoming / due / missed);
 *  - a recorded check: shown done on its day (also after the decision);
 *  - a sow with an open Heat Check task: the task is shown instead of her
 *    open window — one item per job.
 *  Same as Mobile's `heatWindowEntries`. */
export function heatWindowEntries(
  breedings: BreedingLike[],
  checks: PregnancyCheck[],
  sowsWithHeatTask: Set<string>,
  today: string,
): HeatWindowEntry[] {
  const out: HeatWindowEntry[] = []
  for (const b of breedings) {
    if (b.completed) continue
    const waiting = (b.pregnancyStatus ?? 'pending') === 'pending'
    const { rows } = checkRowsOf(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
    for (const row of rows) {
      const s = row.status
      const base = {
        id: `h-${b.id}-${row.round}`,
        breedingId: b.id,
        sowId: b.sowId,
        sowNumber: b.sowNumber,
        round: row.round,
        from: row.window.from,
        to: row.window.to,
      }
      if (s.kind === 'done') {
        out.push({ ...base, date: addDays(b.breedingDate, s.day), state: 'done', doneKey: s.key, doneDay: s.day, bad: s.bad })
      } else if (!waiting || s.kind === 'not-needed') {
        continue
      } else if (s.kind === 'missed') {
        out.push({ ...base, date: row.window.to, state: 'missed' })
      } else if (!sowsWithHeatTask.has(b.sowId)) {
        out.push({ ...base, date: row.window.from, state: s.kind })
      }
    }
  }
  return out
}
