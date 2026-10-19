import type { TranslationKey } from './i18n/translations'
import { addDays, attemptChecks, checkRowsOf, nextCheckWindow, type PregnancyCheck } from './pregnancyCheck'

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
 *  - a bred sow waiting for her check: each window once (upcoming / due —
 *    the calendar draws it as a bar over its days — or missed, on its last);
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

/** The check a Heat Check task is for (1st / 2nd) and its window: the first
 *  window its due day isn't past. A task covers that one check only — her
 *  other check still shows as usual. Same as Mobile's `heatTaskWindow`. */
export function heatTaskWindow(
  task: { sowId?: string | null; dueDate: string },
  breedings: BreedingLike[],
  checks: PregnancyCheck[],
  today: string,
): { round: 1 | 2; from: string; to: string } | null {
  if (!task.sowId) return null
  const b = breedings.find((x) => x.sowId === task.sowId && !x.completed && task.dueDate >= x.breedingDate)
  if (!b) return null
  const { rows } = checkRowsOf(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
  const row = rows.find((r) => task.dueDate <= r.window.to) ?? rows[rows.length - 1]
  return row ? { round: row.round, from: row.window.from, to: row.window.to } : null
}

/** A late Heat Check task whose check window is still open: the window's
 *  last day ("still time until …"), else null (then it's truly overdue). */
export function heatTaskOpenUntil(
  task: { sowId?: string | null; completed: boolean },
  breedings: BreedingLike[],
  checks: PregnancyCheck[],
  today: string,
): string | null {
  if (task.completed || !task.sowId) return null
  const b = breedings.find(
    (x) => x.sowId === task.sowId && !x.completed && (x.pregnancyStatus ?? 'pending') === 'pending',
  )
  if (!b) return null
  const w = nextCheckWindow(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
  return today >= w.from && today <= w.to ? w.to : null
}
