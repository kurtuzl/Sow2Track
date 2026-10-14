import {
  Activity,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  Heart,
  PiggyBank,
  Syringe,
  Thermometer,
  Wheat,
  type LucideIcon,
} from 'lucide-react'
import { getManilaToday, parseISODate } from './dates'
import type { Task, TaskCategory, VaccinationCategory } from './types'
import type { TranslationKey } from './i18n/translations'

/**
 * Category → color/icon/label config shared by the Calendar and Tasks pages.
 * Mirrors the Figma Make prototype's `getCategoryConfig` (Calendar.tsx) and the
 * category badge classes in Tasks.tsx — colors and labels are pinned to the
 * prototype, not invented here. `labelKey` looks up the display text via
 * `useLanguage().t()` at the call site (this module has no React context).
 */
export interface CategoryConfig {
  labelKey: TranslationKey
  Icon: LucideIcon
  /** Icon/text color on calendar chips and the sidebar. */
  textClass: string
  /** Background for calendar chips, sidebar rows, and modal header. */
  bgClass: string
  /** Legend/filter-dot color. */
  dotClass: string
  /** Task card category pill (Tasks.tsx). */
  badgeClass: string
}

/**
 * Breeding-derived calendar events use this pseudo-category — distinct from
 * the task category "farrowing" — so the calendar can filter/color/label an
 * "Expected Farrowing" (gestation due-date) event separately from a
 * farrowing-category task. Not a `TaskCategory`: tasks never carry it.
 */
const EXPECTED_FARROWING_CONFIG: CategoryConfig = {
  labelKey: 'expectedFarrowingTitle',
  Icon: PiggyBank,
  textClass: 'text-emerald-700',
  bgClass: 'bg-emerald-50',
  dotClass: 'bg-emerald-500',
  badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

const CATEGORY_CONFIG: Record<TaskCategory, CategoryConfig> = {
  farrowing: {
    labelKey: 'categoryFarrowing',
    Icon: PiggyBank,
    textClass: 'text-orange-600',
    bgClass: 'bg-orange-50',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  feeding: {
    labelKey: 'categoryFeeding',
    Icon: Wheat,
    textClass: 'text-blue-600',
    bgClass: 'bg-blue-50',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  cleaning: {
    labelKey: 'categoryCleaning',
    Icon: Droplets,
    textClass: 'text-purple-600',
    bgClass: 'bg-purple-50',
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  'health-monitoring': {
    labelKey: 'categoryHealthMonitoring',
    Icon: Thermometer,
    textClass: 'text-amber-600',
    bgClass: 'bg-amber-50',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  vaccination: {
    labelKey: 'categoryVaccination',
    Icon: Syringe,
    textClass: 'text-pink-600',
    bgClass: 'bg-pink-50',
    dotClass: 'bg-pink-500',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
  },
  // Indigo: calm and its own colour — red is kept for Missed / Overdue only.
  'heat-check': {
    labelKey: 'categoryHeatCheck',
    Icon: ClipboardCheck,
    textClass: 'text-indigo-700',
    bgClass: 'bg-indigo-50',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  general: {
    labelKey: 'categoryGeneral',
    Icon: ClipboardList,
    textClass: 'text-neutral-500',
    bgClass: 'bg-neutral-100',
    dotClass: 'bg-neutral-400',
    badgeClass: 'bg-neutral-100 text-neutral-600 border-neutral-200',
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
  textClass: 'text-pink-600',
  bgClass: 'bg-pink-50',
  dotClass: 'bg-pink-500',
  badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
}
const VACCINATION_CATEGORY_CONFIG: Record<VaccinationCategory, CategoryConfig> = {
  vaccine: { labelKey: 'vaccineCategory', Icon: Syringe, ...VACCINATION_TONE },
  medication: { labelKey: 'medicationCategory', Icon: Heart, ...VACCINATION_TONE },
  practice: { labelKey: 'practiceCategory', Icon: Activity, ...VACCINATION_TONE },
}

const VACCINATION_CATEGORIES = new Set<string>(['vaccine', 'medication', 'practice'])

/** The Calendar category an event belongs to: a planned vaccine /
 *  medication / practice falls under "Vaccination, Medication & Practice". */
export function calendarCategoryOf(category: string | undefined | null): string {
  return category && VACCINATION_CATEGORIES.has(category) ? 'vaccination' : (category ?? 'general')
}

export type TaskStatus = 'completed' | 'overdue' | 'upcoming'

/**
 * The single shared "is this task overdue" definition — due date before
 * today's Manila calendar date, and not completed — used by both the Tasks
 * page and the Calendar page so the two never compute it differently. Takes
 * a `Pick` rather than a full `Task` so callers (e.g. the Calendar's own
 * `CalEvent` shape) don't need every Task field just to check this.
 */
export function taskStatus(task: Pick<Task, 'completed' | 'dueDate'>): TaskStatus {
  if (task.completed) return 'completed'
  return parseISODate(task.dueDate).getTime() < getManilaToday().getTime() ? 'overdue' : 'upcoming'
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
  return CATEGORY_CONFIG[category as TaskCategory] ?? CATEGORY_CONFIG.general
}

/** `<select>` options for the Create/Edit Task forms, in Figma's order. */
export const TASK_CATEGORY_OPTIONS: { value: TaskCategory; labelKey: TranslationKey }[] = [
  { value: 'general', labelKey: 'categoryGeneral' },
  { value: 'feeding', labelKey: 'categoryFeeding' },
  { value: 'cleaning', labelKey: 'categoryCleaning' },
  { value: 'health-monitoring', labelKey: 'categoryHealthMonitoring' },
  { value: 'farrowing', labelKey: 'categoryFarrowing' },
  { value: 'vaccination', labelKey: 'categoryVaccination' },
  { value: 'heat-check', labelKey: 'categoryHeatCheck' },
]

/**
 * Calendar-only filter key: adds "expected-farrowing" (breeding due-date
 * events) as its own tab, distinct from the task category "farrowing". The
 * "vaccination" tab covers every planned vaccine / medication / practice
 * (see `calendarCategoryOf`).
 */
export type CalendarFilterKey = 'all' | 'expected-farrowing' | TaskCategory

/** Calendar page filter tabs, in Figma's original order ("All", "Expected
 *  Farrowing", then task categories) — the last being Vaccination,
 *  Medication & Practice. */
export const CALENDAR_FILTER_TABS: { key: CalendarFilterKey; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'filterAll' },
  { key: 'expected-farrowing', labelKey: 'expectedFarrowingTitle' },
  ...TASK_CATEGORY_OPTIONS.map((option) => ({ key: option.value, labelKey: option.labelKey })),
]

/** Filter-tab pill classes, mirroring Figma's `getTabClasses`. */
export function tabClasses(key: CalendarFilterKey, active: boolean): string {
  if (active) {
    switch (key) {
      case 'all':
      case 'expected-farrowing':
        return 'bg-emerald-600 text-white border-emerald-600'
      case 'feeding':
        return 'bg-blue-600 text-white border-blue-600'
      case 'cleaning':
        return 'bg-purple-600 text-white border-purple-600'
      case 'health-monitoring':
        return 'bg-amber-500 text-white border-amber-500'
      case 'farrowing':
        return 'bg-orange-500 text-white border-orange-500'
      case 'vaccination':
        return 'bg-pink-600 text-white border-pink-600'
      case 'heat-check':
        return 'bg-indigo-600 text-white border-indigo-600'
      default:
        return 'bg-neutral-600 text-white border-neutral-600'
    }
  }
  switch (key) {
    case 'expected-farrowing':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
    case 'feeding':
      return 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100'
    case 'cleaning':
      return 'bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100'
    case 'health-monitoring':
      return 'bg-amber-50 text-amber-600 border-amber-200 hover:bg-amber-100'
    case 'farrowing':
      return 'bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100'
    case 'vaccination':
      return 'bg-pink-50 text-pink-600 border-pink-200 hover:bg-pink-100'
    case 'heat-check':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
    default:
      return 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
  }
}

/** Calendar page legend (top-right of the header), in Figma's order, with
 *  Vaccination, Medication & Practice appended. */
export const CALENDAR_LEGEND: { labelKey: TranslationKey; dotClass: string }[] = [
  { labelKey: 'expectedFarrowingTitle', dotClass: 'bg-emerald-500' },
  { labelKey: 'categoryFeeding', dotClass: 'bg-blue-500' },
  { labelKey: 'categoryCleaning', dotClass: 'bg-purple-500' },
  { labelKey: 'categoryHealthMonitoring', dotClass: 'bg-amber-400' },
  { labelKey: 'farrowingTaskLegend', dotClass: 'bg-orange-500' },
  { labelKey: 'categoryVaccination', dotClass: 'bg-pink-500' },
  { labelKey: 'categoryHeatCheck', dotClass: 'bg-indigo-500' },
  { labelKey: 'categoryGeneral', dotClass: 'bg-neutral-400' },
]
