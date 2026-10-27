import {
  completableFromOf,
  isDatedAtFarrowingKey,
  isMissedBeforeFarrowing,
  isPenPrep,
  isWeaningPlan,
  PIGLET_COLS,
  SOW_AFTER_COLS,
  SOW_COLS,
  timingLabelOf,
  vaxRecordStatus,
  type VaxStatus,
  type VaxStatusKind,
} from './vaccinationTimeline'
import type { Breeding, VaccinationRecord } from './types'

/** A sow's care (vaccines / medications / practices) for one breeding cycle,
 *  as shown on Sow Details and the sow cards — same status words as the
 *  Health page. */

export type CareGroup = 'before' | 'after' | 'piglets'

export interface CareItem {
  record: VaccinationRecord
  group: CareGroup
  timingLabel: string | null
  /** The planned date, else the day it was done. */
  date: string | null
  status: VaxStatus
}

const AFTER_KEYS = new Set(SOW_AFTER_COLS.map((c) => c.key))

/** Which section a record belongs to. A record on the schedule goes by its
 *  slot; one that isn't ("Other care", e.g. care recorded after the fact)
 *  goes by its date — on or after the day she farrowed is After Farrowing. */
export const careGroupOf = (
  record: Pick<VaccinationRecord, 'type' | 'timingKey' | 'scheduledDate' | 'completedDate'>,
  breeding?: Pick<Breeding, 'completed' | 'farrowingDate'> | null,
): CareGroup => {
  if (record.type === 'piglet') return 'piglets'
  if (record.timingKey) return AFTER_KEYS.has(record.timingKey) ? 'after' : 'before'
  const date = record.scheduledDate ?? record.completedDate
  const farrowed = breeding?.completed ? breeding.farrowingDate : null
  return date && farrowed && date >= farrowed ? 'after' : 'before'
}

/** Who planned it, as the Owner sees it: "Added by Kurtaker" when a
 *  caretaker added it, else "Added by you" (the Owner's own, or made before
 *  2026-10-11 when nobody was recorded). */
/** Who planned it: the system (the pen cleaning, the pen move, Weaning), a
 *  caretaker, or you. */
export const addedByLabelOf = (
  record: Pick<VaccinationRecord, 'createdByCaretakerName' | 'type' | 'timingKey' | 'name'>,
): { key: 'careAddedBy' | 'careAddedByYou' | 'careAddedAuto'; values?: { name: string } } =>
  isPenPrep(record) || isWeaningPlan(record)
    ? { key: 'careAddedAuto' }
    : record.createdByCaretakerName
      ? { key: 'careAddedBy', values: { name: record.createdByCaretakerName } }
      : { key: 'careAddedByYou' }

/** The cycle's records as care items, sorted by date. `past`: the cycle is
 *  over (view only) — anything never done is "Missed". */
export function careItemsOf(
  records: VaccinationRecord[],
  breeding: Breeding,
  today: string,
  { past = false }: { past?: boolean } = {},
): CareItem[] {
  const refDate = breeding.completed && breeding.farrowingDate ? breeding.farrowingDate : breeding.expectedFarrowingDate
  return records
    // Not needed any more: folded on Vaccination & Care, not a care item.
    .filter((r) => r.breedingId === breeding.id && !(!r.completed && r.notNeededReason))
    .map((record) => {
      const awaitingFarrowing =
        !record.completed && !breeding.completed && isDatedAtFarrowingKey(record.type, record.timingKey)
      const missed = !record.completed && (past || isMissedBeforeFarrowing(record, breeding))
      return {
        record,
        group: careGroupOf(record, breeding),
        timingLabel: record.timingKey
          ? timingLabelOf(record.type === 'piglet' ? PIGLET_COLS : SOW_COLS, record.timingKey)
          : null,
        date: record.scheduledDate ?? record.completedDate,
        status: vaxRecordStatus(record, {
          today,
          completableFrom: completableFromOf(record, refDate),
          awaitingFarrowing,
          missed,
        }),
      }
    })
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
}

export interface CareCounts {
  total: number
  done: number
  missed: number
  overdue: number
}

export function careCountsOf(items: CareItem[]): CareCounts {
  return {
    total: items.length,
    done: items.filter((i) => i.status.kind === 'done').length,
    missed: items.filter((i) => i.status.kind === 'missed').length,
    overdue: items.filter((i) => i.status.kind === 'overdue').length,
  }
}

/** What's next to do: the earliest open item with a date (overdue first by
 *  date order), else the first one waiting for farrowing. */
export function nextCareItem(items: CareItem[]): CareItem | null {
  const open = items.filter((i) => i.status.kind !== 'done' && i.status.kind !== 'missed')
  return open.find((i) => i.status.kind !== 'waiting') ?? open[0] ?? null
}

/** Status pill colours — same meaning as the Health page's cards. */
export const CARE_STATUS_TONE: Record<VaxStatusKind, string> = {
  done: 'bg-emerald-50 text-emerald-700',
  missed: 'bg-neutral-100 text-neutral-500',
  waiting: 'bg-pink-50 text-pink-700',
  overdue: 'bg-red-50 text-red-600',
  today: 'bg-amber-50 text-amber-700',
  dueSoon: 'bg-amber-50 text-amber-700',
  planned: 'bg-neutral-100 text-neutral-600',
}
