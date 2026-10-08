import { HEALTH_MONITORING_CATEGORY } from './healthAssessmentTasks'
import type { TranslationKey } from './i18n/translations'
import type { Sow, TaskCategory } from './types'

/**
 * Why a sow can't be a Health Monitoring task's related sow (a translation
 * key), or null when it can. Health Assessment is only for a caretaker's own
 * assigned sows, and only while the sow has an active gestation:
 *  - with a caretaker selected, only sows assigned to that caretaker;
 *  - only sows In Gestation (Open sows have nothing to assess).
 * Every other category keeps free selection (always null).
 */
export function taskSowIneligibility(
  sow: Sow,
  category: TaskCategory,
  caretakerId: string | null | undefined,
): Extract<TranslationKey, 'sowNotThisCaretaker' | 'healthSowNotInGestation'> | null {
  if (category !== HEALTH_MONITORING_CATEGORY) return null
  if (caretakerId && sow.assignedTo !== caretakerId) return 'sowNotThisCaretaker'
  if (sow.status !== 'In Gestation') return 'healthSowNotInGestation'
  return null
}
