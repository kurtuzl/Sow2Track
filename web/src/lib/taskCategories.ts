import {
  Activity,
  ClipboardList,
  Droplets,
  Heart,
  PiggyBank,
  Syringe,
  Thermometer,
  UserCheck,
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
    textClass: 'text-emerald-600',
    bgClass: 'bg-emerald-50',
    dotClass: 'bg-emerald-400',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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
    textClass: 'text-amber-500',
    bgClass: 'bg-amber-50',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  'assisted-farrowing': {
    labelKey: 'categoryAssistedFarrowing',
    Icon: UserCheck,
    textClass: 'text-teal-600',
    bgClass: 'bg-teal-50',
    dotClass: 'bg-teal-500',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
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
 * Vaccination & Medication's own categories, given their own Calendar
 * config rather than being forced into `TaskCategory` (a vaccination event
 * is never a `Task`, just displayed alongside them). Colors are chosen to
 * not collide with any existing task-category color above. Icons mirror
 * `categoryStyles.ts` (the Vaccination & Medication tab's own icons) for
 * conceptual consistency between the two screens.
 */
const VACCINATION_CATEGORY_CONFIG: Record<VaccinationCategory, CategoryConfig> = {
  vaccine: {
    labelKey: 'vaccineCategory',
    Icon: Syringe,
    textClass: 'text-indigo-600',
    bgClass: 'bg-indigo-50',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  medication: {
    labelKey: 'medicationCategory',
    Icon: Heart,
    textClass: 'text-rose-600',
    bgClass: 'bg-rose-50',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  practice: {
    labelKey: 'practiceCategory',
    Icon: Activity,
    textClass: 'text-cyan-600',
    bgClass: 'bg-cyan-50',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
}

const VACCINATION_CATEGORIES = new Set<string>(['vaccine', 'medication', 'practice'])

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
  { value: 'assisted-farrowing', labelKey: 'categoryAssistedFarrowing' },
]

/**
 * Calendar-only filter key: adds "expected-farrowing" (breeding due-date
 * events) as its own tab, distinct from the task category "farrowing", plus
 * the three Vaccination & Medication categories.
 */
export type CalendarFilterKey = 'all' | 'expected-farrowing' | TaskCategory | VaccinationCategory

/** `<select>`-style options for the three vaccination categories, in the
 *  same shape as `TASK_CATEGORY_OPTIONS` — appended to the Calendar's own
 *  filter tabs below, never inserted into `TASK_CATEGORY_OPTIONS` itself
 *  (that list is also used by the Task create/edit forms, which have
 *  nothing to do with vaccination categories). */
const VACCINATION_CATEGORY_OPTIONS: { value: VaccinationCategory; labelKey: TranslationKey }[] = [
  { value: 'vaccine', labelKey: 'vaccineCategory' },
  { value: 'medication', labelKey: 'medicationCategory' },
  { value: 'practice', labelKey: 'practiceCategory' },
]

/** Calendar page filter tabs, in Figma's original order ("All", "Expected
 *  Farrowing", then task categories), with the three vaccination categories
 *  appended at the end — every existing tab keeps its original position. */
export const CALENDAR_FILTER_TABS: { key: CalendarFilterKey; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'filterAll' },
  { key: 'expected-farrowing', labelKey: 'expectedFarrowingTitle' },
  ...TASK_CATEGORY_OPTIONS.map((option) => ({ key: option.value, labelKey: option.labelKey })),
  ...VACCINATION_CATEGORY_OPTIONS.map((option) => ({ key: option.value, labelKey: option.labelKey })),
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
        return 'bg-emerald-500 text-white border-emerald-500'
      case 'assisted-farrowing':
        return 'bg-teal-600 text-white border-teal-600'
      case 'vaccine':
        return 'bg-indigo-600 text-white border-indigo-600'
      case 'medication':
        return 'bg-rose-600 text-white border-rose-600'
      case 'practice':
        return 'bg-cyan-600 text-white border-cyan-600'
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
      return 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
    case 'assisted-farrowing':
      return 'bg-teal-50 text-teal-600 border-teal-200 hover:bg-teal-100'
    case 'vaccine':
      return 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100'
    case 'medication':
      return 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
    case 'practice':
      return 'bg-cyan-50 text-cyan-600 border-cyan-200 hover:bg-cyan-100'
    default:
      return 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
  }
}

/** Calendar page legend (top-right of the header), in Figma's order, with
 *  the three vaccination categories appended. */
export const CALENDAR_LEGEND: { labelKey: TranslationKey; dotClass: string }[] = [
  { labelKey: 'expectedFarrowingTitle', dotClass: 'bg-emerald-500' },
  { labelKey: 'categoryFeeding', dotClass: 'bg-blue-500' },
  { labelKey: 'categoryCleaning', dotClass: 'bg-purple-500' },
  { labelKey: 'categoryHealthMonitoring', dotClass: 'bg-amber-400' },
  { labelKey: 'farrowingTaskLegend', dotClass: 'bg-emerald-400' },
  { labelKey: 'categoryAssistedFarrowing', dotClass: 'bg-teal-500' },
  { labelKey: 'vaccineCategory', dotClass: 'bg-indigo-500' },
  { labelKey: 'medicationCategory', dotClass: 'bg-rose-500' },
  { labelKey: 'practiceCategory', dotClass: 'bg-cyan-500' },
]
