import type { TranslationKey } from './i18n/translations'
import type { SowListGroup } from './vaccinationTimeline'

/** The four groups, in the same order and colours as Sows & Boars. */
export const SOW_LIST_GROUPS: {
  group: SowListGroup
  label: TranslationKey
  empty: TranslationKey
  dot: string
  text: string
}[] = [
  { group: 'gestation', label: 'inGestation', empty: 'noAssignedSowsInGestation', dot: 'bg-emerald-500', text: 'text-emerald-600' },
  { group: 'awaiting', label: 'awaitingCheckGroup', empty: 'noAssignedSowsAwaiting', dot: 'bg-amber-500', text: 'text-amber-600' },
  { group: 'lactating', label: 'lactatingSectionTitle', empty: 'noAssignedSowsLactating', dot: 'bg-pink-500', text: 'text-pink-600' },
  { group: 'open', label: 'openStatus', empty: 'noAssignedSowsOpen', dot: 'bg-blue-500', text: 'text-blue-600' },
]
