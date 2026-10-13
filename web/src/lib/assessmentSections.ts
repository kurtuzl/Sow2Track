import type { TranslationKey } from './i18n/translations'
import type { HealthAssessment } from './types'

/** The part of her cycle an assessment was made in — the sections of a
 *  cycle's health history: during gestation (incl. bred, waiting for her
 *  check), after farrowing, and after weaning (Open). */
export type HistorySectionKey = 'gestation' | 'lactating' | 'open'

const SECTIONS: { key: HistorySectionKey; labelKey: TranslationKey }[] = [
  { key: 'gestation', labelKey: 'histSectionGestation' },
  { key: 'lactating', labelKey: 'histSectionAfterFarrowing' },
  { key: 'open', labelKey: 'histSectionOpen' },
]

export function sectionOf(a: Pick<HealthAssessment, 'stage' | 'daysAfterFarrowing'>): HistorySectionKey {
  const stage = a.stage ?? (a.daysAfterFarrowing != null ? 'lactating' : 'gestation')
  return stage === 'lactating' ? 'lactating' : stage === 'open' ? 'open' : 'gestation'
}

/** The assessments split into those sections, in cycle order (gestation →
 *  after farrowing → after weaning); each keeps the order it was given in.
 *  Empty sections are left out. */
export function groupBySection<T extends Pick<HealthAssessment, 'stage' | 'daysAfterFarrowing'>>(
  items: T[],
): { key: HistorySectionKey; labelKey: TranslationKey; items: T[] }[] {
  return SECTIONS.map((s) => ({ ...s, items: items.filter((a) => sectionOf(a) === s.key) })).filter(
    (s) => s.items.length > 0,
  )
}
