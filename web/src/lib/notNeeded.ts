import type { TranslationKey } from './i18n/translations'
import type { NotNeededReason, VaccinationRecord } from './types'

// Plans "Not needed" — never done, and not needed any more (pregnancy lost,
// sow died, piglets sold…). Kept in her history, folded under each section
// ("3 plans not needed"). Same reasons as the server (utils/careNotNeeded.js).

/** On the card: "Not needed · sow died". */
export const NOT_NEEDED_STATUS_KEY: Record<NotNeededReason, TranslationKey> = {
  'pregnancy-lost': 'vaxNotNeededPregnancyLost',
  'sow-archived': 'vaxNotNeededSowArchived',
  'sow-died': 'vaxNotNeededSowDied',
  'piglets-sold': 'vaxNotNeededPigletsSold',
  'piglets-gone': 'vaxNotNeededPigletsGone',
  'piglets-died': 'vaxNotNeededPigletsDied',
  'no-piglets': 'vaxNotNeededNoPiglets',
  'foster-litter': 'vaxNotNeededFosterLitter',
}

/** The tag on the folded row: "Sow died". */
export const NOT_NEEDED_TAG_KEY: Record<NotNeededReason, TranslationKey> = {
  'pregnancy-lost': 'vaxTagPregnancyLost',
  'sow-archived': 'vaxTagSowArchived',
  'sow-died': 'vaxTagSowDied',
  'piglets-sold': 'vaxTagPigletsSold',
  'piglets-gone': 'vaxTagPigletsGone',
  'piglets-died': 'vaxTagPigletsDied',
  'no-piglets': 'vaxTagNoPiglets',
  'foster-litter': 'vaxTagFosterLitter',
}

/** Never done, and not needed any more. */
export const isNotNeeded = (r: Pick<VaccinationRecord, 'completed' | 'notNeededReason'>): boolean =>
  !r.completed && Boolean(r.notNeededReason)

/** Her weaned piglets were marked sold (their plans left aren't needed). */
export const pigletsSoldFor = (breedingId: string, records: VaccinationRecord[]): boolean =>
  records.some((r) => r.breedingId === breedingId && r.type === 'piglet' && r.notNeededReason === 'piglets-sold')
