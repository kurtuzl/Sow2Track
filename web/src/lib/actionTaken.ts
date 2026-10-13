import type { TranslationKey } from './i18n/translations'
import type { HealthAssessment } from './types'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** Common follow-ups — tapping one adds it to the Action Taken text. */
export const ACTION_QUICK_PICKS: TranslationKey[] = [
  'actionPickInformedOwner',
  'actionPickCalledVet',
  'actionPickGaveMedication',
  'actionPickIsolatedSow',
  'actionPickIncreasedMonitoring',
  'actionPickChangedFeedWater',
]

/** Adds a quick pick to the draft (once), separated by "; ". */
export function addQuickPick(draft: string, pick: string): string {
  const current = draft.trim()
  if (!current) return pick
  if (current.toLowerCase().includes(pick.toLowerCase())) return current
  return `${current.replace(/[.;,\s]+$/, '')}; ${pick}`
}

/**
 * Who recorded Action Taken, from the viewer's point of view: "Recorded by
 * You" for their own entry, else "Recorded by Kurtaker (Caretaker)". Older
 * entries (no account saved) show their stored "Name • Role" label.
 */
export function actionRecordedByText(
  a: Pick<HealthAssessment, 'actionTakenBy' | 'actionTakenByUid'>,
  viewerUid: string | null | undefined,
  t: T,
): string {
  if (viewerUid && a.actionTakenByUid && a.actionTakenByUid === viewerUid) return t('recordedByYou')
  const [name, role] = (a.actionTakenBy || '').split(' • ').map((p) => p.trim())
  if (!name) return ''
  const r = (role || '').toLowerCase()
  if (r === 'owner') return t('recordedByNameRole', { name, role: t('roleOwnerWord') })
  if (r === 'caretaker') return t('recordedByNameRole', { name, role: t('roleCaretakerWord') })
  return t('recordedByName', { name })
}

/** Her stage when assessed: "Gestation Day 29", "After Farrowing · Day 5",
 *  "Bred · Day 12" (waiting for her pregnancy check) or "Open". */
export function assessmentDayText(
  a: Pick<HealthAssessment, 'gestationDay' | 'daysAfterFarrowing' | 'stage'>,
  t: T,
): string {
  if (a.stage === 'open') return t('stageOpen')
  if (a.stage === 'bred') return t('stageBredDay', { day: a.gestationDay })
  return a.daysAfterFarrowing != null
    ? t('afterFarrowingDayInline', { day: a.daysAfterFarrowing })
    : `${t('gestationDayLabel')} ${a.gestationDay}`
}
