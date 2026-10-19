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
 * key), or null when it can: only an active (not archived) sow. Any caretaker
 * can be given any sow (no sow assignment any more); any other task keeps
 * free selection (always null). `caretakerId` is kept for callers.
 */
export function taskSowIneligibility(
  sow: Sow,
  healthAssessment: boolean,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- callers still pass the chosen caretaker
  _caretakerId?: string | null,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- callers still pass her stage
  _stage?: SowStage | null,
): Extract<TranslationKey, 'healthSowNotInGestation' | 'healthSowAwaitingCheck'> | null {
  if (!healthAssessment) return null
  if (sow.archived) return 'healthSowNotInGestation'
  return null
}
