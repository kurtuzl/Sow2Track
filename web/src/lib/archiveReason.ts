import type { ArchiveReason, ArchiveWhy, Sow } from './types'
import type { TranslationKey } from './i18n/translations'

/** "Why is she leaving?" when archiving a sow — in this order. Same as Mobile. */
export const ARCHIVE_REASONS: ArchiveReason[] = ['sold', 'culled', 'died', 'other']

export const ARCHIVE_REASON_KEY: Record<ArchiveReason, TranslationKey> = {
  sold: 'archiveReasonSold',
  culled: 'archiveReasonCulled',
  died: 'archiveReasonDied',
  other: 'archiveReasonOther',
}

/** "What happened?" (optional) — the choices for Died and Culled, in this
 *  order. Same as the server and Mobile. */
export const ARCHIVE_WHYS: Partial<Record<ArchiveReason, ArchiveWhy[]>> = {
  died: ['sick', 'birth', 'injured', 'heat', 'unknown', 'other'],
  culled: ['old', 'small-litters', 'not-pregnant', 'legs', 'sick', 'other'],
}

export const ARCHIVE_WHY_KEY: Record<ArchiveWhy, TranslationKey> = {
  sick: 'archiveWhySick',
  birth: 'archiveWhyBirth',
  injured: 'archiveWhyInjured',
  heat: 'archiveWhyHeat',
  unknown: 'archiveWhyUnknown',
  old: 'archiveWhyOld',
  'small-litters': 'archiveWhySmallLitters',
  'not-pregnant': 'archiveWhyNotPregnant',
  legs: 'archiveWhyLegs',
  other: 'archiveWhyOther',
}

/** "When did she die?" — the date's label for each reason. */
export const ARCHIVE_WHEN_KEY: Record<ArchiveReason, TranslationKey> = {
  died: 'archiveWhenDied',
  sold: 'archiveWhenSold',
  culled: 'archiveWhenCulled',
  other: 'archiveWhenOther',
}

/** "Died" / "Sold" / "Culled" / "Left" — before her date. */
const LEFT_KEY: Record<ArchiveReason, TranslationKey> = {
  died: 'archiveReasonDied',
  sold: 'archiveReasonSold',
  culled: 'archiveReasonCulled',
  other: 'archiveLeft',
}

/**
 * How an archived sow left, in one line: "Died Nov 3, 2026 · Sick" (+ the
 * note when [withNote]). Archived before the date was asked: her archive
 * day ("Archived Nov 7, 2026 · Died").
 */
export function archiveLine(
  sow: Sow,
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
  fmt: (date: string) => string,
  withNote = false,
): string {
  const reason = sow.archiveReason ?? null
  const parts: string[] = []
  if (sow.leftOn && reason) parts.push(`${t(LEFT_KEY[reason])} ${fmt(sow.leftOn)}`)
  else {
    if (sow.archivedAt) parts.push(t('archivedOn', { date: fmt(sow.archivedAt) }))
    if (reason) parts.push(t(ARCHIVE_REASON_KEY[reason]))
  }
  // "Other": what was typed instead of the word "Other".
  const typedWhy = sow.archiveWhy === 'other' && sow.archiveNote
  if (typedWhy) parts.push(sow.archiveNote!)
  else if (sow.archiveWhy) parts.push(t(ARCHIVE_WHY_KEY[sow.archiveWhy]))
  if (withNote && sow.archiveNote && !typedWhy) parts.push(sow.archiveNote)
  return parts.join(' · ')
}
