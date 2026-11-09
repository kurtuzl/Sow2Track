// Guided pregnancy check — the same rules as the server
// (backend/src/utils/pregnancyCheck.js) and Mobile (core/pregnancy_check.dart).
//
// A sow that isn't pregnant usually comes back into heat about 21 days after
// breeding, so farmers check on Day 18–24 (boar near her, or pressing on her
// back) and again on Day 38–45. Ultrasound by a vet or technician is optional,
// from about Day 25. The app only suggests — the Owner decides.

import type { TranslationKey } from './i18n/translations'
import { formatReadableDate, getTodayString } from './dates'

export type CheckMethod = 'boar' | 'back-pressure' | 'back-pressure+boar' | 'ultrasound'
/** One choice on the form; pressing and the boar can be picked together. */
export type MethodChoice = Exclude<CheckMethod, 'back-pressure+boar'>
export type CheckResult = 'heat' | 'no-heat' | 'pregnant' | 'not-pregnant'

export interface PregnancyCheck {
  id: string
  breedingId: string
  sowId: string
  /** The breeding date of the attempt it belongs to (a rebreed starts fresh). */
  attemptDate: string
  checkDate: string
  /** Days since breeding on the check date. */
  day: number
  method: CheckMethod
  result: CheckResult
  notes: string
  checkedByUid: string | null
  checkedByRole: 'Owner' | 'Caretaker'
  checkedByName: string
  createdAt: string | null
}

export interface PregnancyCheckInput {
  method: CheckMethod
  result: CheckResult
  checkDate: string
  notes?: string
}

export type CheckPhase =
  | 'heat-seen'
  | 'scan-pregnant'
  | 'no-return'
  | 'before-first'
  | 'first-due'
  | 'first-missed'
  | 'waiting-second'
  | 'second-due'
  | 'second-missed'

export const FIRST_WINDOW = { from: 18, to: 24 }
export const SECOND_WINDOW = { from: 38, to: 45 }
export const ULTRASOUND_FROM_DAY = 25

const DAY_MS = 24 * 60 * 60 * 1000
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`)
/** Days since breeding (breeding day = 0). */
export const dayOf = (breedingDate: string, date: string) => Math.round((toUtc(date) - toUtc(breedingDate)) / DAY_MS)
export const addDays = (date: string, n: number) => new Date(toUtc(date) + n * DAY_MS).toISOString().slice(0, 10)

export function windowsOf(breedingDate: string) {
  return {
    first: { from: addDays(breedingDate, FIRST_WINDOW.from), to: addDays(breedingDate, FIRST_WINDOW.to) },
    second: { from: addDays(breedingDate, SECOND_WINDOW.from), to: addDays(breedingDate, SECOND_WINDOW.to) },
  }
}

/** This attempt's checks (a rebreed keeps the old ones in history only). */
export const attemptChecks = (checks: PregnancyCheck[], breedingId: string, breedingDate: string) =>
  checks.filter((c) => c.breedingId === breedingId && c.attemptDate === breedingDate)

export interface CheckStatus {
  day: number
  phase: CheckPhase
  suggestion: 'confirm' | 'unsuccessful' | null
  windows: ReturnType<typeof windowsOf>
  checkCount: number
}

export function checkStatusOf(
  breedingDate: string,
  checks: Pick<PregnancyCheck, 'checkDate' | 'result' | 'createdAt'>[],
  today: string,
): CheckStatus {
  const day = dayOf(breedingDate, today)
  const list = [...checks].sort(
    (a, b) => a.checkDate.localeCompare(b.checkDate) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')),
  )
  const decisive = list.filter((c) => c.result !== 'no-heat')
  const last = decisive[decisive.length - 1]
  const noHeat = list.filter((c) => c.result === 'no-heat')
  const hasFirst = noHeat.some((c) => dayOf(breedingDate, c.checkDate) >= FIRST_WINDOW.from)
  const hasSecond = noHeat.some((c) => dayOf(breedingDate, c.checkDate) >= SECOND_WINDOW.from)

  let phase: CheckPhase
  if (last && (last.result === 'heat' || last.result === 'not-pregnant')) phase = 'heat-seen'
  else if (last && last.result === 'pregnant') phase = 'scan-pregnant'
  else if (hasSecond) phase = 'no-return'
  else if (day < FIRST_WINDOW.from) phase = 'before-first'
  else if (day <= FIRST_WINDOW.to) phase = hasFirst ? 'waiting-second' : 'first-due'
  else if (day < SECOND_WINDOW.from) phase = hasFirst ? 'waiting-second' : 'first-missed'
  else if (day <= SECOND_WINDOW.to) phase = 'second-due'
  else phase = 'second-missed'

  const suggestion =
    phase === 'heat-seen' ? 'unsuccessful' : phase === 'scan-pregnant' || phase === 'no-return' ? 'confirm' : null
  return { day, phase, suggestion, windows: windowsOf(breedingDate), checkCount: list.length }
}

/** Why this check can't be saved (a translation key), or null — the same
 *  limits the server checks. */
export function checkInputError(input: PregnancyCheckInput, breedingDate: string, today: string): TranslationKey | null {
  if (!input.checkDate || input.checkDate > today) return 'heatCheckDateInvalid'
  const day = dayOf(breedingDate, input.checkDate)
  if (input.method === 'ultrasound' && day < ULTRASOUND_FROM_DAY) return 'heatCheckUltrasoundFrom'
  if (day < FIRST_WINDOW.from) return 'heatCheckTooEarly'
  return null
}

/** 1st or 2nd heat check, by the day she was checked. */
export const roundOfDay = (day: number): 1 | 2 => (day >= SECOND_WINDOW.from ? 2 : 1)

/** A check that already covers a new one — the same rules as the server:
 *  one record per day, one "No heat" per heat check ("Heat seen" stays open,
 *  heat can show a few days after "no heat"). */
export interface DuplicateCheck {
  reason: 'heatCheckSameDay' | 'heatCheckNoHeatDone'
  existing: { checkDate: string; result: CheckResult; checkedByName: string }
  round: 1 | 2 | null
}

export function duplicateCheckOf(
  input: Pick<PregnancyCheckInput, 'checkDate' | 'result'>,
  checks: Pick<PregnancyCheck, 'checkDate' | 'result' | 'checkedByName'>[],
  breedingDate: string,
): DuplicateCheck | null {
  // "Heat seen" after a "No heat" the same day is fine — heat always wins
  // (it can start in the afternoon).
  const sameDay = checks.find(
    (c) => c.checkDate === input.checkDate && !(input.result === 'heat' && c.result === 'no-heat'),
  )
  if (sameDay) return { reason: 'heatCheckSameDay', existing: sameDay, round: null }
  if (input.result === 'no-heat') {
    const round = roundOfDay(dayOf(breedingDate, input.checkDate))
    const noHeat = checks.find((c) => c.result === 'no-heat' && roundOfDay(dayOf(breedingDate, c.checkDate)) === round)
    if (noHeat) return { reason: 'heatCheckNoHeatDone', existing: noHeat, round }
  }
  return null
}

/** The server said a check already covers it (409 with its details). */
export function duplicateFromError(error: unknown): DuplicateCheck | null {
  const e = error as { reason?: string; body?: { existing?: DuplicateCheck['existing'] & { round?: 1 | 2 | null } } }
  if ((e?.reason !== 'heatCheckSameDay' && e?.reason !== 'heatCheckNoHeatDone') || !e.body?.existing) return null
  const { round = null, ...existing } = e.body.existing
  return { reason: e.reason, existing, round }
}

/** "Saw heat?": this heat check (by today) already has "No heat", so only
 *  heat can still be recorded — until the Owner decides, and after the 2nd
 *  "No heat" until Day 45 (some sows come back into heat late). */
export function sawHeatOf(
  breedingDate: string,
  checks: PregnancyCheck[],
  today: string,
): { check: PregnancyCheck; round: 1 | 2; late: boolean } | null {
  const status = checkStatusOf(breedingDate, checks, today)
  if (status.day < FIRST_WINDOW.from) return null
  const late = status.phase === 'no-return' && status.day <= SECOND_WINDOW.to
  if (status.suggestion !== null && !late) return null
  const round = roundOfDay(status.day)
  const check = checks.find((c) => c.result === 'no-heat' && roundOfDay(dayOf(breedingDate, c.checkDate)) === round)
  return check ? { check, round, late } : null
}

type T = (key: TranslationKey, values?: Record<string, string | number>) => string

/** "Already recorded today — Heat seen, Oct 24 by Ana Reyes. Nothing was
 *  added." in the user's language. */
export function duplicateText(d: DuplicateCheck, t: T, language: 'en' | 'tl'): string {
  const e = d.existing
  const date = formatReadableDate(e.checkDate, language).replace(/,? \d{4}$/, '')
  if (d.reason === 'heatCheckSameDay') {
    return t(e.checkDate === getTodayString() ? 'heatCheckSameDayToday' : 'heatCheckSameDayOther', {
      result: t(RESULT_KEYS[e.result]),
      date,
      name: e.checkedByName,
    })
  }
  return t('heatCheckNoHeatDone', { round: t(d.round === 2 ? 'heatRowSecond' : 'heatRowFirst'), date, name: e.checkedByName })
}

/** A heat check save's error in words: a duplicate in the user's language,
 *  else the server's message. */
export function heatCheckErrorText(error: unknown, t: T, language: 'en' | 'tl'): string {
  const duplicate = duplicateFromError(error)
  if (duplicate) return duplicateText(duplicate, t, language)
  return error instanceof Error ? error.message : t('couldNotSaveHeatCheck')
}

/** How long the person who saved a check can take it back (the server
 *  checks too). */
export const UNDO_MS = 5 * 60 * 1000

/** Time left to undo a check saved at [createdAt], in ms (0 = too late). */
export const undoLeftMs = (createdAt: string | null, now = Date.now()) =>
  createdAt ? Math.max(0, UNDO_MS - (now - Date.parse(createdAt))) : 0

/** "4:59" */
export const undoClock = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** How many of her 2 heat checks have something recorded (not how many
 *  records — two records in one check is still 1). */
export const checksDoneOf = (breedingDate: string, checks: Pick<PregnancyCheck, 'checkDate'>[]) =>
  new Set(checks.map((c) => roundOfDay(dayOf(breedingDate, c.checkDate)))).size

/** Status line per phase: text, tone. */
export const PHASE_DISPLAY: Record<CheckPhase, { key: TranslationKey; tone: 'neutral' | 'due' | 'missed' | 'good' | 'bad' }> = {
  'before-first': { key: 'heatPhaseBeforeFirst', tone: 'neutral' },
  'first-due': { key: 'heatPhaseFirstDue', tone: 'due' },
  'first-missed': { key: 'heatPhaseFirstMissed', tone: 'missed' },
  'waiting-second': { key: 'heatPhaseWaitingSecond', tone: 'neutral' },
  'second-due': { key: 'heatPhaseSecondDue', tone: 'due' },
  'second-missed': { key: 'heatPhaseSecondMissed', tone: 'missed' },
  'no-return': { key: 'heatPhaseNoReturn', tone: 'good' },
  'scan-pregnant': { key: 'heatPhaseScanPregnant', tone: 'good' },
  'heat-seen': { key: 'heatPhaseHeatSeen', tone: 'bad' },
}

export const METHOD_KEYS: Record<CheckMethod, TranslationKey> = {
  boar: 'heatMethodBoar',
  'back-pressure': 'heatMethodBackPressure',
  'back-pressure+boar': 'heatMethodBoth',
  ultrasound: 'heatMethodUltrasound',
}

/** Tap a choice: pressing and the boar can go together; a scan has its own
 *  answers (Pregnant / Not pregnant), so it stays on its own. */
export function toggleMethodChoice(now: MethodChoice[], choice: MethodChoice): MethodChoice[] {
  if (choice === 'ultrasound') return now.includes(choice) ? [] : [choice]
  const rest = now.filter((m) => m !== 'ultrasound')
  return rest.includes(choice) ? rest.filter((m) => m !== choice) : [...rest, choice]
}

/** The saved method for what's picked, or null when nothing is. */
export const methodOfChoices = (choices: MethodChoice[]): CheckMethod | null =>
  choices.length === 0 ? null : choices.length > 1 ? 'back-pressure+boar' : choices[0]

export const RESULT_KEYS: Record<CheckResult, TranslationKey> = {
  heat: 'heatResultHeatShort',
  'no-heat': 'heatResultNoHeatShort',
  pregnant: 'scanResultPregnant',
  'not-pregnant': 'scanResultNotPregnant',
}

// ── The card: one row per check, the Record button, the next reminder ──────

export type CheckRowStatus =
  | { kind: 'done'; key: TranslationKey; day: number; bad: boolean }
  | { kind: 'upcoming' | 'due' | 'missed' | 'not-needed' }

const DECIDED: CheckPhase[] = ['heat-seen', 'scan-pregnant', 'no-return']

/** The 1st / 2nd heat check rows: the window and what happened in it. */
export function checkRowsOf(breedingDate: string, checks: PregnancyCheck[], today: string) {
  const status = checkStatusOf(breedingDate, checks, today)
  const decided = DECIDED.includes(status.phase)
  const row = (round: 1 | 2) => {
    const window = round === 1 ? status.windows.first : status.windows.second
    const from = round === 1 ? FIRST_WINDOW.from : SECOND_WINDOW.from
    const to = round === 1 ? FIRST_WINDOW.to : SECOND_WINDOW.to
    const inRound = checks
      .filter((c) => (round === 1 ? c.day < SECOND_WINDOW.from : c.day >= SECOND_WINDOW.from))
      .sort((a, b) => a.checkDate.localeCompare(b.checkDate) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
    const last = inRound[inRound.length - 1]
    let rowStatus: CheckRowStatus
    if (last) {
      const key: TranslationKey =
        last.result === 'heat'
          ? 'heatRowHeat'
          : last.result === 'pregnant'
            ? 'heatRowScanPregnant'
            : last.result === 'not-pregnant'
              ? 'heatRowScanNot'
              : 'heatRowNoHeat'
      rowStatus = { kind: 'done', key, day: last.day, bad: last.result === 'heat' || last.result === 'not-pregnant' }
    } else if (decided) rowStatus = { kind: 'not-needed' }
    else if (status.day < from) rowStatus = { kind: 'upcoming' }
    else if (status.day <= to) rowStatus = { kind: 'due' }
    else rowStatus = { kind: 'missed' }
    return { round, window, status: rowStatus }
  }
  return { status, rows: [row(1), row(2)] }
}

/** Whether "Record heat check" can be used now, or why not (a key + date). */
export function recordBlockOf(status: CheckStatus): { key: TranslationKey; date?: string } | null {
  if (status.day < FIRST_WINDOW.from) return { key: 'recordAvailableFrom', date: status.windows.first.from }
  if (status.phase === 'heat-seen') return { key: 'recordHeatSeen' }
  // After the 2nd "No heat", late heat can still be recorded until Day 45.
  if (status.phase === 'no-return' && status.day <= SECOND_WINDOW.to) return null
  if (status.phase === 'no-return' || status.phase === 'scan-pregnant') return { key: 'recordChecksDone' }
  return null
}

/** Is the "Record heat check" button off? Before Day 18 it stays on so people
 *  can see inside the form (the form can't save yet); the other reasons, and a
 *  breeding date still in the future, keep it off. */
export function recordButtonOff(status: CheckStatus): boolean {
  const block = recordBlockOf(status)
  return block !== null && (block.key !== 'recordAvailableFrom' || status.day < 0)
}

/** The next heat check reminder's date (the server sends them on Day 18 /
 *  Day 38, and on the window's last day if still not checked), or null. */
export function nextReminderDate(status: CheckStatus, today: string): string | null {
  const { first, second } = status.windows
  const candidates =
    status.phase === 'before-first'
      ? [first.from]
      : status.phase === 'first-due'
        ? [first.to]
        : status.phase === 'waiting-second' || status.phase === 'first-missed'
          ? [second.from]
          : status.phase === 'second-due'
            ? [second.to]
            : []
  return candidates.find((d) => d > today) ?? null
}

/** A sow's open Heat Check task (one per sow) — who and when. */
export interface OpenHeatTask {
  taskId: string
  sowId: string
  assignedTo: string | null
  assigneeName: string | null
  dueDate: string
  dueTime?: string | null
  /** Which heat check it's for (1st / 2nd) — a sow can have one of each. */
  round?: 1 | 2
}

/** The check window she's in or heading to: the 1st until a no-heat check is
 *  in (or Day 24 passes), then the 2nd. */
export function nextCheckWindow(breedingDate: string, checks: PregnancyCheck[], today: string) {
  const status = checkStatusOf(breedingDate, checks, today)
  const round: 1 | 2 = status.phase === 'before-first' || status.phase === 'first-due' ? 1 : 2
  const window = round === 1 ? status.windows.first : status.windows.second
  return { round, from: window.from, to: window.to }
}

/** The card's reminder line (without the time): the next heat check
 *  reminder — on her window's first day, then the last-day reminder. */
export function reminderLineOf(
  status: CheckStatus,
  today: string,
): { key: TranslationKey; date?: string } | null {
  const { first, second } = status.windows
  const inWindow = (w: { from: string; to: string }) =>
    today === w.to
      ? { key: 'heatReminderLastDayToday' as TranslationKey }
      : today === w.from
        ? { key: 'heatReminderTodayAndLast' as TranslationKey, date: w.to }
        : { key: 'heatReminderLastDay' as TranslationKey, date: w.to }
  switch (status.phase) {
    case 'before-first':
      return { key: 'heatReminderAt', date: first.from }
    case 'first-due':
      return inWindow(first)
    case 'waiting-second':
    case 'first-missed':
      return { key: 'heatReminderAt', date: second.from }
    case 'second-due':
      return inWindow(second)
    default:
      return null
  }
}

/** The farm's Heat Check Time as a task time ("06:00"): heat check
 *  reminders and new heat check tasks both use it. */
export const heatCheckTimeOf = (hour: number | null | undefined) =>
  `${String(hour ?? 6).padStart(2, '0')}:00`

/** "6:00 AM" for a reminder hour (0–23). */
export const reminderHourLabel = (hour: number) => {
  const h = ((hour % 24) + 24) % 24
  return `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`
}

// ── What the checks mean (the form's preview and the card's result box) ────

/** A heat (or old "not pregnant" scan) result, then a later no-heat one:
 *  the checks disagree — check her again rather than trust either. */
export function checksDisagree(checks: Pick<PregnancyCheck, 'checkDate' | 'result' | 'createdAt'>[]): boolean {
  const list = [...checks].sort(
    (a, b) => a.checkDate.localeCompare(b.checkDate) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')),
  )
  const firstBad = list.findIndex((c) => c.result === 'heat' || c.result === 'not-pregnant')
  return firstBad >= 0 && list.slice(firstBad + 1).some((c) => c.result === 'no-heat' || c.result === 'pregnant')
}

export interface CheckMeaning {
  tone: 'good' | 'bad' | 'warn'
  key: TranslationKey
  /** The 2nd check's window, for "Next: 2nd check {from}–{to}". */
  next?: { from: string; to: string }
}

/** What her checks so far mean, in plain words — null before any check. The
 *  app only suggests; the Owner decides. */
export function meaningOf(
  breedingDate: string,
  checks: Pick<PregnancyCheck, 'checkDate' | 'result' | 'createdAt'>[],
  today: string,
): CheckMeaning | null {
  if (checks.length === 0) return null
  if (checksDisagree(checks)) return { tone: 'warn', key: 'heatMeaningDisagree' }
  const status = checkStatusOf(breedingDate, checks, today)
  switch (status.phase) {
    case 'heat-seen':
      return { tone: 'bad', key: checks.some((c) => c.result === 'heat') ? 'heatMeaningHeat' : 'heatMeaningScanNot' }
    case 'scan-pregnant':
      return { tone: 'good', key: 'heatMeaningScanPregnant' }
    case 'no-return':
      return { tone: 'good', key: 'heatMeaningNoReturn' }
    case 'waiting-second':
    case 'second-due':
    case 'second-missed':
      return { tone: 'good', key: 'heatMeaningFirstNoHeat', next: status.windows.second }
    default:
      return null
  }
}

/** "1st" or "2nd" heat check, by the day she's checked. */
export const checkRoundOf = (breedingDate: string, checkDate: string): 1 | 2 =>
  dayOf(breedingDate, checkDate) >= SECOND_WINDOW.from ? 2 : 1

/** Heat was recorded for this attempt — "Not pregnant" may be chosen before Day 18. */
export const heatRecorded = (checks: Pick<PregnancyCheck, 'result'>[]) =>
  checks.some((c) => c.result === 'heat' || c.result === 'not-pregnant')
