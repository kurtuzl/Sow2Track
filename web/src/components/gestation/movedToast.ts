import type { TranslationKey } from '../../lib/i18n/translations'
import type { BreedingEditMoved } from '../../lib/types'

/** "Saved · 4 care items moved 3 days earlier" after an edit, or null when
 *  nothing moved. */
export function movedToast(
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
  moved: BreedingEditMoved | undefined,
): string | null {
  if (!moved || !moved.days) return null
  const n = moved.plans + moved.heatTasks
  if (n === 0) return null
  const d = Math.abs(moved.days)
  const move = t(moved.days < 0 ? (d === 1 ? 'oneDayEarlier' : 'nDaysEarlier') : d === 1 ? 'oneDayLater' : 'nDaysLater', { n: d })
  return t('editMovedToast', { n, move })
}
