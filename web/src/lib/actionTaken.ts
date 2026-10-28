import type { TranslationKey } from './i18n/translations'
import type { HealthAssessment } from './types'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** What was done — the most common on small farms in the Philippines; tap
 *  to pick, tap again to drop (same for Owner and caretaker; the same list
 *  on the phone). */
export const ACTION_QUICK_PICKS: TranslationKey[] = [
  'actionPickGaveMedication',
  'actionPickGaveVitamins',
  'actionPickCalledVet',
  'actionPickIsolatedSow',
  'actionPickChangedFeedWater',
  'actionPickIncreasedMonitoring',
  'actionPickNothingYet',
]
/** "Nothing yet" can't sit with anything that was done. */
export const NOTHING_YET_KEY: TranslationKey = 'actionPickNothingYet'

/** Picking either asks "What did you give?". */
export const MEDICINE_KEY: TranslationKey = 'actionPickGaveMedication'
export const VITAMINS_KEY: TranslationKey = 'actionPickGaveVitamins'
/** Quick suggestions for "What did you give?" (medicine, then vitamins) —
 *  general kinds, never drug names or doses (the farmer types the exact
 *  product). Dewormer [54], iron [57]. */
export const GIVEN_MEDICINES: (string | TranslationKey)[] = ['givenAntibiotic', 'givenDewormer', 'givenIron', 'givenAntiFever']
export const GIVEN_VITAMINS: (string | TranslationKey)[] = ['givenVitamins', 'givenElectrolytes']

/** The older words of the same choices (saved before they were renamed), so
 *  old notes still show as the choices. */
const OLD_PICK_WORDS: Record<string, TranslationKey> = {
  'called the vet': 'actionPickCalledVet',
  'gave medication': 'actionPickGaveMedication',
  'isolated the sow': 'actionPickIsolatedSow',
  'tinawagan ang beterinaryo': 'actionPickCalledVet',
  'binigyan ng gamot': 'actionPickGaveMedication',
  'inihiwalay ang inahin': 'actionPickIsolatedSow',
}

/** The choices' words now, plus their older words → today's. */
export function pickWords(t: T): { labels: string[]; aliases: Record<string, string> } {
  const aliases: Record<string, string> = {}
  for (const [old, key] of Object.entries(OLD_PICK_WORDS)) aliases[old] = t(key)
  return { labels: ACTION_QUICK_PICKS.map((k) => t(k)), aliases }
}

/** Only "Nothing yet" — written down, but nothing was done (so the
 *  follow-up isn't done either). */
export function isNothingYetAction(text: string, t: T): boolean {
  const { labels, aliases } = pickWords(t)
  const { picks, note } = splitAction(text, labels, aliases)
  return !note && picks.length === 1 && picks[0] === t(NOTHING_YET_KEY)
}

/** The note holds "What did you give?" first, then other details. */
export function splitGiven(note: string, asksGiven: boolean): { given: string; details: string } {
  if (!asksGiven) return { given: '', details: note }
  const at = note.indexOf(NOTE_JOIN)
  return at >= 0
    ? { given: note.slice(0, at).trim(), details: note.slice(at + NOTE_JOIN.length).trim() }
    : { given: note.trim(), details: '' }
}

export function joinGiven(given: string, details: string): string {
  return [given.trim(), details.trim()].filter(Boolean).join(NOTE_JOIN)
}

/** From a saved text: whether medicine / vitamins was picked, and what was
 *  given — for "Also add to her care records". */
export function givenOf(text: string, t: T): { medicine: boolean; vitamins: boolean; given: string } {
  const { labels, aliases } = pickWords(t)
  const { picks, note } = splitAction(text, labels, aliases)
  const medicine = picks.includes(t(MEDICINE_KEY))
  const vitamins = picks.includes(t(VITAMINS_KEY))
  return { medicine, vitamins, given: splitGiven(note, medicine || vitamins).given }
}

/** One line: "Gave medicine / injection · Asked vet / technician —
 *  Oxytetracycline, 5 ml". */
export function actionLine(text: string, t: T): { picks: string; note: string } {
  const { labels, aliases } = pickWords(t)
  const { picks, note } = splitAction(text, labels, aliases)
  return { picks: picks.join(' · '), note }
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
export function splitAction(
  text: string,
  labels: string[],
  aliases: Record<string, string> = {},
): { picks: string[]; note: string } {
  const value = text.trim()
  if (!value) return { picks: [], note: '' }
  const known = new Map([...Object.entries(aliases), ...labels.map((l) => [l.toLowerCase(), l] as [string, string])])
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
