import type { TranslationKey } from './i18n/translations'
import type { HealthAssessment } from './types'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** What was done — tap to pick, tap again to drop (same for Owner and
 *  caretaker; the same list on the phone). */
export const ACTION_QUICK_PICKS: TranslationKey[] = [
  'actionPickCalledVet',
  'actionPickGaveMedication',
  'actionPickIsolatedSow',
  'actionPickIncreasedMonitoring',
  'actionPickChangedFeedWater',
  'actionPickNothingYet',
]
/** "Nothing yet" can't sit with anything that was done. */
export const NOTHING_YET_KEY: TranslationKey = 'actionPickNothingYet'

/** Only "Nothing yet" — written down, but nothing was done (so the
 *  follow-up isn't done either). */
export function isNothingYetAction(text: string, t: T): boolean {
  const { picks, note } = splitAction(text, ACTION_QUICK_PICKS.map((k) => t(k)))
  return !note && picks.length === 1 && picks[0] === t(NOTHING_YET_KEY)
}

/** Between the picks and the free note in the saved text. */
const NOTE_JOIN = ' — '

/** One saved text: "Called the vet; Gave medication — vet comes tomorrow". */
export function composeAction(picks: string[], note: string): string {
  const head = picks.join('; ')
  const tail = note.trim()
  if (head && tail) return `${head}${NOTE_JOIN}${tail}`
  return head || tail
}

/** Back into picks (the known labels, in their order) and the free note —
 *  older notes simply land in the note. */
export function splitAction(text: string, labels: string[]): { picks: string[]; note: string } {
  const value = text.trim()
  if (!value) return { picks: [], note: '' }
  const known = new Map(labels.map((l) => [l.toLowerCase(), l]))
  const at = value.indexOf(NOTE_JOIN)
  const head = at >= 0 ? value.slice(0, at) : value
  const rest = at >= 0 ? value.slice(at + NOTE_JOIN.length) : ''
  const parts = head.split(';').map((p) => p.trim()).filter(Boolean)
  const picks: string[] = []
  const other: string[] = []
  for (const p of parts) {
    // A pick may have picked up a full stop; a note keeps its own.
    const label = known.get(p.replace(/\.$/, '').toLowerCase())
    if (label && !picks.includes(label)) picks.push(label)
    else other.push(p)
  }
  return { picks, note: [...other, rest.trim()].filter(Boolean).join('; ') }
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
