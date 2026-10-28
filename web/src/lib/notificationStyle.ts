import type { ComponentType } from 'react'
import {
  Bell,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  Fence,
  Hand,
  HeartCrack,
  LogOut,
  MailX,
  UserMinus,
  Pill,
  Syringe,
  Users,
} from 'lucide-react'
import { HealthIcon } from '../components/icons/HealthIcon'
import { SowHeadIcon, SowWithPigletIcon } from '../components/icons/PigIcons'
import type { AppNotification } from './types'
import { getManilaNow, getTodayString, toISODate } from './dates'
import { addDaysToDate } from './vaccinationTimeline'
import type { TranslationKey } from './i18n/translations'

// What each notification looks like: the icon says WHAT it's about, in its
// own colour — the same icon and colour as on Tasks and the Calendar (a Farm
// Task is always cyan, a vaccine always pink). Only when it needs acting on
// does a small word label say so ("Overdue", "Due today", "Action needed").
// The label follows TODAY (not the day it was sent), and stays until the
// work is actually done — reading it only removes the unread bar.

export type IconType = ComponentType<{ className?: string }>
/** How urgent: red late / removed, amber due now / needs you, green done /
 *  good news, grey for your information. */
/** The icon's own colour — the same as everywhere else in the app. */
export type Colour = 'farm' | 'health' | 'heat' | 'care' | 'sow' | 'litter' | 'people'
/** Shown as a small word label, only when it needs acting on. */
export type Urgency = 'overdue' | 'dueToday' | 'dueSoon' | 'actionNeeded'

/** The kind of task or care it's about — the same icon as everywhere else
 *  (Farm Task, Health Assessment, Heat Check, vaccine / medicine / practice). */
export type Kind = 'farm' | 'health' | 'heat' | 'vaccine' | 'medication' | 'practice'
export const KIND: Record<Kind, { Icon: IconType; labelKey: TranslationKey }> = {
  farm: { Icon: ClipboardList, labelKey: 'kindFarmTask' },
  health: { Icon: HealthIcon, labelKey: 'kindHealthCheck' },
  heat: { Icon: ClipboardCheck, labelKey: 'kindHeatCheck' },
  vaccine: { Icon: Syringe, labelKey: 'vaccineCategory' },
  medication: { Icon: Pill, labelKey: 'medicationCategory' },
  practice: { Icon: Hand, labelKey: 'practiceCategory' },
}
export const careKind = (category?: string): Kind =>
  category === 'medication' ? 'medication' : category === 'practice' ? 'practice' : 'vaccine'
export const taskKind = (data: AppNotification['data']): Kind =>
  data.taskAction === 'health_assessment' || data.taskCategory === 'health-monitoring'
    ? 'health'
    : data.taskAction === 'heat_check' || data.taskCategory === 'heat-check'
      ? 'heat'
      : data.taskAction === 'vaccination_record' || data.taskCategory === 'vaccination'
        ? careKind(data.careCategory)
        : 'farm'

const KIND_COLOUR: Record<Kind, Colour> = {
  farm: 'farm',
  health: 'health',
  heat: 'heat',
  vaccine: 'care',
  medication: 'care',
  practice: 'care',
}

/** When it's due: a heat check's window, a due date, or the day it was
 *  sent + "in N days". */
function dueWindow(notification: AppNotification): { from: string; to: string } | null {
  const { data, createdAt } = notification
  if (data.from && data.to) return { from: data.from, to: data.to }
  if (data.dueDate) return { from: data.dueDate, to: data.dueDate }
  if (typeof data.days === 'number' && createdAt) {
    const sent = new Date(createdAt)
    if (Number.isNaN(sent.getTime())) return null
    const due = addDaysToDate(toISODate(sent), data.days)
    return { from: due, to: due }
  }
  return null
}

/** Due today, and its time (e.g. "09:00") has passed — Overdue, the same
 *  moment the Tasks page says so. */
export function pastDueTime(
  notification: AppNotification,
  today: string = getTodayString(),
  now: Date = getManilaNow(),
): boolean {
  const { dueTime } = notification.data
  const due = dueWindow(notification)
  if (!dueTime || !due || due.to !== today) return false
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  return hhmm >= dueTime.slice(0, 5)
}

/** Icon, its colour, and the word label (when it still needs acting on). */
export function notificationStyle(
  notification: AppNotification,
  today: string = getTodayString(),
  now: Date = getManilaNow(),
): {
  Icon: IconType
  colour: Colour
  urgency: Urgency | null
} {
  const style = baseStyle(notification)
  // Already dealt with (or just news): no label. Reading it doesn't clear it
  // — "Mark all as read" must never hide overdue work.
  if (notification.settled || !style.urgency) return { ...style, urgency: null }
  if (style.urgency === 'actionNeeded') return style
  // Before → Due soon; on the day (or within the window) → Due today; after → Overdue.
  const due = dueWindow(notification)
  if (!due) return style
  const urgency: Urgency =
    today < due.from ? 'dueSoon' : today > due.to || pastDueTime(notification, today, now) ? 'overdue' : 'dueToday'
  return { ...style, urgency }
}

/** The "Due today" tab: due today, or a decision waiting now. */
export const isDueTodayTab = (notification: AppNotification, today: string = getTodayString()): boolean => {
  const u = notificationStyle(notification, today).urgency
  return u === 'dueToday' || u === 'actionNeeded'
}
/** The "Overdue" tab. */
export const isOverdueTab = (notification: AppNotification, today: string = getTodayString()): boolean =>
  notificationStyle(notification, today).urgency === 'overdue'
/** The "Caretaker" tab: what a caretaker did. */
export const isFromCaretaker = (notification: AppNotification): boolean => Boolean(notification.data.caretakerName)

/** "To do": still needs doing (has a label), read or not. */
export const isToDo = (notification: AppNotification, today: string = getTodayString()): boolean =>
  notificationStyle(notification, today).urgency !== null

function baseStyle(notification: AppNotification): {
  Icon: IconType
  colour: Colour
  urgency: Urgency | null
} {
  const { type, data } = notification
  const tk = taskKind(data)
  const ck = careKind(data.category)
  const task = { Icon: KIND[tk].Icon, colour: KIND_COLOUR[tk] }
  const care = { Icon: KIND[ck].Icon, colour: 'care' as const }
  const days = data.days ?? 0
  switch (type) {
    case 'farrowingReminder':
      return { Icon: SowHeadIcon, colour: 'sow', urgency: days < 0 ? 'overdue' : days === 0 ? 'dueToday' : 'dueSoon' }
    case 'taskReminder':
      return { ...task, urgency: days <= 0 ? 'dueToday' : 'dueSoon' }
    case 'taskOverdue':
      return { ...task, urgency: 'overdue' }
    // A heads-up, not a job: no "Action needed" — the risk shows instead.
    case 'sowAttention':
      return { Icon: HealthIcon, colour: 'health', urgency: null }
    case 'caretakerJoined':
      return { Icon: Users, colour: 'people', urgency: null }
    case 'invitationDeclined':
      return { Icon: MailX, colour: 'people', urgency: null }
    case 'caretakerAccountDeleted':
      return { Icon: UserMinus, colour: 'people', urgency: null }
    case 'caretakerLeaveRequested':
      return { Icon: LogOut, colour: 'people', urgency: 'actionNeeded' }
    case 'taskCompleted':
    case 'taskNoteAdded':
    case 'taskReopened':
    case 'taskCreated':
    case 'taskEdited':
    case 'taskDeleted':
      return { ...task, urgency: null }
    case 'farrowingRecorded':
    case 'litterEndRecorded':
      return { Icon: SowWithPigletIcon, colour: 'litter', urgency: null }
    case 'healthAssessmentCreated':
    case 'healthAssessmentUpdated':
      return { Icon: HealthIcon, colour: 'health', urgency: null }
    case 'careUpdatedByCaretaker':
      return data.action === 'cleaned'
        ? { Icon: Droplets, colour: 'care', urgency: null }
        : data.action === 'moved'
          ? { Icon: Fence, colour: 'care', urgency: null }
          : { ...care, urgency: null }
    case 'heatCheckDue':
    case 'secondHeatCheckDue':
    case 'heatCheckLastDay':
      return { Icon: ClipboardCheck, colour: 'heat', urgency: 'dueToday' }
    case 'heatCheckRecorded':
      return { Icon: ClipboardCheck, colour: 'heat', urgency: null }
    case 'pregnancyConfirmedByCaretaker':
      return { Icon: SowHeadIcon, colour: 'sow', urgency: null }
    case 'breedingUnsuccessfulByCaretaker':
      return { Icon: HeartCrack, colour: 'sow', urgency: null }
    case 'careDue':
      return { ...care, urgency: 'dueToday' }
    case 'careOverdue':
      return { ...care, urgency: 'overdue' }
    case 'pregnancyDecisionDue':
      return { Icon: SowHeadIcon, colour: 'sow', urgency: 'actionNeeded' }
    default:
      return { Icon: Bell, colour: 'people', urgency: null }
  }
}


// ── The text follows today too ───────────────────────────────────────────

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}
/** The day it was sent (local), as `YYYY-MM-DD`. */
const sentDay = (notification: AppNotification): string | null => {
  if (!notification.createdAt) return null
  const sent = new Date(notification.createdAt)
  return Number.isNaN(sent.getTime()) ? null : toISODate(sent)
}

/** "Due in N days" as of TODAY (the number was counted on the day it was
 *  sent) — negative once it has passed. */
export function daysNow(notification: AppNotification, today: string = getTodayString()): number {
  const days = notification.data.days ?? 0
  const sent = sentDay(notification)
  return sent ? days - (dayNumber(today) - dayNumber(sent)) : days
}

/** The due date of a "due in N days" reminder. */
export function dueDateOf(notification: AppNotification): string | null {
  const sent = sentDay(notification)
  return sent ? addDaysToDate(sent, notification.data.days ?? 0) : null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Oct 15" — with the year only when it isn't this year. */
export function shortDay(iso: string | null | undefined, today: string = getTodayString()): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso ?? ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const md = `${MONTHS[m - 1]} ${d}`
  return String(y) === today.slice(0, 4) ? md : `${md}, ${y}`
}

/** "today", "yesterday", "tomorrow", "3 days ago", else "Oct 2". */
export function relDay(t: Translate, iso: string | null | undefined, today: string = getTodayString()): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso ?? ''
  const diff = dayNumber(today) - dayNumber(iso.slice(0, 10))
  if (diff === 0) return t('notifDayToday')
  if (diff === 1) return t('notifDayYesterday')
  if (diff === -1) return t('notifDayTomorrow')
  if (diff > 1 && diff < 7) return t('notifDaysAgo', { n: diff })
  return t('notifOnDate', { date: shortDay(iso, today) })
}

// ── Neat: the same news grouped, old news tucked away ──────────────────

/** Same kind, same person (and the same day group): one row, "Show N more".
 *  Nothing else that needs acting on — except overdue care of the same day
 *  (one row, not one each) and a caretaker's repeated leave requests (the
 *  newest; the rest under "Show N more"). */
export function groupKey(notification: AppNotification): string | null {
  if (notification.type === 'careOverdue') return 'careOverdue'
  if (notification.type === 'caretakerLeaveRequested') return `leave|${notification.data.caretakerName ?? ''}`
  if (baseStyle(notification).urgency !== null) return null
  // Each sick-sow heads-up stays on its own row.
  if (notification.type === 'sowAttention') return null
  const { type, data } = notification
  return [type, data.caretakerName ?? '', taskKind(data), data.action ?? '', data.category ?? ''].join('|')
}

export interface NotificationGroup {
  lead: AppNotification
  rest: AppNotification[]
}
/** Newest first stays newest first; each group sits where its newest is. */
export function groupNews(items: AppNotification[]): NotificationGroup[] {
  const groups: NotificationGroup[] = []
  const byKey = new Map<string, NotificationGroup>()
  for (const n of items) {
    const key = groupKey(n)
    const found = key ? byKey.get(key) : undefined
    if (found) {
      found.rest.push(n)
      continue
    }
    const group: NotificationGroup = { lead: n, rest: [] }
    groups.push(group)
    if (key) byKey.set(key, group)
  }
  return groups
}

/** The red badge: how many things need you — a caretaker's repeated leave
 *  requests count once. */
export function toDoCount(notifications: AppNotification[]): number {
  const leaveFrom = new Set<string>()
  let n = 0
  for (const item of notifications) {
    if (!isToDo(item)) continue
    if (item.type === 'caretakerLeaveRequested') {
      const who = item.data.caretakerName ?? ''
      if (leaveFrom.has(who)) continue
      leaveFrom.add(who)
    }
    n++
  }
  return n
}

/** Older than 30 days — behind "Show older". */
export function isOld(notification: AppNotification, today: string = getTodayString()): boolean {
  const sent = sentDay(notification)
  return sent !== null && dayNumber(today) - dayNumber(sent) > 30
}

// ── Filter: one sow / one caretaker ──────────────────────────────────────

/** Tap a sow / caretaker name: only their notifications. */
export interface NameFilter {
  kind: 'sow' | 'caretaker'
  name: string
}
export const matchesName = (notification: AppNotification, filter: NameFilter): boolean =>
  filter.kind === 'sow' ? notification.data.sowNumber === filter.name : notification.data.caretakerName === filter.name

/** A health check heads-up shows her risk ("High risk" / "Medium risk") —
 *  information, not "Action needed". None once a newer check says she's fine. */
export function riskLabelOf(notification: AppNotification): 'high' | 'medium' | null {
  if (notification.type !== 'sowAttention' || notification.settled) return null
  return notification.data.riskLevel === 'medium' ? 'medium' : 'high'
}
