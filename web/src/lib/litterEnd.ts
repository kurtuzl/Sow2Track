import type { Breeding, LitterEndReason, LitterEndWhy, LitterTakenTo } from './types'
import type { TranslationKey } from './i18n/translations'

/** Why her litter ended — weaned (normal), all died, or gone early (sold or
 *  moved) — with its words on the choice. */
export const LITTER_END_CHOICES: { value: Exclude<LitterEndReason, 'fostered'>; labelKey: TranslationKey }[] = [
  { value: 'weaned', labelKey: 'litterEndWeaned' },
  { value: 'died', labelKey: 'litterChoiceDied' },
  { value: 'gone', labelKey: 'litterEndGone' },
]

/** "Weaned Oct 26, 2026", "All died …", "Gone early …" — the main line. */
export function litterEndSummaryKey(reason: LitterEndReason | null | undefined): TranslationKey {
  return reason === 'died'
    ? 'litterEndSummaryDied'
    : reason === 'gone'
      ? 'litterEndSummaryGone'
      : reason === 'fostered'
        ? 'litterEndSummaryFostered'
        : 'litterEndSummaryWeaned'
}

/** Taken from her: where the piglets went, in words. */
export const LITTER_TAKEN_TO_KEYS: Record<LitterTakenTo, TranslationKey> = {
  bottle: 'litterTakenBottle',
  sow: 'litterTakenSow',
  farm: 'litterTakenFarm',
  'with-her': 'litterTakenWithHer',
}

/** Taken from her (older records, archiving): why, in words. */
export const LITTER_END_WHY_KEYS: Record<LitterEndWhy, TranslationKey> = {
  'no-milk': 'litterWhyNoMilk',
  sick: 'litterWhySick',
  'sow-died': 'litterWhySowDied',
  crushing: 'litterWhyCrushing',
  weak: 'litterDiedWhyWeak',
  other: 'litterDiedWhyOther',
  crushed: 'litterDiedWhyCrushed',
  diarrhea: 'litterDiedWhyDiarrhea',
  cold: 'litterDiedWhyCold',
  sold: 'litterGoneSold',
  'to-sow': 'litterGoneToSow',
  bottle: 'litterGoneBottle',
}

/** All died: why — one reason each; "Other" is typed. */
export const LITTER_DIED_WHY: { value: LitterEndWhy; key: TranslationKey }[] = [
  { value: 'crushed', key: 'litterDiedWhyCrushed' },
  { value: 'diarrhea', key: 'litterDiedWhyDiarrhea' },
  { value: 'sick', key: 'litterDiedWhySick' },
  { value: 'weak', key: 'litterDiedWhyWeak' },
  { value: 'cold', key: 'litterDiedWhyCold' },
  { value: 'other', key: 'litterDiedWhyOther' },
]

/** Gone early: what happened — one each; "Other" is typed (e.g. given to
 *  another sow). Older records may still say "to-sow" (shown, not offered). */
export const LITTER_GONE_WHY: { value: LitterEndWhy; key: TranslationKey }[] = [
  { value: 'sold', key: 'litterGoneSold' },
  { value: 'bottle', key: 'litterGoneBottle' },
  { value: 'other', key: 'litterDiedWhyOther' },
]

/** The typed "Other" reason / Gone early note. */
export const LITTER_NOTE_MAX = 120

/** Her heat after her piglets are done (ended [endDate], after [nursedDays]
 *  of nursing): nursed 21+ days → her first heat, 4–7 days after; less →
 *  better to wait for her second heat, 25–28 days after. [short] writes a
 *  date ("Nov 23"); the range reads "Nov 23–26" within a month. */
export function heatAfterLitter(
  endDate: string,
  nursedDays: number,
  short: (iso: string) => string,
): { soon: boolean; date: string } {
  const soon = nursedDays >= 21
  const shift = (n: number) => {
    const d = new Date(`${endDate}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + n)
    return d.toISOString().slice(0, 10)
  }
  const from = shift(soon ? 4 : 25)
  const to = shift(soon ? 7 : 28)
  const date = from.slice(0, 7) === to.slice(0, 7) ? `${short(from)}–${Number(to.slice(8))}` : `${short(from)}–${short(to)}`
  return { soon, date }
}

/** The small line under it: "10 of 12 weaned", "Crushed", "Sold", the typed
 *  "Other" in quotes, or (older records) where they went and why. */
export function litterEndDetails(b: Breeding, t: (key: TranslationKey, vars?: Record<string, string | number>) => string): string {
  const parts: string[] = []
  if (b.litterEndReason === 'weaned' && b.weanedCount != null)
    parts.push(t('litterHistCount', { n: b.weanedCount, total: b.bornAlive ?? 0 }))
  if (b.litterEndReason === 'died' || b.litterEndReason === 'gone') {
    // Older "gone" records kept only a typed note.
    if (b.litterEndNote && (b.litterEndWhy === 'other' || !b.litterEndWhy)) parts.push(`"${b.litterEndNote}"`)
    else if (b.litterEndWhy === 'sick') parts.push(t('litterDiedWhySick'))
    else if (b.litterEndWhy && b.litterEndWhy !== 'other') parts.push(t(LITTER_END_WHY_KEYS[b.litterEndWhy]))
  }
  if (b.litterEndReason === 'fostered') {
    if (b.litterTakenTo === 'sow' && b.litterTakenSowTag) parts.push(t('litterHistToSow', { sow: b.litterTakenSowTag }))
    else if (b.litterTakenTo) parts.push(t(LITTER_TAKEN_TO_KEYS[b.litterTakenTo]))
    if (b.litterEndWhy) parts.push(t(LITTER_END_WHY_KEYS[b.litterEndWhy]))
  }
  return parts.join(' · ')
}
