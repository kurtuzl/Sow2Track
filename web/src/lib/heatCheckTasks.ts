import type { SowStage } from './vaccinationTimeline'
import type { Sow, Task, TaskCategory } from './types'

/** The Heat Check category — the only one a Heat Check task can use. */
export const HEAT_CHECK_CATEGORY: TaskCategory = 'heat-check'

/** A Heat Check task: completed by recording the heat check for its sow,
 *  never by ticking it (same as the server). */
export const isHeatCheckTask = (task: Pick<Task, 'action'>): boolean => task.action === 'heat_check'

/** Why a sow can't be a Heat Check task's sow (a translation key), or null:
 *  she must be waiting for her pregnancy check. Any caretaker can be given it
 *  (no sow assignment any more); no caretaker = the Owner's own task. */
export function heatCheckSowIneligibility(
  sow: Sow,
  _caretakerId: string | null | undefined,
  stage: SowStage | null,
): 'heatSowNotWaiting' | null {
  if (sow.archived || stage !== 'awaiting') return 'heatSowNotWaiting'
  return null
}
