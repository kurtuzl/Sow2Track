import type { TranslationKey } from './i18n/translations'
import type { HealthAssessment } from './types'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/**
 * "Assessed By" value, from the viewer's point of view: "You" when the viewer
 * submitted it, otherwise the submitter's role + name — "Owner · Kurt" when
 * the farm owner submitted it, "Caretaker · Maria" otherwise. The role comes
 * from `submittedBy` vs. the assessment's `ownerId` (assessments carry no
 * role field of their own).
 */
export function assessedByText(
  assessment: Pick<HealthAssessment, 'submittedBy' | 'submittedByName' | 'ownerId'>,
  viewerUid: string | null | undefined,
  t: T,
): string {
  if (viewerUid && assessment.submittedBy === viewerUid) return t('assessedByYou')
  const name = assessment.submittedByName || '—'
  return assessment.ownerId && assessment.submittedBy === assessment.ownerId
    ? t('assessedByOwner', { name })
    : t('assessedByCaretaker', { name })
}
