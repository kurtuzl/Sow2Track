import type { TranslationKey } from './i18n/translations'
import type { Sow, Task, TaskCategory } from './types'

/** The Health Monitoring category — the only one a Health Assessment task can use. */
export const HEALTH_MONITORING_CATEGORY: TaskCategory = 'health-monitoring'

/** A Health Assessment task: completed by submitting its sow's Health Risk
 *  Assessment, never by ticking it. */
export const isHealthAssessmentTask = (task: Pick<Task, 'action'>): boolean =>
  task.action === 'health_assessment'

/** Why the current selection can't be a Health Assessment task, or null when
 *  it can: it needs at least one related sow (an active one of the farm). Any
 *  caretaker can be given it, or the Owner keeps it (no sow assignment any
 *  more — the backend enforces the same). */
export function healthAssessmentTaskError(
  sows: Sow[],
  sowIds: string[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- callers still pass the chosen caretaker
  _caretakerId: string | null,
): { key: TranslationKey; sow?: string } | null {
  if (sowIds.length === 0) return { key: 'healthAssessmentTaskNeedsSow' }
  for (const id of sowIds) {
    const sow = sows.find((s) => s.id === id)
    if (!sow || sow.archived) return { key: 'healthAssessmentTaskWrongCaretaker', sow: sow?.tagId ?? '' }
  }
  return null
}
