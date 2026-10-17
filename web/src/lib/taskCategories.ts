import type { ComponentType } from 'react'
import {
  ClipboardCheck,
  ClipboardList,
  Droplets,
  Hand,
  Pill,
  Syringe,
  Wheat } from 'lucide-react'
import { SowHeadIcon } from '../components/icons/PigIcons'
import { getManilaNow, getManilaToday, parseISODate, toISODate } from './dates'
import type { Task, TaskCategory, VaccinationCategory } from './types'
import type { TranslationKey } from './i18n/translations'
import { HealthIcon } from '../components/icons/HealthIcon'

/**
 * Category → color/icon/label config shared by the Calendar and Tasks pages.
 * Mirrors the Figma Make prototype's `getCategoryConfig` (Calendar.tsx) and the
 * category badge classes in Tasks.tsx — colors and labels are pinned to the
 * prototype, not invented here. `labelKey` looks up the display text via
 * `useLanguage().t()` at the call site (this module has no React context).
 */
export interface CategoryConfig {
  labelKey: TranslationKey
  /** Lucide icon, or the app's own sow head. */
  Icon: ComponentType<{ className?: string }>
  /** Icon/text color on calendar chips and the sidebar. */
  textClass: string
  /** Background for calendar chips, sidebar rows, and modal header. */
  bgClass: string
  /** Legend/filter-dot color. */
  dotClass: string
  /** A soft border in the same colour as the text (calendar items). */
  borderClass: string
  /** Task card category pill (Tasks.tsx). */
  badgeClass: string
}

// Colours by kind of work: Heat Check yellow, Health Assessment green,
// Care pink, Expected Farrowing green (same as gestation), Farm Task cyan. Red stays for Missed / Overdue.

/**
 * Breeding-derived calendar events use this pseudo-category — distinct from
 * the task category "farrowing" — so the calendar can filter/color/label an
 * "Expected Farrowing" (gestation due-date) event separately from a
 * farrowing-category task. Not a `TaskCategory`: tasks never carry it.
 */
const EXPECTED_FARROWING_CONFIG: CategoryConfig = {
  labelKey: 'expectedFarrowingTitle',
  Icon: SowHeadIcon,
  textClass: 'text-emerald-700',
  bgClass: 'bg-emerald-50',
  dotClass: 'bg-emerald-500',
  borderClass: 'border-emerald-200',
  badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
}

const CATEGORY_CONFIG: Record<TaskCategory, CategoryConfig> = {
  farrowing: {
    labelKey: 'categoryFarrowing',
    Icon: ClipboardList,
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    dotClass: 'bg-blue-500',
    borderClass: 'border-blue-200',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  feeding: {
    labelKey: 'categoryFeeding',
    Icon: Wheat,
    textClass: 'text-orange-700',
    bgClass: 'bg-orange-50',
    dotClass: 'bg-orange-500',
    borderClass: 'border-orange-200',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200'
  },
  cleaning: {
    labelKey: 'categoryCleaning',
    Icon: Droplets,
    textClass: 'text-cyan-700',
    bgClass: 'bg-cyan-50',
    dotClass: 'bg-cyan-500',
    borderClass: 'border-cyan-200',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200'
  },
  'health-monitoring': {
    labelKey: 'categoryHealthMonitoring',
    Icon: HealthIcon,
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-100',
    dotClass: 'bg-emerald-700',
    borderClass: 'border-emerald-300',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300'
  },
  vaccination: {
    labelKey: 'categoryVaccination',
    Icon: Syringe,
    textClass: 'text-pink-700',
    bgClass: 'bg-pink-50',
    dotClass: 'bg-pink-500',
    borderClass: 'border-pink-200',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200'
  },
  'heat-check': {
    labelKey: 'categoryHeatCheck',
    Icon: ClipboardCheck,
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    dotClass: 'bg-amber-400',
    borderClass: 'border-amber-200',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  general: {
    labelKey: 'categoryGeneral',
    Icon: ClipboardList,
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    dotClass: 'bg-blue-500',
    borderClass: 'border-blue-200',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
  },
}

/**
 * A planned vaccine / medication / practice on the Calendar. All three are
 * ONE category there — "Vaccination, Medication & Practice" (one tab, one
 * pink colour, same as that task category) — each keeping its own icon and
 * label so a Vaccine still reads as a Vaccine. Icons mirror
 * `categoryStyles.ts` (the Health page's own icons).
 */
const VACCINATION_TONE = {
  textClass: 'text-pink-700',
  bgClass: 'bg-pink-50',
  dotClass: 'bg-pink-500',
  borderClass: 'border-pink-200',
  badgeClass: 'bg-pink-50 text-pink-700 border-pink-200'
}
const VACCINATION_CATEGORY_CONFIG: Record<VaccinationCategory, CategoryConfig> = {
  vaccine: { labelKey: 'vaccineCategory', Icon: Syringe, ...VACCINATION_TONE },
  medication: { labelKey: 'medicationCategory', Icon: Pill, ...VACCINATION_TONE },
  practice: { labelKey: 'practiceCategory', Icon: Hand, ...VACCINATION_TONE },
}

const VACCINATION_CATEGORIES = new Set<string>(['vaccine', 'medication', 'practice'])

/** The Calendar category an event belongs to: a planned vaccine /
 *  medication / practice falls under "Vaccination, Medication & Practice". */
export function calendarCategoryOf(category: string | undefined | null): string {
  return category && VACCINATION_CATEGORIES.has(category) ? 'vaccination' : (category ?? 'general')
}

export type TaskStatus = 'completed' | 'overdue' | 'upcoming'

/**
 * The single shared "is this task overdue" definition — not completed, and
 * its due date is before today's Manila date, or it's today and its due
 * time has passed (a task with no time is late only once the day is over).
 * Used by the Tasks, Calendar and Dashboard pages so they never compute it
 * differently. Takes a `Pick` so callers (e.g. the Calendar's own
 * `CalEvent` shape) don't need every Task field just to check this.
 */
export function taskStatus(
  task: Pick<Task, 'completed' | 'dueDate'> & { dueTime?: string | null },
): TaskStatus {
  if (task.completed) return 'completed'
  if (parseISODate(task.dueDate).getTime() < getManilaToday().getTime()) return 'overdue'
  const now = getManilaNow()
  if (task.dueTime && task.dueDate === toISODate(now)) {
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    if (task.dueTime.slice(0, 5) < hhmm) return 'overdue'
  }
  return 'upcoming'
}

/**
 * Whether a task belongs in the Owner's own Tasks page `tasks` state, which
 * only ever loads via `GET /api/tasks` (backend's `isOwnerTask` filter):
 * unassigned, or assigned to a Caretaker but completed by the Owner. Used to
 * re-classify a task client-side after an edit (assignment changed) or after
 * an Owner undoes their own completion of a Caretaker-assigned task
 * (completedByRole clears) — in both cases the task must be DROPPED from
 * this page's state rather than patched in place, otherwise it would keep
 * showing under Owner Active/Completed Tasks instead of moving back to the
 * assigned Caretaker's own Active Tasks (Caretaker Management/Calendar
 * already re-fetch their own assignment-scoped lists independently).
 */
export function isStillOwnerTask(task: Pick<Task, 'assignedTo' | 'completedByRole'>): boolean {
  return !task.assignedTo || task.completedByRole === 'owner'
}

// Used only when completedAt is missing — every completion path
// (POST /api/tasks/:id/complete and /api/tasks/mine/:id/complete) always
// writes a real `completed_at = now()` timestamp server-side now, so this is
// a legacy-data safety net that should never actually trigger in practice.
// An empty string sorts before every real ISO timestamp, guaranteeing a
// record with no completedAt is always treated as the OLDEST entry and can
// never outrank a record with a real completedAt — deliberately NOT a
// dueDate fallback, since a future due date could otherwise make an
// unfinished-looking record sort above a genuinely-completed one.
const MISSING_COMPLETED_AT_SORT_KEY = ''

/**
 * Most-recently-completed first (to the exact timestamp, not just the
 * date) — the order every completed-task/history view (Tasks page
 * "Completed" filter, Caretaker Details Task History) must show completed
 * tasks in. `completedAt` is a full ISO-8601 timestamp (backend's
 * `tasks.completed_at` is TIMESTAMPTZ, written via `now()`), so two tasks
 * completed on the same calendar day still sort correctly by time of day.
 * Never sorts by dueDate, createdAt, title, or id.
 */
export function sortByCompletedDesc<T extends Pick<Task, 'completedAt'>>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) =>
    (b.completedAt ?? MISSING_COMPLETED_AT_SORT_KEY).localeCompare(a.completedAt ?? MISSING_COMPLETED_AT_SORT_KEY),
  )
}

/** Looks up a category's display config, falling back to "general". Checks
 *  the vaccination categories too (a vaccination CalEvent's own `category`
 *  is `vaccine`/`medication`/`practice`, never a `TaskCategory`) — these
 *  three strings never collide with any real `TaskCategory` value, so this
 *  is safe for every existing Task/Tasks-page call site too. */
export function categoryConfig(category: string | undefined | null): CategoryConfig {
  if (category === 'expected-farrowing') return EXPECTED_FARROWING_CONFIG
  if (category && VACCINATION_CATEGORIES.has(category)) {
    return VACCINATION_CATEGORY_CONFIG[category as VaccinationCategory]
  }
  // Every everyday job — General, Cleaning and the old kinds (Feeding,
  // Farrowing) — is one kind: Farm Task (saved data is unchanged).
  if (workKindOf(category) === 'farm') return FARM_TASK_CONFIG
  return CATEGORY_CONFIG[category as TaskCategory] ?? FARM_TASK_CONFIG
}

/** Farm Task: cleaning, repairs, pests, supplies, moving sows… one kind,
 *  in cyan. New ones are saved as 'general'. */
const FARM_TASK_CONFIG: CategoryConfig = {
  labelKey: 'kindFarmTask',
  Icon: ClipboardList,
  textClass: 'text-cyan-700',
  bgClass: 'bg-cyan-50',
  dotClass: 'bg-cyan-500',
  borderClass: 'border-cyan-200',
  badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
}

/** Tasks / Calendar "kind of work" filter groups. */
export type WorkKindKey = 'farm' | 'health-monitoring' | 'heat-check' | 'vaccination'

/** Which "kind of work" a task or calendar item belongs to. Everything
 *  that isn't a check or care — General, Cleaning and the old kinds
 *  (Feeding, Farrowing) — is "Farm tasks". */
export function workKindOf(category: string | undefined | null): WorkKindKey {
  const c = calendarCategoryOf(category)
  if (c === 'health-monitoring' || c === 'heat-check' || c === 'vaccination') return c
  return 'farm'
}

/** The Tasks page's kind filter, in this order. */
export const TASK_FILTER_OPTIONS: { value: WorkKindKey; labelKey: TranslationKey }[] = [
  { value: 'farm', labelKey: 'kindFarmTasks' },
  { value: 'health-monitoring', labelKey: 'kindHealthCheck' },
  { value: 'heat-check', labelKey: 'kindHeatCheck' },
  { value: 'vaccination', labelKey: 'navCare' },
]

/**
 * Calendar-only filter key: adds "expected-farrowing" (breeding due-date
 * events) as its own tab, distinct from the task category "farrowing". The
 * "vaccination" tab covers every planned vaccine / medication / practice
 * (see `calendarCategoryOf`).
 */
export type CalendarFilterKey = 'all' | 'expected-farrowing' | WorkKindKey

/** Calendar "Kind of work": All, Expected Farrowing, Heat Check, Health
 *  Assessment, Care, Farm Tasks (General, Cleaning and the old kinds — each item
 *  keeps its own small label). */
export const CALENDAR_FILTER_TABS: { key: CalendarFilterKey; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'filterAll' },
  { key: 'expected-farrowing', labelKey: 'expectedFarrowingTitle' },
  { key: 'heat-check', labelKey: 'kindHeatCheck' },
  { key: 'health-monitoring', labelKey: 'kindHealthCheck' },
  { key: 'vaccination', labelKey: 'kindCare' },
  { key: 'farm', labelKey: 'kindFarmTasks' },
]

/** Filter chip classes: white with a soft border in the kind's colour; the
 *  chosen one fills with it. "All" is the app's green. */
export function tabClasses(key: CalendarFilterKey, active: boolean): string {
  if (active) {
    switch (key) {
      case 'heat-check':
        return 'bg-amber-500 text-white border-amber-500'
      case 'health-monitoring':
        return 'bg-emerald-700 text-white border-emerald-700'
      case 'vaccination':
        return 'bg-pink-600 text-white border-pink-600'
      case 'expected-farrowing':
        return 'bg-emerald-600 text-white border-emerald-600'
      case 'farm':
        return 'bg-cyan-600 text-white border-cyan-600'
      default:
        return 'bg-emerald-600 text-white border-emerald-600'
    }
  }
  switch (key) {
    case 'heat-check':
      return 'bg-white text-neutral-700 border-amber-200 hover:bg-amber-50'
    case 'health-monitoring':
      return 'bg-white text-neutral-700 border-emerald-300 hover:bg-emerald-50'
    case 'vaccination':
      return 'bg-white text-neutral-700 border-pink-200 hover:bg-pink-50'
    case 'expected-farrowing':
      return 'bg-white text-neutral-700 border-emerald-200 hover:bg-emerald-50'
    case 'farm':
      return 'bg-white text-neutral-700 border-cyan-200 hover:bg-cyan-50'
    default:
      return 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
  }
}
