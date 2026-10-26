import type { AppNotification, NotificationType } from './types'

// Every type the Owner notification UI knows how to render + route — kept in
// sync with `NotificationType` by the `satisfies` check below (adding a type
// to the union without adding it here is a compile error).
const KNOWN_TYPES = {
  farrowingReminder: true,
  taskReminder: true,
  taskOverdue: true,
  sowAttention: true,
  caretakerJoined: true,
  invitationDeclined: true,
  caretakerAccountDeleted: true,
  caretakerLeaveRequested: true,
  taskCompleted: true,
  taskNoteAdded: true,
  farrowingRecorded: true,
  litterEndRecorded: true,
  taskReopened: true,
  taskCreated: true,
  taskEdited: true,
  taskDeleted: true,
  healthAssessmentCreated: true,
  healthAssessmentUpdated: true,
  careUpdatedByCaretaker: true,
  heatCheckDue: true,
  secondHeatCheckDue: true,
  heatCheckRecorded: true,
  heatCheckLastDay: true,
  pregnancyConfirmedByCaretaker: true,
  breedingUnsuccessfulByCaretaker: true,
  careDue: true,
  careOverdue: true,
  pregnancyDecisionDue: true,
} satisfies Record<NotificationType, true>

// Rows written by the superseded Health Assessment Request system still exist
// in the database. Its "request completed" event is exactly "a caretaker
// submitted a Health Risk Assessment" (same sow/assessment ids), so it is
// shown and routed as that.
const LEGACY_ALIASES: Record<string, NotificationType> = {
  healthAssessmentRequestCompleted: 'healthAssessmentCreated',
}

/**
 * Makes a server list safe to render: legacy types are mapped onto their
 * current equivalent and any other unknown type is dropped (rather than
 * crashing the bell/panel, which index per-type style/text tables).
 */
export function normalizeNotifications(list: AppNotification[]): AppNotification[] {
  const result: AppNotification[] = []
  for (const n of list) {
    const raw = n.type as string
    if (raw in KNOWN_TYPES) {
      result.push(n)
    } else if (raw in LEGACY_ALIASES) {
      result.push({ ...n, type: LEGACY_ALIASES[raw] })
    }
  }
  return result
}

const TASK_TYPES: ReadonlySet<NotificationType> = new Set<NotificationType>([
  'taskReminder',
  'taskOverdue',
  'taskCompleted',
  'taskNoteAdded',
  'taskReopened',
  'taskCreated',
  'taskEdited',
  'taskDeleted',
])

export function isTaskNotification(notification: AppNotification): boolean {
  return TASK_TYPES.has(notification.type)
}

export interface NotificationDestination {
  path: string
  state?: Record<string, unknown>
}

/**
 * Where tapping a notification takes the Owner — existing pages only, each
 * focused on the notification's own record:
 * - tasks → Tasks with `openTaskId` (TasksPage forwards a caretaker's task to
 *   that caretaker's detail view, since the Owner Tasks page lists only the
 *   Owner's own tasks);
 * - health → Health (Sow Condition) focused on the sow, opening the assessment;
 * - farrowing → that sow's details;
 * - caretaker events → Caretakers, opening that caretaker (or their pending
 *   leave request).
 */
export function notificationDestination(
  notification: AppNotification,
): NotificationDestination {
  switch (notification.type) {
    case 'farrowingReminder':
    case 'farrowingRecorded':
    case 'litterEndRecorded':
      return { path: notification.sowId ? `/sows/${notification.sowId}` : '/gestation' }
    case 'sowAttention':
    case 'healthAssessmentCreated':
    case 'healthAssessmentUpdated':
      return notification.sowId
        ? {
            path: '/sow-condition',
            state: { sowId: notification.sowId, assessmentId: notification.healthAssessmentId },
          }
        : { path: '/sow-condition' }
    case 'taskReminder':
    case 'taskOverdue':
    case 'taskCompleted':
    case 'taskNoteAdded':
    case 'taskReopened':
    case 'taskCreated':
    case 'taskEdited':
    case 'taskDeleted':
      // Always pass `openTaskId`, even when it's `null` (the "deleted" types
      // never have one) — TasksPage tells "arrived from a task notification
      // whose task is gone" apart from "arrived some other way" by the key's
      // presence, so it can show a clear message.
      return { path: '/tasks', state: { openTaskId: notification.taskId } }
    case 'heatCheckDue':
    case 'secondHeatCheckDue':
    case 'heatCheckRecorded':
    case 'heatCheckLastDay':
    case 'pregnancyDecisionDue':
      // Sow in Gestation → Awaiting Confirmation, where the check is recorded.
      return { path: '/gestation', state: { view: 'awaiting' } }
    case 'pregnancyConfirmedByCaretaker':
    case 'breedingUnsuccessfulByCaretaker':
      return { path: notification.sowId ? `/sows/${notification.sowId}` : '/gestation' }
    case 'careDue':
    case 'careOverdue':
      // My Tasks page, that plan highlighted.
      return { path: '/tasks', state: { openPlanId: notification.data.planId ?? null } }
    case 'careUpdatedByCaretaker':
      // That sow's Vaccination, Medication & Practice.
      return notification.sowId ? { path: '/care', state: { vaxSowId: notification.sowId } } : { path: '/care' }
    case 'invitationDeclined':
    case 'caretakerAccountDeleted':
      // A declined invitee isn't on the team (no record to open) — the
      // Caretakers page is where the Owner can invite again.
      return { path: '/caretaker' }
    case 'caretakerJoined':
    case 'caretakerLeaveRequested': {
      const caretakerId = notification.data.caretakerId
      if (!caretakerId) return { path: '/caretaker' }
      const params = new URLSearchParams({ caretakerId })
      // A leave request opens the existing review dialog while it's pending.
      if (notification.type === 'caretakerLeaveRequested') params.set('review', 'leave')
      return { path: `/caretaker?${params.toString()}` }
    }
    default:
      return { path: '/dashboard' }
  }
}
