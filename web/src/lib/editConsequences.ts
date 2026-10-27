import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS, SOW_COLS } from './vaccinationTimeline'
import { dayOf, FIRST_WINDOW, windowsOf, type PregnancyCheck, type OpenHeatTask } from './pregnancyCheck'
import type { Breeding, VaccinationRecord } from './types'

// What a corrected breeding / farrowing date changes — shown on the edit
// form before saving (blue: what moves; amber: what to look at; red: not
// possible). Same rules as the server (breedingController.updateBreeding).

const BEFORE_KEYS = new Set(SOW_COLS.filter((c) => c.offsetDays < 0).map((c) => c.key))
const AFTER_KEYS = new Set(SOW_COLS.filter((c) => c.offsetDays > 0).map((c) => c.key))

export interface MovedPlan {
  name: string
  date: string
}

export interface BreedingEditPreview {
  /** Days the breeding date moved (+ later, - earlier). */
  days: number
  efdFrom: string
  efdTo: string
  plansMoving: number
  tasksMoving: number
  heatTasksMoving: number
  /** Open plans that would land in the past. */
  pastPlans: MovedPlan[]
  /** Recorded heat checks: their corrected day. */
  checkDays: number[]
  /** Care with its own date that is now before the breeding date. */
  otherBefore: string[]
  /** A farrowed cycle: its real gestation length after the change. */
  realGestation: number | null
  /** Awaiting Check: her heat check days, before → after. */
  heatWindows: { before: ReturnType<typeof windowsOf>; after: ReturnType<typeof windowsOf> } | null
  /** Awaiting Check, nothing recorded: the new 1st check window is already over. */
  firstMissedNow: { from: string; to: string } | null
  /** Recorded heat checks that would fall before Day 18 (no longer count). */
  checksTooEarly: { date: string; day: number }[]
  /** Confirmed pregnancy that would be under Day 18 today. */
  confirmedTooEarlyDay: number | null
  /** Not possible: the date would be after her first recorded heat / health check. */
  block: { kind: 'heat' | 'health'; date: string } | null
  /** Only say what she actually has. */
  hasHealthChecks: boolean
  hasDoneCare: boolean
}

/** A corrected breeding date (gestation days stay). Null when nothing changes. */
export function breedingEditPreview(input: {
  breeding: Breeding
  newBreedingDate: string
  records: VaccinationRecord[]
  checks: PregnancyCheck[]
  openHeatTasks: OpenHeatTask[]
  /** Her health check dates on this pregnancy. */
  healthCheckDates?: string[]
  today: string
}): BreedingEditPreview | null {
  const { breeding, newBreedingDate, records, checks, openHeatTasks, today, healthCheckDates = [] } = input
  if (!newBreedingDate || newBreedingDate === breeding.breedingDate) return null
  const days = daysBetween(breeding.breedingDate, newBreedingDate)
  const mine = records.filter((r) => r.breedingId === breeding.id)
  // Waiting for her heat checks (not decided yet).
  const awaiting = !breeding.completed && breeding.pregnancyStatus === 'pending'
  const attempt = checks.filter((c) => c.breedingId === breeding.id && c.attemptDate === breeding.breedingDate)
  const firstCheck = attempt.map((c) => c.checkDate).sort()[0] ?? null
  const firstHealth = [...healthCheckDates].sort()[0] ?? null
  const moving = breeding.completed
    ? []
    : mine.filter(
        (r) => r.type === 'sow' && !r.completed && !r.notNeededReason && r.scheduledDate && r.timingKey && BEFORE_KEYS.has(r.timingKey),
      )
  return {
    days,
    efdFrom: breeding.expectedFarrowingDate,
    efdTo: addDaysToDate(breeding.expectedFarrowingDate, days),
    plansMoving: moving.length,
    tasksMoving: moving.filter((r) => r.task && !r.task.completed).length,
    heatTasksMoving: breeding.completed ? 0 : openHeatTasks.filter((t) => t.sowId === breeding.sowId).length,
    pastPlans: moving
      .map((r) => ({ name: r.name, date: addDaysToDate(r.scheduledDate!, days) }))
      .filter((p, i) => p.date < today && moving[i].scheduledDate! >= today),
    checkDays: checks
      .filter((c) => c.breedingId === breeding.id && c.attemptDate === breeding.breedingDate)
      .map((c) => c.day - days),
    otherBefore: mine
      .filter((r) => !r.timingKey && (r.completedDate ?? r.scheduledDate ?? '') !== '' && (r.completedDate ?? r.scheduledDate)! < newBreedingDate)
      .map((r) => r.name),
    realGestation: breeding.completed && breeding.farrowingDate ? daysBetween(newBreedingDate, breeding.farrowingDate) : null,
    heatWindows: awaiting ? { before: windowsOf(breeding.breedingDate), after: windowsOf(newBreedingDate) } : null,
    firstMissedNow:
      awaiting &&
      attempt.length === 0 &&
      windowsOf(newBreedingDate).first.to < today &&
      windowsOf(breeding.breedingDate).first.to >= today
        ? windowsOf(newBreedingDate).first
        : null,
    checksTooEarly: attempt
      .map((c) => ({ date: c.checkDate, day: dayOf(newBreedingDate, c.checkDate) }))
      .filter((c) => c.day < FIRST_WINDOW.from),
    confirmedTooEarlyDay:
      !breeding.completed && breeding.pregnancyStatus === 'confirmed' && dayOf(newBreedingDate, today) < FIRST_WINDOW.from
        ? dayOf(newBreedingDate, today)
        : null,
    block:
      firstCheck && newBreedingDate > firstCheck
        ? { kind: 'heat', date: firstCheck }
        : firstHealth && newBreedingDate > firstHealth
          ? { kind: 'health', date: firstHealth }
          : null,
    hasHealthChecks: healthCheckDates.length > 0,
    hasDoneCare: mine.some((r) => r.completed),
  }
}

export interface FarrowingEditPreview {
  days: number
  weaningFrom: string
  weaningTo: string
  plansMoving: number
  tasksMoving: number
  pastPlans: MovedPlan[]
  /** Done care dated before the new farrowing date. */
  doneBefore: number
  /** With the new date she is past weaning: her care closes. */
  closes: boolean
  /** Done litter care on this cycle (keeps its dates). */
  doneCount: number
}

/** A corrected farrowing date. Null when nothing changes. */
export function farrowingEditPreview(input: {
  breeding: Breeding
  newFarrowingDate: string
  records: VaccinationRecord[]
  today: string
}): FarrowingEditPreview | null {
  const { breeding, newFarrowingDate, records, today } = input
  const old = breeding.farrowingDate
  if (!old || !newFarrowingDate || newFarrowingDate === old) return null
  const days = daysBetween(old, newFarrowingDate)
  const litterCare = records.filter(
    (r) => r.breedingId === breeding.id && (r.type === 'piglet' || (r.type === 'sow' && r.timingKey && AFTER_KEYS.has(r.timingKey))),
  )
  const moving = litterCare.filter((r) => !r.completed && !r.notNeededReason && r.scheduledDate)
  // Her planned weaning moves with it (one weaning date everywhere).
  const weaningFrom = addDaysToDate(old, PLANNED_WEANING_DAYS)
  const weaningTo = addDaysToDate(newFarrowingDate, PLANNED_WEANING_DAYS)
  return {
    days,
    weaningFrom,
    weaningTo,
    plansMoving: moving.length,
    tasksMoving: moving.filter((r) => r.task && !r.task.completed).length,
    pastPlans: moving
      .map((r) => ({ name: r.name, date: addDaysToDate(r.scheduledDate!, days) }))
      .filter((p, i) => p.date < today && moving[i].scheduledDate! >= today),
    doneBefore: litterCare.filter((r) => r.completed && r.completedDate && r.completedDate < newFarrowingDate).length,
    closes: weaningFrom >= today && weaningTo < today,
    doneCount: litterCare.filter((r) => r.completed).length,
  }
}

/** Her next breeding after this cycle (a farrowing date must be before it). */
export function nextBreedingAfter(breedings: Breeding[], breeding: Breeding): string | null {
  return (
    breedings
      .filter((b) => b.sowId === breeding.sowId && b.id !== breeding.id && b.breedingDate > breeding.breedingDate)
      .map((b) => b.breedingDate)
      .sort()[0] ?? null
  )
}

/** Something to look at before saving (amber) — Save then asks once. */
export const breedingPreviewWarns = (p: BreedingEditPreview | null) =>
  Boolean(
    p &&
      (p.pastPlans.length > 0 ||
        p.checkDays.length > 0 ||
        p.otherBefore.length > 0 ||
        p.firstMissedNow !== null ||
        p.checksTooEarly.length > 0 ||
        p.confirmedTooEarlyDay !== null),
  )
export const farrowingPreviewWarns = (p: FarrowingEditPreview | null) =>
  Boolean(p && (p.pastPlans.length > 0 || p.doneBefore > 0 || p.closes))
