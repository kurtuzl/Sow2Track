import { heatTaskWindow, heatWindowEntries, type HeatWindowEntry } from './heatCalendar'
import { isHeatCheckTask } from './heatCheckTasks'
import type { PregnancyCheck } from './pregnancyCheck'
import type { Breeding, Sow, Task, VaccinationRecord } from './types'
import {
  completableFromOf,
  isMissedBeforeFarrowing,
  litterCareOf, sowLifecycleOf,
  isPenPrep,
  waitsForFarrowingDay,
} from './vaccinationTimeline'
import { flushingNotNeeded, isFlushingPlan, isLitterCare } from './litterCare'

/**
 * The Owner's own care work that isn't a task: a planned vaccine /
 * medication / practice nobody was given, and a heat check window nobody was
 * given. Shown on the Owner's Tasks page next to their tasks, so everything
 * they have to do is in one place. Built from the plans and windows the
 * Calendar already uses — nothing is stored twice. Same as Mobile's
 * `ownerWork`.
 */
/** 'ended': her own care from a cycle that ended when she was bred again —
 *  kept on Tasks until her litter's weaning, only to "Record as done". */
export type WorkState = 'overdue' | 'due-today' | 'upcoming' | 'completed' | 'ended'

export interface PlanWork {
  kind: 'plan'
  id: string
  record: VaccinationRecord
  sow: Sow
  /** Its scheduled date. */
  date: string
  state: WorkState
  /** Can be changed (her current cycle) — Mark done / Edit / Delete. */
  writable: boolean
  /** Mark done waits for this day (its timing window), else null. */
  notBefore: string | null
  /** For the Completed list (newest first). */
  doneKey: string
}

export interface HeatWork {
  kind: 'heat'
  id: string
  heat: HeatWindowEntry
  breeding: Breeding
  date: string
  state: WorkState
  doneKey: string
}

export type OwnerWork = PlanWork | HeatWork

/** Same rule as the Calendar: only her current cycle's plan can be changed. */
export function planWritable(
  record: VaccinationRecord,
  breedings: Breeding[],
  today: string,
  // Kept so callers can pass every plan (no longer needed for the rule).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _records: VaccinationRecord[] = [],
): boolean {
  // Not needed any more (pregnancy lost, sow died, piglets sold…): history.
  if (record.notNeededReason) return false
  const hers = breedings.filter((b) => b.sowId === record.sowId)
  const life = sowLifecycleOf(hers, today)
  // Her last litter's care (hers and the piglets') stays open until Day 37,
  // even once weaned or bred again — Flushing until she's bred again (same
  // rule as the server).
  const litter = litterCareOf(hers, today)
  if (litter && litter.id === record.breedingId) {
    if (isLitterCare(record, litter.farrowingDate)) return true
    if (isFlushingPlan(record) && !hers.some((b) => !b.completed)) return true
  }
  return (
    (life.status === 'lactating' || (life.status === 'gestation' && record.type === 'sow')) &&
    life.breeding?.id === record.breedingId
  )
}

/** Her litter's care left open once it can't be done any more (its Weaning
 *  was marked done): kept on Tasks until weaning, only to "Record as done".
 *  Flushing after she's bred again isn't needed — never listed. */
export function endedUntilWeaning(
  record: VaccinationRecord,
  breedings: Breeding[],
  today: string,
  records: VaccinationRecord[] = [],
): boolean {
  if (record.completed || record.notNeededReason || !record.scheduledDate || flushingNotNeeded(record, breedings)) {
    return false
  }
  const hers = breedings.filter((b) => b.sowId === record.sowId)
  const litter = litterCareOf(hers, today)
  return Boolean(litter) && litter!.id === record.breedingId && !planWritable(record, breedings, today, records)
}

/** The date its timing is counted from (her farrowing, else expected). */
export function planRefDate(record: VaccinationRecord, breedings: Breeding[]): string | null {
  const b = record.breedingId ? breedings.find((x) => x.id === record.breedingId) : null
  return b ? (b.completed && b.farrowingDate ? b.farrowingDate : b.expectedFarrowingDate) : null
}

const dateState = (date: string, today: string): WorkState =>
  date < today ? 'overdue' : date === today ? 'due-today' : 'upcoming'

/** Planned vaccines / medications / practices that aren't anyone's task:
 *  open ones of her current cycle, and done ones. Her pen cleaning / pen
 *  move belongs to whoever farrows her: with `caretakerId`, only those of
 *  the sows that caretaker farrows (their work — as on their phone);
 *  without, the Owner's — not those of a sow a caretaker farrows. */
export function ownerPlanWork(
  records: VaccinationRecord[],
  sows: Sow[],
  breedings: Breeding[],
  today: string,
  caretakerId?: string,
): PlanWork[] {
  const out: PlanWork[] = []
  for (const record of records) {
    // Given to someone as a task: the task is the item (mine are already
    // on the page; a caretaker's is theirs).
    if (record.task || !record.scheduledDate) continue
    // Her pen cleaning / pen move when a caretaker farrows her: theirs.
    const cycle = breedings.find((b) => b.id === record.breedingId)
    const handedTo = cycle && !cycle.completed ? (cycle.farrowingCaretakerId ?? null) : null
    if (caretakerId ? !isPenPrep(record) || handedTo !== caretakerId : isPenPrep(record) && handedTo) continue
    const sow = sows.find((s) => s.id === record.sowId)
    if (!sow) continue
    if (isMissedBeforeFarrowing(record, breedings.find((b) => b.id === record.breedingId))) continue
    // Dated from her actual farrowing day — not a task until she farrows.
    if (waitsForFarrowingDay(record, cycle)) continue
    const writable = planWritable(record, breedings, today, records)
    const ended = !writable && endedUntilWeaning(record, breedings, today, records)
    if (!record.completed && !writable && !ended) continue
    const from = record.completed ? null : completableFromOf(record, planRefDate(record, breedings))
    out.push({
      kind: 'plan',
      id: `plan-${record.id}`,
      record,
      sow,
      date: record.scheduledDate,
      state: record.completed ? 'completed' : ended ? 'ended' : dateState(record.scheduledDate, today),
      writable,
      notBefore: from && from > today ? from : null,
      doneKey: record.completedDate ?? '',
    })
  }
  return out
}

/** Heat check windows that aren't anyone's task (a check with a Heat Check
 *  task — mine or a caretaker's — shows that task instead; her other check
 *  still shows here). */
export function ownerHeatWork(
  breedings: Breeding[],
  checks: PregnancyCheck[],
  allTasks: Task[],
  today: string,
): HeatWork[] {
  return heatWindowEntries(breedings, checks, new Set(), today).flatMap((heat): HeatWork[] => {
    const breeding = breedings.find((b) => b.id === heat.breedingId)
    if (!breeding) return []
    const hasTask = allTasks.some(
      (t) =>
        isHeatCheckTask(t) &&
        t.sowId === heat.sowId &&
        t.dueDate >= breeding.breedingDate &&
        heatTaskWindow(t, breedings, checks, today)?.round === heat.round,
    )
    if (hasTask) return []
    const state: WorkState =
      heat.state === 'done'
        ? 'completed'
        : heat.state === 'missed'
          ? 'overdue'
          : heat.state === 'due'
            ? 'due-today'
            : 'upcoming'
    return [{ kind: 'heat', id: heat.id, heat, breeding, date: heat.date, state, doneKey: heat.date }]
  })
}

/** The Tasks page's category filter: plans are "Vaccination, Medication &
 *  Practice", heat checks "Heat Check". */
export const workCategoryOf = (w: OwnerWork): 'vaccination' | 'heat-check' =>
  w.kind === 'plan' ? 'vaccination' : 'heat-check'
