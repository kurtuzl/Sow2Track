import type { TranslationKey } from './i18n/translations'
import type { Breeding } from './types'
import { daysBetween, isWeanedBy } from './vaccinationTimeline'

// One status name per cycle, everywhere (Awaiting Check / In Gestation /
// Unsuccessful / Nursing / Weaned / Farrowed).
export function cycleStatusOf(breeding: Breeding, today: string): { key: TranslationKey; cls: string; dot: string } {
  if (!breeding.completed) {
    if (breeding.pregnancyStatus === 'pending') return { key: 'cycleStatusAwaiting', cls: 'bg-amber-100 text-amber-800', dot: 'bg-amber-600' }
    if (breeding.pregnancyStatus === 'unsuccessful') {
      // Pregnant, then lost — not the same as a breeding that never took.
      const last = breeding.breedingAttempts[breeding.breedingAttempts.length - 1]
      return {
        key: last?.lostDate ? 'cyclePregnancyLost' : 'unsuccessful',
        cls: 'bg-red-100 text-red-800',
        dot: 'bg-red-600',
      }
    }
    return { key: 'inGestation', cls: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' }
  }
  if (breeding.weanedOn) return { key: 'cycleStatusWeaned', cls: 'bg-neutral-100 text-neutral-700', dot: 'bg-neutral-500' }
  if (breeding.farrowingDate && !isWeanedBy(breeding, today) && daysBetween(breeding.farrowingDate, today) <= 37)
    return { key: 'cycleStatusNursing', cls: 'bg-pink-100 text-pink-800', dot: 'bg-pink-600' }
  return { key: 'cycleStatusFarrowed', cls: 'bg-neutral-100 text-neutral-700', dot: 'bg-neutral-500' }
}
