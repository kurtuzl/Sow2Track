import type { TranslationKey } from './i18n/translations'

/** How many farrowings are recorded in the app for her, in plain words
 *  (under her name on the sow card). Only what's recorded — she may have
 *  farrowed before she was registered — so never "first-time mother".
 *  Same as Mobile. */
export function parityLabel(
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
  farrowings: number,
): string {
  if (farrowings <= 0) return t('parityNone')
  return farrowings === 1 ? t('parityOne') : t('parityMany', { n: farrowings })
}
