import { addDaysToDate, isWeaningPlan as isWeaningRecord, LACTATION_WINDOW_DAYS, PLANNED_WEANING_DAYS, SOW_AFTER_COLS } from './vaccinationTimeline'
import type { Breeding, VaccinationRecord } from './types'

// A litter's care belongs to the litter, not the cycle: her after-farrowing
// care and the piglets' care stay open until weaning, even if she's bred
// again before that. Same rule as the server (utils/vaccinationRules.js)
// and Mobile (core/litter_care.dart).

/** The Weaning practice (sow "30 days after" / piglet "Day 30"). */
export const WEANING_KEYS = ['30d-af', 'd30']
/** Flushing — feeding her up before breeding (sow "Days 31–35"). */
export const FLUSHING_KEY = '35d-af'

type CareLike = Pick<VaccinationRecord, 'type' | 'category' | 'timingKey' | 'scheduledDate'> & { name?: string }

export function isWeaningPlan(r: CareLike & { name?: string }): boolean {
  return isWeaningRecord(r)
}

export function isFlushingPlan(r: Pick<VaccinationRecord, 'type' | 'timingKey'>): boolean {
  return r.type === 'sow' && r.timingKey === FLUSHING_KEY
}

/** The day her litter's Weaning was marked done, else null. */
export function litterWeanedOn(breedingId: string, records: VaccinationRecord[]): string | null {
  const done = records
    .filter((r) => r.breedingId === breedingId && r.completed && isWeaningPlan(r))
    .map((r) => r.completedDate ?? '')
    .sort()
  return done.length > 0 ? done[0] || null : null
}

/** One weaning date everywhere: her litter's Weaning (the day it was done,
 *  else its planned day), else farrowing + 37 days. */
export function litterWeaningDate(
  litter: Pick<Breeding, 'id' | 'farrowingDate' | 'weanedOn'>,
  records: VaccinationRecord[],
): string | null {
  const weaned = litter.weanedOn ?? litterWeanedOn(litter.id, records)
  if (weaned) return weaned
  const plan = records
    .filter((r) => r.breedingId === litter.id && !r.completed && isWeaningPlan(r) && r.scheduledDate)
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'sow' ? -1 : 1))[0]
  if (plan?.scheduledDate) return plan.scheduledDate
  return litter.farrowingDate ? addDaysToDate(litter.farrowingDate, PLANNED_WEANING_DAYS) : null
}

/** A litter's care: a piglet plan, or her own after-farrowing care (an After
 *  Farrowing column, or Other care dated from farrowing on) — never Flushing,
 *  which she doesn't need once she's bred again. */
export function isLitterCare(r: CareLike, farrowingDate: string | null | undefined): boolean {
  if (r.type === 'piglet') return true
  if (r.type !== 'sow' || isFlushingPlan(r)) return false
  if (r.timingKey) return AFTER_KEYS.has(r.timingKey)
  return Boolean(r.scheduledDate && farrowingDate && r.scheduledDate >= farrowingDate)
}

/** Flushing of a litter she has been bred again after: not needed. */
export function flushingNotNeeded(
  record: Pick<VaccinationRecord, 'completed' | 'type' | 'timingKey' | 'breedingId' | 'sowId'>,
  breedings: Breeding[],
): boolean {
  if (record.completed || !isFlushingPlan(record)) return false
  const cycle = breedings.find((b) => b.id === record.breedingId)
  if (!cycle?.farrowingDate) return false
  return breedings.some((b) => b.sowId === record.sowId && b.id !== cycle.id && b.breedingDate >= cycle.farrowingDate!)
}

/** Why she can't be bred on that date — one cycle at a time: only after her
 *  litter is weaned (or 37 days after farrowing). No live piglets: nothing
 *  to wean. Null when she can. Same rule as the server (nursingBreedError). */
export interface BreedBlock {
  reason: 'STILL_NURSING' | 'BEFORE_WEANING'
  /** Her latest farrowing (the litter). */
  litter: Breeding
}

export function breedBlockOf(breedings: Breeding[], sowId: string, breedingDate: string): BreedBlock | null {
  const litter = breedings
    .filter((b) => b.sowId === sowId && b.farrowingDate)
    .sort((x, y) => (x.farrowingDate! < y.farrowingDate! ? 1 : -1))[0]
  if (!litter?.farrowingDate || (litter.bornAlive ?? 0) === 0) return null
  if (litter.weanedOn) return breedingDate < litter.weanedOn ? { reason: 'BEFORE_WEANING', litter } : null
  if (breedingDate > addDaysToDate(litter.farrowingDate, LACTATION_WINDOW_DAYS)) return null
  return { reason: 'STILL_NURSING', litter }
}

const AFTER_KEYS = new Set(SOW_AFTER_COLS.map((c) => c.key))
