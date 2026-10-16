import { addDaysToDate, LACTATION_WINDOW_DAYS, SOW_AFTER_COLS } from './vaccinationTimeline'
import type { Breeding, VaccinationRecord } from './types'

/** Breeding her again while her last litter is still nursing (≤ 37 days
 *  after farrowing): what care is still open. Her piglets' care stays open
 *  until weaning; her own after-farrowing care closes (it can still be
 *  recorded as done). Null when she has no nursing litter on that date. */
export interface LitterCareOnBreeding {
  weaning: string
  pigletOpen: number
  sowOpen: number
}

const AFTER_KEYS = new Set(SOW_AFTER_COLS.map((c) => c.key))

export function litterCareOnBreeding(
  breedings: Breeding[],
  records: VaccinationRecord[],
  sowId: string,
  breedingDate: string,
): LitterCareOnBreeding | null {
  const litter = breedings
    .filter((b) => b.sowId === sowId && b.completed && b.farrowingDate && b.farrowingDate <= breedingDate)
    .sort((a, b) => (a.farrowingDate! < b.farrowingDate! ? 1 : -1))[0]
  if (!litter?.farrowingDate) return null
  const weaning = addDaysToDate(litter.farrowingDate, LACTATION_WINDOW_DAYS)
  if (breedingDate > weaning) return null
  const open = records.filter((r) => r.breedingId === litter.id && !r.completed)
  return {
    weaning,
    pigletOpen: open.filter((r) => r.type === 'piglet').length,
    sowOpen: open.filter(
      (r) =>
        r.type === 'sow' &&
        ((r.timingKey && AFTER_KEYS.has(r.timingKey)) ||
          (!r.timingKey && Boolean(r.scheduledDate) && r.scheduledDate! >= litter.farrowingDate!)),
    ).length,
  }
}
