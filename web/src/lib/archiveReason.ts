import type { ArchiveReason } from './types'
import type { TranslationKey } from './i18n/translations'

/** "Why is she leaving?" when archiving a sow — in this order. Same as Mobile. */
export const ARCHIVE_REASONS: ArchiveReason[] = ['sold', 'culled', 'died', 'other']

export const ARCHIVE_REASON_KEY: Record<ArchiveReason, TranslationKey> = {
  sold: 'archiveReasonSold',
  culled: 'archiveReasonCulled',
  died: 'archiveReasonDied',
  other: 'archiveReasonOther',
}
