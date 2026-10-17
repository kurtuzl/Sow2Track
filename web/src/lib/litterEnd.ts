import type { LitterEndReason } from './types'
import type { TranslationKey } from './i18n/translations'

/** Why her litter ended — weaned (normal), all piglets died, or moved to
 *  another sow — with its words on the choice and on the button. */
export const LITTER_END_CHOICES: { value: LitterEndReason; labelKey: TranslationKey; buttonKey: TranslationKey }[] = [
  { value: 'weaned', labelKey: 'litterEndWeaned', buttonKey: 'recordWeaningButton' },
  { value: 'died', labelKey: 'litterEndDied', buttonKey: 'litterEndRecordDied' },
  { value: 'fostered', labelKey: 'litterEndFostered', buttonKey: 'litterEndRecordFostered' },
]

/** The button's words for the picked reason ("Record weaning", …). */
export function litterEndButtonKey(reason: LitterEndReason): TranslationKey {
  return LITTER_END_CHOICES.find((c) => c.value === reason)!.buttonKey
}

