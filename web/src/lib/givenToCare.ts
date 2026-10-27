import { vaccinationRecordApi } from './api/vaccinationRecords'
import { getTodayString } from './dates'
import { MEDICINE_KEY, VITAMINS_KEY, givenOf } from './actionTaken'
import type { TranslationKey } from './i18n/translations'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** "Also add to her care records": what was given becomes a care record
 *  done today (Vaccination & Care) — only for her current cycle In
 *  Gestation / After Farrowing. Returns whether one was added. */
export async function addGivenToCare(
  actionText: string,
  where: { sowId: string; breedingId: string; completedBy?: string },
  t: T,
): Promise<boolean> {
  const g = givenOf(actionText, t)
  if (!g.medicine && !g.vitamins) return false
  const name =
    g.given || [g.medicine ? t(MEDICINE_KEY) : '', g.vitamins ? t(VITAMINS_KEY) : ''].filter(Boolean).join(', ')
  await vaccinationRecordApi.create({
    sowId: where.sowId,
    breedingId: where.breedingId,
    type: 'sow',
    category: 'medication',
    name,
    isAdHoc: true,
    completedDate: getTodayString(),
    completedBy: where.completedBy || undefined,
    completionNotes: t('givenCareNote'),
  })
  return true
}
