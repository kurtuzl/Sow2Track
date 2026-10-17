import { timingLabelOf, type TimelineCol } from './vaccinationTimeline'
import type { VaccinationCategory, VaccinationRecord, VaccinationRecordType } from './types'

/**
 * Recommended Schedule — a static, editable configuration of suggested
 * health-schedule entries, keyed to the existing SOW_COLS/PIGLET_COLS
 * timeline slots (see `vaccinationTimeline.ts`). These are display-only
 * suggestions, never written to `vaccination_records` until the user
 * explicitly applies them (per-item "+ Add" or the bulk "Apply Recommended
 * Schedule" action in VaccinationTab.tsx).
 *
 * Sourced from the reference pig vaccination/medication record the user
 * supplied — this is ONE example protocol, not a universally-correct
 * veterinary standard. Farms should be able to adjust this list; it is
 * deliberately kept as a single flat array here (not scattered across
 * components) so that changing the protocol later means editing this file
 * only.
 */
export interface RecommendedVaxItem {
  /** Must match a real SOW_COLS/PIGLET_COLS key — the existing timeline
   *  slot this suggestion belongs to. */
  timingKey: string
  name: string
  category: VaccinationCategory
  type: VaccinationRecordType
}

export const RECOMMENDED_SOW_SCHEDULE: RecommendedVaxItem[] = [
  { timingKey: '4w-bf', name: 'E. coli Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '3w-bf', name: 'Mycoplasma Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '2w-bf', name: 'Mycoplasma E. coli Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '10d-bf', name: 'Deworming', category: 'medication', type: 'sow' },
  { timingKey: '7d-bf', name: 'Transfer to Farrowing Pen', category: 'practice', type: 'sow' },
  { timingKey: 'farrowing', name: 'Antibiotic Injection', category: 'medication', type: 'sow' },
  { timingKey: '1w-af', name: 'Mycoplasma Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '2w-af', name: 'Parvo/Lepto Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '4w-af', name: 'Hog Cholera Vaccine', category: 'vaccine', type: 'sow' },
  { timingKey: '30d-af', name: 'Deworming', category: 'medication', type: 'sow' },
  { timingKey: '35d-af', name: 'Flushing', category: 'practice', type: 'sow' },
]

export const RECOMMENDED_PIGLET_SCHEDULE: RecommendedVaxItem[] = [
  { timingKey: 'birth', name: 'Teeth Cutting', category: 'practice', type: 'piglet' },
  { timingKey: 'birth', name: 'Tail Docking', category: 'practice', type: 'piglet' },
  { timingKey: 'd3', name: 'Iron Injection', category: 'medication', type: 'piglet' },
  { timingKey: 'd7', name: 'Mycoplasma Vaccine', category: 'vaccine', type: 'piglet' },
  { timingKey: 'd10', name: 'Iron Injection', category: 'medication', type: 'piglet' },
  { timingKey: 'd14', name: 'Castration', category: 'practice', type: 'piglet' },
  { timingKey: 'd21', name: 'PRRS Vaccine', category: 'vaccine', type: 'piglet' },
  { timingKey: 'd21', name: 'PCV Vaccine', category: 'vaccine', type: 'piglet' },
  { timingKey: 'd24', name: 'PRDC Vaccine', category: 'vaccine', type: 'piglet' },
  { timingKey: 'd28', name: 'Hog Cholera Vaccine', category: 'vaccine', type: 'piglet' },
  { timingKey: 'd37', name: 'Deworming', category: 'medication', type: 'piglet' },
]

/** The recommended items that don't yet have a matching real record among
 *  `records` (matched by `timingKey` + exact `name`, scoped to whichever
 *  breeding/litter `records` was already filtered to by the caller). Once a
 *  recommendation is applied, this naturally stops returning it — the same
 *  real record just satisfies the match. */
/** The recommendations for one timeline slot (e.g. "1 week after") —
 *  offered as one-tap choices when adding a record there. The farrowing
 *  pen move is left out: the system plans it on its own. */
export function slotRecommendations(type: 'sow' | 'piglet', timingKey: string): RecommendedVaxItem[] {
  const list = type === 'piglet' ? RECOMMENDED_PIGLET_SCHEDULE : RECOMMENDED_SOW_SCHEDULE
  return list.filter((i) => i.timingKey === timingKey && i.name !== 'Transfer to Farrowing Pen')
}

/** The suggested Farrowing Day care not already planned for this cycle —
 *  asked on the Farrowing Result form anyway (never pre-ticked). Same list
 *  as the server's FARROWING_DAY_SUGGESTIONS. */
export function farrowingDaySuggestions(plan: Pick<VaccinationRecord, 'name'>[]): RecommendedVaxItem[] {
  const planned = new Set(plan.map((r) => r.name.trim().toLowerCase()))
  return slotRecommendations('sow', 'farrowing').filter((i) => !planned.has(i.name.toLowerCase()))
}

export function pendingRecommendations(
  schedule: RecommendedVaxItem[],
  records: Pick<VaccinationRecord, 'timingKey' | 'name'>[],
): RecommendedVaxItem[] {
  const existing = new Set(records.map((r) => `${r.timingKey ?? ''}::${r.name}`))
  return schedule.filter((item) => !existing.has(`${item.timingKey}::${item.name}`))
}

export interface RecommendedScheduleEntry {
  item: RecommendedVaxItem
  /** The slot's own display label, e.g. "4 Wks Before Farr." — resolved via
   *  `timingLabelOf` so the Recommended Schedule modal always matches the
   *  timeline's own wording for that slot. */
  timingLabel: string
}

export interface RecommendedScheduleGroup {
  /** A TimelineCol phase (e.g. "before", "farrowing", "after", "birth"…). */
  phase: string
  entries: RecommendedScheduleEntry[]
}

/** Groups pending recommendations by their column's own phase, in the
 *  timeline's own column order (consecutive same-phase columns collapse
 *  into one group) — the Recommended Schedule modal's "Before Farrowing /
 *  Farrowing / After Farrowing" (or Birth/Early/Mid/Late) sections. A
 *  column with no pending recommendation contributes nothing. */
export function groupPendingRecommendationsByPhase(
  cols: TimelineCol[],
  pending: RecommendedVaxItem[],
): RecommendedScheduleGroup[] {
  const groups: RecommendedScheduleGroup[] = []
  for (const col of cols) {
    const items = pending.filter((item) => item.timingKey === col.key)
    if (items.length === 0) continue
    const timingLabel = timingLabelOf(cols, col.key) ?? col.label
    const entries = items.map((item) => ({ item, timingLabel }))
    const last = groups[groups.length - 1]
    if (last && last.phase === col.phase) last.entries.push(...entries)
    else groups.push({ phase: col.phase, entries })
  }
  return groups
}
