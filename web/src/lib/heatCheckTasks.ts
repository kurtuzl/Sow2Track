import type { SowStage } from './vaccinationTimeline'
import type { Sow, Task, TaskCategory } from './types'
import type { TranslationKey } from './i18n/translations'
import { dayOf, SECOND_WINDOW } from './pregnancyCheck'

/** The Heat Check category — the only one a Heat Check task can use. */
export const HEAT_CHECK_CATEGORY: TaskCategory = 'heat-check'

/** A Heat Check task: completed by recording the heat check for its sow,
 *  never by ticking it (same as the server). */
export const isHeatCheckTask = (task: Pick<Task, 'action'>): boolean => task.action === 'heat_check'

/** Which heat check a task due on `dueDate` is for: Day 38 on = the 2nd
 *  (same as the server). */
export const heatRoundOfDue = (breedingDate: string, dueDate: string): 1 | 2 =>
  dayOf(breedingDate, dueDate) >= SECOND_WINDOW.from ? 2 : 1

/** "1st heat check - Bella" / "2nd heat check - Bella". */
export const heatTaskTitle = (
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
  sow: string,
  round: 1 | 2,
): string => t('heatCheckTaskRoundTitle', { round: t(round === 2 ? 'heatRowSecond' : 'heatRowFirst'), sow })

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
