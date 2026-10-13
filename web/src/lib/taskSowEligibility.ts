import type { TranslationKey } from './i18n/translations'
import type { SowStage } from './vaccinationTimeline'
import type { Sow } from './types'

/** Whether a sow can have a Health Risk Assessment now: every active (not
 *  archived) sow can, at any stage — In Gestation, After Farrowing, Open, or
 *  bred and waiting for her check. `stage` is kept for callers that pass it. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- callers still pass her stage
export const canBeAssessed = (sow: Sow, _stage?: SowStage | null): boolean => !sow.archived

/**
 * Why a sow can't be a Health Assessment task's related sow (a translation
 * key), or null when it can. A Health Assessment task is only for a
 * caretaker's own assigned sows (with a caretaker selected, only sows
 * assigned to that caretaker), and only for an active sow. Any other task
 * (the switch off, or another category) keeps free selection (always null).
 */
export function taskSowIneligibility(
  sow: Sow,
  healthAssessment: boolean,
  caretakerId: string | null | undefined,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- callers still pass her stage
  _stage?: SowStage | null,
): Extract<TranslationKey, 'sowNotThisCaretaker' | 'healthSowNotInGestation' | 'healthSowAwaitingCheck'> | null {
  if (!healthAssessment) return null
  if (caretakerId && sow.assignedTo !== caretakerId) return 'sowNotThisCaretaker'
  if (sow.archived) return 'healthSowNotInGestation'
  return null
}
