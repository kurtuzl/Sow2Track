import { PIGLET_COLS, SOW_COLS, timingLabelOf } from './vaccinationTimeline'
import type { Sow, Task, TaskVaccinationRecordSummary, VaccinationRecord } from './types'

/** A task for one planned vaccine / medication / practice of its sow:
 *  completing or undoing it completes or undoes the plan too, and its due
 *  date is the plan's date (same rules as the server). */
export const VACCINATION_RECORD_ACTION = 'vaccination_record' as const

/** Its own task category: choosing it means choosing one plan of one sow. */
export const VACCINATION_CATEGORY = 'vaccination' as const

export const isVaccinationRecordTask = (task: Pick<Task, 'action'>): boolean =>
  task.action === VACCINATION_RECORD_ACTION

/** "3 weeks before" / "Day 3" — the plan's timing column, if it has one. */
export function planTimingLabel(plan: Pick<TaskVaccinationRecordSummary, 'type' | 'timingKey'>): string | null {
  if (!plan.timingKey) return null
  return timingLabelOf(plan.type === 'piglet' ? PIGLET_COLS : SOW_COLS, plan.timingKey)
}

/** The task's default title: "Give Mycoplasma Vaccine — SW-001". */
export const vaxTaskTitleParams = (plan: Pick<VaccinationRecord, 'name'>, sow: Pick<Sow, 'tagId'> | undefined) => ({
  name: plan.name,
  sow: sow?.tagId ?? '',
})
