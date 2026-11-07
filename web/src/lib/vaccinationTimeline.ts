import { formatDate, getDateDisplayLanguage, parseISODate, toISODate } from './dates'
import type { Breeding, VaccinationRecord } from './types'
import type { TranslationKey } from './i18n/translations'

const MS_PER_DAY = 1000 * 60 * 60 * 24

/** Whole days from `a` to `b` (both `YYYY-MM-DD`); positive when `b` is later. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / MS_PER_DAY)
}

/** `dateStr` (YYYY-MM-DD) shifted by `days` calendar days. Port of the Figma
 *  prototype's `addDays`. */
export function addDaysToDate(dateStr: string, days: number): string {
  const d = parseISODate(dateStr)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** The date a record is grouped/sorted by: its scheduled date, falling back
 *  to its completion date for an ad-hoc record that was never scheduled. */
export function recordDisplayDate(
  record: Pick<VaccinationRecord, 'scheduledDate' | 'completedDate'>,
): string | null {
  return record.scheduledDate ?? record.completedDate ?? null
}

export type RecordUrgency = 'completed' | 'overdue' | 'dueSoon' | 'planned'

// ── One status for a Vaccination / Medication / Practice record ────────────
// The single source of the status every screen shows for a record — the
// Vaccination card, the Calendar panel, the sow card's pen line — so they
// can never drift apart. (Mobile mirrors this in core/vaccination_timeline.dart.)

export type VaxStatusKind = 'done' | 'missed' | 'waiting' | 'overdue' | 'today' | 'dueSoon' | 'planned'

export interface VaxStatus {
  kind: VaxStatusKind
  /** Translation key + values for the status words. */
  label: { key: TranslationKey; values?: Record<string, string | number> }
  /** Can be done now, ahead of its planned day ("Can do early"). */
  canDoEarly: boolean
  /** Why Mark Done is unavailable right now (null = it's available). */
  blockedReason: { key: TranslationKey; values?: Record<string, string | number> } | null
}

export function vaxRecordStatus(
  record: Pick<VaccinationRecord, 'completed' | 'completedDate' | 'scheduledDate'>,
  opts: {
    today: string
    /** Earliest day it can be marked done (completableFromOf). */
    completableFrom?: string | null
    /** Farrowing Day / After Farrowing during gestation. */
    awaitingFarrowing?: boolean
    /** A before-farrowing plan she never reached. */
    missed?: boolean
    /** Not done, and its cycle has ended: history, not a to-do. */
    ended?: boolean
    /** Flushing once she's bred again: not needed. */
    notNeeded?: boolean
  },
): VaxStatus {
  const { today, completableFrom = null, awaitingFarrowing = false, missed = false, ended = false, notNeeded = false } = opts
  if (record.completed) {
    return {
      kind: 'done',
      label: { key: 'vaxStatusDone', values: { date: formatDate(record.completedDate) } },
      canDoEarly: false,
      blockedReason: null,
    }
  }
  if (missed) return { kind: 'missed', label: { key: 'vaxMissedStatus' }, canDoEarly: false, blockedReason: null }
  if (notNeeded) return { kind: 'missed', label: { key: 'vaxNotNeededAlreadyBred' }, canDoEarly: false, blockedReason: null }
  if (ended) return { kind: 'missed', label: { key: 'vaxNotDoneCycleEnded' }, canDoEarly: false, blockedReason: null }
  if (awaitingFarrowing) {
    return {
      kind: 'waiting',
      label: { key: 'vaxDateAfterFarrowing' },
      canDoEarly: false,
      blockedReason: { key: 'vaxDoneAfterFarrowingLabel' },
    }
  }
  const blockedReason =
    completableFrom !== null && completableFrom > today
      ? { key: 'vaxCompletableFromLabel' as TranslationKey, values: { date: formatDate(completableFrom) } }
      : null
  if (!record.scheduledDate) {
    return { kind: 'planned', label: { key: 'vaxPlannedStatus' }, canDoEarly: false, blockedReason }
  }
  const n = daysBetween(today, record.scheduledDate)
  const canDoEarly = n > 0 && blockedReason === null && completableFrom !== null
  if (n < -1) return { kind: 'overdue', label: { key: 'vaxStatusOverdue', values: { n: -n } }, canDoEarly, blockedReason }
  if (n === -1) return { kind: 'overdue', label: { key: 'vaxStatusOverdueOne' }, canDoEarly, blockedReason }
  if (n === 0) return { kind: 'today', label: { key: 'vaxStatusToday' }, canDoEarly, blockedReason }
  if (n === 1) return { kind: 'dueSoon', label: { key: 'vaxStatusDueTomorrow' }, canDoEarly, blockedReason }
  if (n <= 3) return { kind: 'dueSoon', label: { key: 'vaxStatusDueIn', values: { n } }, canDoEarly, blockedReason }
  return { kind: 'planned', label: { key: 'vaxStatusPlannedIn', values: { n } }, canDoEarly, blockedReason }
}

/** The status words, translated. */
export function vaxStatusLabel(
  status: Pick<VaxStatus, 'label'>,
  t: (key: TranslationKey, values?: Record<string, string | number>) => string,
): string {
  return t(status.label.key, status.label.values)
}

/** Visual urgency for a record's status pill/tint — completed is always
 *  "completed" regardless of date; otherwise overdue (< today), due soon
 *  (today..+3 days), or planned (no date, or further out). */
export function recordUrgency(
  record: Pick<VaccinationRecord, 'completed' | 'scheduledDate'>,
  today: string,
): RecordUrgency {
  if (record.completed) return 'completed'
  if (!record.scheduledDate) return 'planned'
  const diff = daysBetween(today, record.scheduledDate)
  if (diff < 0) return 'overdue'
  if (diff <= 3) return 'dueSoon'
  return 'planned'
}

// ── Timeline columns (ported verbatim from the Figma prototype's SOW_COLS/
// PIGLET_COLS — these are the actual fixed timeline slots, the information
// architecture this module exists to restore. Labels are plain English
// literals, matching the Figma source itself, which never ran these through
// its own translation layer either.) ────────────────────────────────────────

export type SowPhase = 'before' | 'farrowing' | 'after'
export type PigletPhase = 'birth' | 'early' | 'mid' | 'late'

export interface TimelineCol {
  key: string
  label: string
  subLabel: string
  /** Days offset from the reference date (expected/actual farrowing date for
   *  a sow column, litter farrowing date for a piglet column). */
  offsetDays: number
  phase: SowPhase | PigletPhase
}

// A column's words in the app language. Tagalog keeps the Taglish "Day /
// Week / weeks / days" (as the rest of the app) and says the plain words in
// Tagalog: "4 weeks bago", "1 week pagkatapos", "Araw ng anak".
const TIMELINE_TL: Record<string, string> = {
  before: 'bago',
  after: 'pagkatapos',
  Farrowing: 'Araw ng',
  day: 'anak',
  Birth: 'Kapanganakan',
}
export function timelineWords(text: string, language: 'en' | 'tl'): string {
  return language === 'tl' ? (TIMELINE_TL[text] ?? text) : text
}

// Phase band labels — the same keys used for the sow/piglet view's section
// headers; shared by the timeline's own spanning header band (VaxTimeline)
// and the Recommended Schedule modal's phase grouping, so the two never
// drift into different wording for the same phase.
export const PHASE_LABEL_KEYS: Record<string, TranslationKey> = {
  before: 'beforeFarrowingPhase',
  farrowing: 'farrowingPhase',
  after: 'afterFarrowingPhase',
  birth: 'pigletBirthPhase',
  early: 'pigletEarlyPhase',
  mid: 'pigletMidPhase',
  late: 'pigletLaterPhase',
}

export const SOW_COLS: TimelineCol[] = [
  // Plain words, no abbreviations: "4 weeks before", "Farrowing day", "1 week after".
  { key: '4w-bf', label: '4 weeks', subLabel: 'before', offsetDays: -28, phase: 'before' },
  { key: '3w-bf', label: '3 weeks', subLabel: 'before', offsetDays: -21, phase: 'before' },
  { key: '2w-bf', label: '2 weeks', subLabel: 'before', offsetDays: -14, phase: 'before' },
  { key: '10d-bf', label: '10 days', subLabel: 'before', offsetDays: -10, phase: 'before' },
  { key: '7d-bf', label: '7 days', subLabel: 'before', offsetDays: -7, phase: 'before' },
  { key: 'farrowing', label: 'Farrowing', subLabel: 'day', offsetDays: 0, phase: 'farrowing' },
  { key: '1w-af', label: '1 week', subLabel: 'after', offsetDays: 7, phase: 'after' },
  { key: '2w-af', label: '2 weeks', subLabel: 'after', offsetDays: 14, phase: 'after' },
  { key: '4w-af', label: '4 weeks', subLabel: 'after', offsetDays: 28, phase: 'after' },
  { key: '30d-af', label: '30 days', subLabel: 'after', offsetDays: 30, phase: 'after' },
  { key: '35d-af', label: 'Days 31–35', subLabel: 'after', offsetDays: 33, phase: 'after' },
]

export const PIGLET_COLS: TimelineCol[] = [
  { key: 'birth', label: 'Birth', subLabel: 'Day 0', offsetDays: 0, phase: 'birth' },
  { key: 'd3', label: 'Day 3', subLabel: '', offsetDays: 3, phase: 'early' },
  { key: 'd7', label: 'Day 7', subLabel: 'Week 1', offsetDays: 7, phase: 'early' },
  { key: 'd10', label: 'Day 10', subLabel: '', offsetDays: 10, phase: 'early' },
  { key: 'd14', label: 'Day 14', subLabel: 'Week 2', offsetDays: 14, phase: 'mid' },
  { key: 'd21', label: 'Day 21', subLabel: 'Week 3', offsetDays: 21, phase: 'mid' },
  { key: 'd24', label: 'Day 24', subLabel: '', offsetDays: 24, phase: 'late' },
  { key: 'd28', label: 'Day 28', subLabel: 'Week 4', offsetDays: 28, phase: 'late' },
  { key: 'd30', label: 'Day 30', subLabel: '', offsetDays: 30, phase: 'late' },
  { key: 'd37', label: 'Day 37', subLabel: 'Week 5', offsetDays: 37, phase: 'late' },
]

/** A column's own span of day-offsets, derived dynamically from its
 *  neighbors rather than hardcoded: a "before" column (negative offset)
 *  starts at its own offset and runs up to just before the next column; an
 *  "after" column (positive offset) starts just after the previous column
 *  and ends at its own offset; offset 0 (farrowing) is a single exact day.
 *  Shared by `slotDateRangeOf` (date-string range for a date picker) and
 *  `findTodayColKey` (offset containment check for the Today indicator). */
function slotOffsetRange(cols: TimelineCol[], index: number): { start: number; end: number } {
  const col = cols[index]
  if (col.offsetDays === 0) return { start: 0, end: 0 }
  if (col.offsetDays < 0) {
    const next = cols[index + 1]
    return { start: col.offsetDays, end: next ? next.offsetDays - 1 : col.offsetDays }
  }
  const prev = cols[index - 1]
  return { start: prev ? prev.offsetDays + 1 : col.offsetDays, end: col.offsetDays }
}

/** The column containing "today" (relative to `refDate`), or null when
 *  today falls outside every column's range — e.g. early gestation, long
 *  before the "4 Wks Before Farrowing" column's own window begins. Unlike a
 *  "nearest column" search, this never places the Today indicator on a
 *  column today isn't actually inside. */
export function findTodayColKey(cols: TimelineCol[], refDate: string, today: string): string | null {
  const todayOffset = daysBetween(refDate, today)
  for (let i = 0; i < cols.length; i++) {
    const { start, end } = slotOffsetRange(cols, i)
    if (todayOffset >= start && todayOffset <= end) return cols[i].key
  }
  return null
}

/** The display label for a timeline slot, e.g. "4 Wks Before Farr." — the
 *  same `label + subLabel` text the timeline grid shows for that column.
 *  Null when `timingKey` doesn't match any column (e.g. a stale/removed
 *  slot key, or a custom record with no timingKey at all). */
export function timingLabelOf(cols: TimelineCol[], timingKey: string): string | null {
  const col = cols.find((c) => c.key === timingKey)
  const lang = getDateDisplayLanguage()
  return col ? `${timelineWords(col.label, lang)} ${timelineWords(col.subLabel, lang)}`.trim() : null
}

/** A timeline slot's own exact default date (the same value VaxTimeline's
 *  own `colDate` already computes for its per-column "+ Add" button) — used
 *  by the Recommended Schedule feature to pick a scheduled date when
 *  bulk-applying a recommendation, without opening the Add modal for each
 *  one. Null when `timingKey` doesn't match any column. */
export function colDateOf(cols: TimelineCol[], timingKey: string, refDate: string): string | null {
  const col = cols.find((c) => c.key === timingKey)
  return col ? addDaysToDate(refDate, col.offsetDays) : null
}

export interface SlotDateRange {
  minDate: string
  maxDate: string
}

/** The actual pickable date range for one timeline slot, e.g. "4 Wks Before
 *  Farrowing" → 7 days ending a week before the next slot begins — computed
 *  dynamically from the column list and `refDate`, never hardcoded. Null
 *  when `timingKey` doesn't match any column. */
export function slotDateRangeOf(cols: TimelineCol[], timingKey: string, refDate: string): SlotDateRange | null {
  const index = cols.findIndex((c) => c.key === timingKey)
  if (index === -1) return null
  const { start, end } = slotOffsetRange(cols, index)
  return { minDate: addDaysToDate(refDate, start), maxDate: addDaysToDate(refDate, end) }
}

/** A sow "After Farrowing" column (1 Wk … Day 31–35). Planned during
 *  gestation, these records have no date yet: it's set automatically from
 *  the ACTUAL farrowing day when the farrowing is recorded (server side). */
export function isAfterFarrowingKey(type: 'sow' | 'piglet', timingKey: string | null | undefined): boolean {
  return type === 'sow' && SOW_COLS.some((c) => c.key === timingKey && c.phase === 'after')
}

/** The sow "Farrowing Day" column — done on the actual farrowing day. */
export function isFarrowingDayKey(type: 'sow' | 'piglet', timingKey: string | null | undefined): boolean {
  return type === 'sow' && timingKey === 'farrowing'
}

/** Farrowing Day, After Farrowing or any piglet plan: planned during
 *  gestation without a date, dated from the ACTUAL farrowing day when it's
 *  recorded (same rule as the server). */
export function isDatedAtFarrowingKey(type: 'sow' | 'piglet', timingKey: string | null | undefined): boolean {
  return type === 'piglet' || isFarrowingDayKey(type, timingKey) || isAfterFarrowingKey(type, timingKey)
}

/** An open Farrowing Day / After Farrowing / piglet plan whose cycle hasn't
 *  farrowed yet: it waits for the actual farrowing day — even an old one
 *  saved with her expected date. Kept off Tasks and the Calendar (no one
 *  knows the real day yet). */
export function waitsForFarrowingDay(
  record: Pick<VaccinationRecord, 'completed' | 'type' | 'timingKey' | 'breedingId'>,
  breeding: Pick<Breeding, 'completed' | 'farrowingDate'> | null | undefined,
): boolean {
  return (
    !record.completed &&
    Boolean(record.breedingId) &&
    isDatedAtFarrowingKey(record.type, record.timingKey) &&
    !(breeding?.completed && breeding.farrowingDate)
  )
}

/** A cycle's open Farrowing Day plan (e.g. Antibiotic Injection) — shown on
 *  the Sow in Gestation card and ticked off on Record Farrowing. */
export function farrowingDayPlanOf(records: VaccinationRecord[], breedingId: string): VaccinationRecord[] {
  return records.filter(
    (r) => r.breedingId === breedingId && !r.completed && isFarrowingDayKey(r.type, r.timingKey),
  )
}

/** A before-farrowing plan the sow never reached: still open once that
 *  cycle has farrowed (e.g. she farrowed early). Shown as "Missed" — not
 *  overdue — and kept off the calendar. */
export function isMissedBeforeFarrowing(
  record: VaccinationRecord,
  breeding: Pick<Breeding, 'completed'> | null | undefined,
): boolean {
  return (
    !record.completed &&
    record.type === 'sow' &&
    Boolean(breeding?.completed) &&
    SOW_COLS.some((c) => c.key === record.timingKey && c.phase === 'before')
  )
}

// ── Transfer to Farrowing Pen ──────────────────────────────────────────────
// Planned automatically when the pregnancy is confirmed (server side), 7 Days
// Before farrowing; a normal Practice record recognised by name + column
// (same rule as the server). Done from its day, 7 days before farrowing.
export const PEN_TRANSFER_NAME = 'Transfer to Farrowing Pen'

export function isPenTransfer(record: { type: 'sow' | 'piglet'; timingKey: string | null; name?: string }): boolean {
  return (
    record.type === 'sow' &&
    record.timingKey === '7d-bf' &&
    (record.name ?? '').trim().toLowerCase() === PEN_TRANSFER_NAME.toLowerCase()
  )
}

/** "Clean Farrowing Pen" — planned automatically with the pen move, in
 *  the 10 Days Before column (3 days before she moves in, so it can dry).
 *  A normal Practice plan, recognised by its name + column. */
export const PEN_CLEANING = { name: 'Clean Farrowing Pen', timingKey: '10d-bf', daysBefore: 10, lastDayBefore: 8 } as const
export const PEN_TRANSFER = { name: PEN_TRANSFER_NAME, timingKey: '7d-bf', daysBefore: 7, lastDayBefore: 1 } as const
/** The pen cleaning can be marked from this many days before farrowing. */
export const PEN_CLEAN_FROM_DAYS = 14

export function isPenCleaning(record: { type: 'sow' | 'piglet'; timingKey: string | null; name?: string }): boolean {
  return (
    record.type === 'sow' &&
    record.timingKey === PEN_CLEANING.timingKey &&
    (record.name ?? '').trim().toLowerCase() === PEN_CLEANING.name.toLowerCase()
  )
}

/** The pen cleaning or the pen move — part of every pregnancy: not
 *  editable or deletable, never given as a task; done by whoever farrows her. */
/** Planned automatically (the pen cleaning, the pen move, Weaning): never
 *  edited or deleted — only marked done / undone. Same as the server. */
export function isLockedPlan(record: { type: 'sow' | 'piglet'; timingKey: string | null; name?: string }): boolean {
  return isPenPrep(record) || isWeaningPlan(record)
}

export function isPenPrep(record: { type: 'sow' | 'piglet'; timingKey: string | null; name?: string }): boolean {
  return isPenTransfer(record) || isPenCleaning(record)
}

/** The cycle's pen-cleaning plan (open first), or null when it has none. */
export function penCleaningOf(records: VaccinationRecord[], breedingId: string): VaccinationRecord | null {
  const mine = records.filter((r) => r.breedingId === breedingId && isPenCleaning(r))
  return mine.find((r) => !r.completed) ?? mine[0] ?? null
}

/** The cycle's pen-transfer record (open first), or null when it has none. */
export function penTransferOf(records: VaccinationRecord[], breedingId: string): VaccinationRecord | null {
  const mine = records.filter((r) => r.breedingId === breedingId && isPenTransfer(r))
  return mine.find((r) => !r.completed) ?? mine[0] ?? null
}

export type PenTransferState = 'done' | 'upcoming' | 'due' | 'overdue'

/** Where the pen transfer stands for a sow card. The target is ONE day —
 *  the record's date, by default 7 days before the expected farrowing. It
 *  can be marked moved from that day: "due" on it, "overdue" after it. */
export function penTransferStatus(record: VaccinationRecord, expectedFarrowingDate: string, today: string) {
  const target = record.scheduledDate ?? addDaysToDate(expectedFarrowingDate, -7)
  const state: PenTransferState = record.completed
    ? 'done'
    : today > target
      ? 'overdue'
      : today === target
        ? 'due'
        : 'upcoming'
  return {
    target,
    daysBeforeFarrowing: daysBetween(target, expectedFarrowingDate),
    daysUntil: daysBetween(today, target),
    state,
    overdueDays: state === 'overdue' ? daysBetween(target, today) : 0,
    canMarkMoved: !record.completed && today >= target,
  }
}

/** The sow's stage everywhere she's shown (Sow & Boar Management, Sow
 *  Details, Calendar): the Vaccination lifecycle, plus "Awaiting Check" for a
 *  bred sow whose pregnancy isn't confirmed yet. */
export type SowStage = 'gestation' | 'lactating' | 'awaiting' | 'none'

/** Her last farrowing had no live piglets: her cycle ended at farrowing —
 *  Open in the lists, like a weaned sow (her own after-farrowing care stays
 *  open for the usual 37 days). */
export const noLiveLitter = (
  b: { completed?: boolean; farrowingDate?: string | null; bornAlive?: number | null } | null | undefined,
) => Boolean(b?.completed && b.farrowingDate && b.bornAlive === 0)

export function sowStageOf(sowBreedings: Breeding[], today: string): SowStage {
  const { status, breeding } = sowLifecycleOf(sowBreedings as Parameters<typeof sowLifecycleOf>[0], today)
  if (status === 'lactating' && noLiveLitter(breeding as Breeding | null)) return 'none'
  if (status !== 'none') return status
  const active = sowBreedings.find((b) => !b.completed)
  return active && active.pregnancyStatus === 'pending' ? 'awaiting' : 'none'
}

/** The sow timeline split by stage: In Gestation shows Before Farrowing +
 *  Farrowing Day; Lactating shows After Farrowing. Each column keeps its own
 *  date window (always computed against the full SOW_COLS). */
export const SOW_GESTATION_COLS: TimelineCol[] = SOW_COLS.filter((c) => c.phase !== 'after')
export const SOW_AFTER_COLS: TimelineCol[] = SOW_COLS.filter((c) => c.phase === 'after')

/** The date a slot can still be PLANNED for: its column date, or today once
 *  that has passed but the window is still open. Null when the whole window
 *  has passed — such a slot can only be recorded as done. Same rule as the
 *  server (planned dates are today or later). */
export function planDateOf(cols: TimelineCol[], timingKey: string, refDate: string, today: string): string | null {
  const colDate = colDateOf(cols, timingKey, refDate)
  const range = slotDateRangeOf(cols, timingKey, refDate)
  if (!colDate || !range) return null
  if (colDate >= today) return colDate
  return range.maxDate >= today ? today : null
}

/** Collapses consecutive same-phase columns into {phase, count} runs, for
 *  rendering the spanning Before/Farrowing/After (or Birth/Early/Mid/Late)
 *  header band above the column grid. */
export function groupColsByPhase(cols: TimelineCol[]): Array<{ phase: string; count: number }> {
  const groups: Array<{ phase: string; count: number }> = []
  for (const col of cols) {
    const last = groups[groups.length - 1]
    if (last && last.phase === col.phase) last.count++
    else groups.push({ phase: col.phase, count: 1 })
  }
  return groups
}

// ── Gestation summary / piglet age (the Gestation Summary + Litter Info
// panels) ─────────────────────────────────────────────────────────────────

export type GestationPhase = 'completed' | 'unknown' | 'before' | 'farrowing' | 'overdue'

export interface GestationInfo {
  gestationDay: number
  gestationLength: number
  gestationWeek: number
  /** Null only when viewing a completed (history) cycle. */
  daysToFarrowing: number | null
  progress: number
  phase: GestationPhase
}

/** Pure port of VaxSowCentricView's inline `gestationInfo` useMemo — the
 *  Gestation Summary panel's data source. `breeding` needs only the three
 *  date/length fields; `isHistory` is `viewingCycleId !== 'current' ||
 *  breeding.completed` at the call site. */
export function computeGestationInfo(
  breeding: { breedingDate: string; expectedFarrowingDate: string; gestationDays?: number },
  isHistory: boolean,
  today: string,
): GestationInfo {
  const gestationLength = breeding.gestationDays ?? 115
  const gestationDay = Math.max(0, daysBetween(breeding.breedingDate, today))
  const gestationWeek = Math.ceil(gestationDay / 7)
  const daysToFarrowing = isHistory ? null : daysBetween(today, breeding.expectedFarrowingDate)
  const progress = Math.min(100, Math.round((gestationDay / gestationLength) * 100))
  const phase: GestationPhase = isHistory
    ? 'completed'
    : daysToFarrowing === null
      ? 'unknown'
      : daysToFarrowing > 0
        ? 'before'
        : daysToFarrowing === 0
          ? 'farrowing'
          : 'overdue'
  return { gestationDay, gestationLength, gestationWeek, daysToFarrowing, progress, phase }
}

export interface DateGestationInfo {
  gestationDay: number
  gestationWeek: number
}

/** Same `gestationDay`/`gestationWeek` formula as `computeGestationInfo`, but
 *  for an arbitrary `date` (e.g. a custom record's selected Scheduled Date)
 *  instead of "today" — the custom date picker's own gestation-aware
 *  caption. Not clamped to 0: a date before the breeding date (should not
 *  occur in practice, since the picker's own min/max already bound it) would
 *  surface as a negative day rather than being silently hidden. */
export function gestationInfoForDate(breedingDate: string, date: string): DateGestationInfo {
  const gestationDay = daysBetween(breedingDate, date)
  return { gestationDay, gestationWeek: Math.ceil(gestationDay / 7) }
}

export interface PigletAgeInfo {
  ageInDays: number
  ageInWeeks: number
}

/** Pure port of VaxSowCentricView's inline `pigletAgeInfo` useMemo. */
export function computePigletAgeInfo(farrowingDate: string, today: string): PigletAgeInfo {
  const ageInDays = Math.max(0, daysBetween(farrowingDate, today))
  return { ageInDays, ageInWeeks: Math.floor(ageInDays / 7) }
}

/** A minimal shape covering what `canUsePigletView` needs from a breeding —
 *  accepts the full `Breeding` type too (structural typing). */
interface FarrowedBreeding {
  completed: boolean
  farrowingDate?: string | null
  weanedOn?: string | null
}

/** Her litter is weaned on or before `today` (same rule as the server). */
export function isWeanedBy(b: { weanedOn?: string | null } | null | undefined, today: string): boolean {
  return Boolean(b?.weanedOn && b.weanedOn <= today)
}

/** The Weaning plan — planned automatically when she farrows (live
 *  piglets), sow "30 days after" (or an older piglet "Day 30" one). Marking it
 *  done records her weaning. Same as the server. */
export function isWeaningPlan(record: { type: 'sow' | 'piglet'; timingKey: string | null; name?: string }): boolean {
  return (
    String(record.name ?? '').trim().toLowerCase() === 'weaning' &&
    ((record.type === 'sow' && record.timingKey === '30d-af') || (record.type === 'piglet' && record.timingKey === 'd30'))
  )
}

/** Piglet records always belong to a specific litter (see the backend's
 *  `chk_vax_breeding_required_for_piglet`), so the Piglet view is only usable
 *  once the sow has at least one completed breeding with a recorded farrowing
 *  date — never for a sow mid-gestation or with no breeding history at all. */
export function canUsePigletView(mostRecentFarrowing: FarrowedBreeding | null): boolean {
  return Boolean(mostRecentFarrowing?.completed && mostRecentFarrowing.farrowingDate)
}

/** Her last litter while it is still nursing (farrowed ≤ 37 days ago and
 *  not weaned) — even if she has been bred again. Its care stays open until
 *  weaning (see litterCare.ts; same rule as the server). */
export function litterOf<B extends LifecycleBreeding>(breedings: B[], today: string): B | null {
  const farrowed = mostRecentFarrowingOf(breedings.filter((b) => b.completed && b.farrowingDate) as (B & FarrowedBreeding)[])
  if (!farrowed?.farrowingDate || isWeanedBy(farrowed, today)) return null
  const age = daysBetween(farrowed.farrowingDate, today)
  return age >= 0 && age <= LACTATION_WINDOW_DAYS ? farrowed : null
}

/** Her latest litter while its care is still open: up to Day 37 after
 *  farrowing, even once weaned (weaned piglets still get their shots, and
 *  she her own care) or bred again. Same rule as the server (sowStatusOf's
 *  `litter`). */
export function litterCareOf<B extends LifecycleBreeding>(breedings: B[], today: string): B | null {
  const farrowed = mostRecentFarrowingOf(breedings.filter((b) => b.completed && b.farrowingDate) as (B & FarrowedBreeding)[])
  if (!farrowed?.farrowingDate) return null
  const age = daysBetween(farrowed.farrowingDate, today)
  return age >= 0 && age <= LACTATION_WINDOW_DAYS ? farrowed : null
}

/** Most recent completed breeding with a farrowing date, or null. Breedings
 *  need not be pre-sorted — this scans for the latest `farrowingDate`. */
export function mostRecentFarrowingOf<T extends FarrowedBreeding>(breedings: T[]): T | null {
  const farrowed = breedings.filter((b) => b.completed && b.farrowingDate)
  if (farrowed.length === 0) return null
  return farrowed.reduce((latest, b) =>
    (b.farrowingDate as string) > (latest.farrowingDate as string) ? b : latest,
  )
}

// ── Timeline-aware date picker (Scheduled Date constraint) ─────────────────
// A cycle-linked sow record's scheduled date must fall within 4 weeks before
// to 4 weeks after the cycle's farrowing date — the anchor is the expected
// farrowing date for an active/current cycle, or the actual farrowing date
// for a completed/historical one (the caller resolves which, same as
// `VaxTimeline`'s own `refDate`). Not applied to piglet records (no
// Before/Farrowing/After concept) or to a sow with no breeding cycle at all
// (no anchor to constrain against).
const SCHEDULABLE_WINDOW_DAYS = 28

export interface SchedulableWindow {
  farrowingDate: string
  minDate: string
  maxDate: string
}

export function schedulableWindowOf(farrowingDate: string): SchedulableWindow {
  return {
    farrowingDate,
    minDate: addDaysToDate(farrowingDate, -SCHEDULABLE_WINDOW_DAYS),
    maxDate: addDaysToDate(farrowingDate, SCHEDULABLE_WINDOW_DAYS),
  }
}

export type DatePhase = 'before' | 'farrowing' | 'after'

export interface DateTimelinePosition {
  phase: DatePhase
  /** Absolute days from the farrowing date (0 on farrowing day). */
  days: number
}

/** Where `dateStr` sits relative to `farrowingDate` — the "automatically
 *  determine the appropriate timeline position" read-out shown once a date
 *  is picked (display-only: never changes a record's own `timingKey`). */
export function timelinePositionOf(dateStr: string, farrowingDate: string): DateTimelinePosition {
  const offset = daysBetween(farrowingDate, dateStr)
  if (offset === 0) return { phase: 'farrowing', days: 0 }
  return { phase: offset < 0 ? 'before' : 'after', days: Math.abs(offset) }
}

// ── Lifecycle (who can add / change records) ─────────────────────────────
// Same rules as the backend (utils/vaccinationRules.js), which enforces them:
//   'gestation' — an unfinished, CONFIRMED pregnancy: plan and complete sow
//                 records for that cycle (no piglets yet);
//   'lactating' — farrowed within LACTATION_WINDOW_DAYS and not rebred:
//                 after-farrowing sow records and piglet records;
//   'none'      — open / awaiting a check / unsuccessful / past weaning:
//                 records are view-only.

/** Lactation ends with the last scheduled column (piglet "Day 37") — the
 *  latest her litter counts as nursing when no weaning is recorded. */
export const LACTATION_WINDOW_DAYS = 37

/** Her litter's Weaning is planned this many days after farrowing (the
 *  automatic Weaning plan) — the weaning date shown everywhere. */
export const PLANNED_WEANING_DAYS = 30

export type SowLifecycle = 'gestation' | 'lactating' | 'none'

interface LifecycleBreeding {
  id: string
  completed: boolean
  pregnancyStatus: string
  farrowingDate?: string | null
  weanedOn?: string | null
}

export function sowLifecycleOf<B extends LifecycleBreeding>(
  breedings: B[],
  today: string,
): { status: SowLifecycle; breeding: B | null } {
  const active = breedings.find((b) => !b.completed)
  if (active) {
    // Rebred (or awaiting a check): never lactating any more.
    return active.pregnancyStatus === 'confirmed'
      ? { status: 'gestation', breeding: active }
      : { status: 'none', breeding: active }
  }
  const farrowed = mostRecentFarrowingOf(breedings.filter((b) => b.completed && b.farrowingDate) as (B & FarrowedBreeding)[])
  // Weaned: her litter has ended — Open (same rule as the server).
  if (farrowed?.farrowingDate && !isWeanedBy(farrowed, today)) {
    const age = daysBetween(farrowed.farrowingDate, today)
    if (age >= 0 && age <= LACTATION_WINDOW_DAYS) return { status: 'lactating', breeding: farrowed }
  }
  return { status: 'none', breeding: null }
}

/** Earliest date a record can be marked done: its planned day — never
 *  before it (care follows the recommended schedule). Not planned yet: the
 *  start of its timing column's window (null = no restriction). Same rule
 *  as the server. */
export function completableFromOf(
  record: { type: 'sow' | 'piglet'; timingKey: string | null; scheduledDate: string | null; name?: string },
  refDate: string | null | undefined,
): string | null {
  if (refDate && record.name !== undefined && isPenCleaning({ type: record.type, timingKey: record.timingKey, name: record.name })) {
    return addDaysToDate(refDate, -PEN_CLEAN_FROM_DAYS)
  }
  // Weaning is a farm event: weaned from Day 21 (the farm's rule — All
  // died / Gone early are recorded from her card any day). Same as Mobile.
  if (refDate && isWeaningPlan(record)) return addDaysToDate(refDate, 21)
  if (record.scheduledDate) return record.scheduledDate
  if (record.timingKey && refDate) {
    const range = slotDateRangeOf(record.type === 'piglet' ? PIGLET_COLS : SOW_COLS, record.timingKey, refDate)
    if (range) return range.minDate
  }
  return null
}

/** The three stages shown in lists and tabs — In Gestation, Lactating, Open.
 *  A sow bred but awaiting her pregnancy check counts as Open (her chip
 *  still says "Awaiting Check"). */
export type SowStageGroup = 'gestation' | 'lactating' | 'open'

export const sowStageGroupOf = (stage: SowStage): SowStageGroup =>
  stage === 'gestation' || stage === 'lactating' ? stage : 'open'

/** A lactating sow's day of lactation and weaning date, else null. */
export function lactationOf(
  sowBreedings: Breeding[],
  today: string,
): { day: number; total: number; weaningDate: string } | null {
  const { status, breeding } = sowLifecycleOf(sowBreedings as Parameters<typeof sowLifecycleOf>[0], today)
  if (status !== 'lactating' || !breeding?.farrowingDate) return null
  const day = daysBetween(breeding.farrowingDate, today)
  // One weaning date everywhere: her planned Weaning (30 days after).
  return {
    day,
    total: Math.max(PLANNED_WEANING_DAYS, day),
    weaningDate: addDaysToDate(breeding.farrowingDate, PLANNED_WEANING_DAYS),
  }
}

/** Her stage; a sow with no breeding records yet falls back to her saved
 *  status (In Gestation or Open). */
export function sowStageOrSaved(sowBreedings: Breeding[], today: string, savedInGestation: boolean): SowStage {
  if (sowBreedings.length === 0) return savedInGestation ? 'gestation' : 'none'
  return sowStageOf(sowBreedings, today)
}

/** The sow lists' four groups (Sows & Boars, a caretaker's Assigned Sows):
 *  bred and waiting for her pregnancy check is its own group, so Open is
 *  only the sows ready for breeding. */
export type SowListGroup = SowStageGroup | 'awaiting'

export function sowListGroupOf(
  sow: { id: string; status: string },
  breedings: Breeding[],
  today: string,
): SowListGroup {
  const stage = sowStageOrSaved(
    breedings.filter((b) => b.sowId === sow.id),
    today,
    sow.status === 'In Gestation',
  )
  return stage === 'awaiting' ? 'awaiting' : sowStageGroupOf(stage)
}
