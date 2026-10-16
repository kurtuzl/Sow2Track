import {
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Edit,
  HeartPulse,
  LogOut,
  MailX,
  PiggyBank,
  RotateCcw,
  Stethoscope,
  Syringe,
  Trash2,
  Users,
} from 'lucide-react'
import { formatDate, formatTime12h } from '../../lib/dates'
import type { AppNotification } from '../../lib/types'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

// Date + time-of-day, e.g. "10/02/2026 · 2:05 PM" — createdAt is a real
// TIMESTAMPTZ from the backend, so the clock time is always meaningful, not
// just the calendar day formatDate() alone would show. Mirrors mobile's
// notification_center_sheet.dart's _formatCreatedAt.
function formatNotificationTime(iso: string | null | undefined): string {
  if (!iso) return formatDate(iso)
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return formatDate(iso)
  return `${formatDate(iso)} · ${formatTime12h(date)}`
}

// Icon + tint per type — no new colours invented, reuses the app's existing
// emerald/blue/red/amber/teal palette the same way riskStyles.ts /
// taskCategories.ts do. Phase 11 adds purple for the Owner-notify-on-
// Caretaker-action types and pink for Farrowing Recorded, matching the Figma
// spec's icon/colour choices. Task Reminder (teal) and Task Completed
// (emerald) were previously both blue, distinguishable only by icon shape —
// each now has its own colour, matching mobile's notification_center_sheet.dart.
const TYPE_STYLE: Record<AppNotification['type'], { Icon: typeof Bell; className: string }> = {
  farrowingReminder: { Icon: PiggyBank, className: 'bg-emerald-50 text-emerald-600' },
  taskReminder: { Icon: CalendarClock, className: 'bg-teal-50 text-teal-600' },
  taskOverdue: { Icon: CalendarClock, className: 'bg-red-50 text-red-600' },
  // HeartPulse, not the generic Bell (which doubles as this file's own
  // fallback icon type) — matches mobile's monitor_heart_rounded.
  sowAttention: { Icon: HeartPulse, className: 'bg-amber-50 text-amber-600' },
  caretakerJoined: { Icon: Users, className: 'bg-purple-50 text-purple-600' },
  invitationDeclined: { Icon: MailX, className: 'bg-purple-50 text-purple-600' },
  caretakerLeaveRequested: { Icon: LogOut, className: 'bg-purple-50 text-purple-600' },
  taskCompleted: { Icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-600' },
  farrowingRecorded: { Icon: PiggyBank, className: 'bg-pink-50 text-pink-700' },
  // Requirement 17 — the rest of the Caretaker actions that notify the Owner.
  taskReopened: { Icon: RotateCcw, className: 'bg-amber-50 text-amber-600' },
  taskCreated: { Icon: ClipboardList, className: 'bg-purple-50 text-purple-600' },
  taskEdited: { Icon: Edit, className: 'bg-blue-50 text-blue-600' },
  taskDeleted: { Icon: Trash2, className: 'bg-red-50 text-red-600' },
  healthAssessmentCreated: { Icon: Stethoscope, className: 'bg-emerald-50 text-emerald-600' },
  healthAssessmentUpdated: { Icon: Stethoscope, className: 'bg-emerald-50 text-emerald-600' },
  careUpdatedByCaretaker: { Icon: Syringe, className: 'bg-teal-50 text-teal-700' },
  heatCheckDue: { Icon: ClipboardCheck, className: 'bg-blue-50 text-blue-600' },
  secondHeatCheckDue: { Icon: ClipboardCheck, className: 'bg-blue-50 text-blue-600' },
  heatCheckRecorded: { Icon: ClipboardCheck, className: 'bg-purple-50 text-purple-600' },
  heatCheckLastDay: { Icon: ClipboardCheck, className: 'bg-amber-50 text-amber-600' },
  pregnancyConfirmedByCaretaker: { Icon: CheckCircle2, className: 'bg-purple-50 text-purple-600' },
  breedingUnsuccessfulByCaretaker: { Icon: PiggyBank, className: 'bg-purple-50 text-purple-600' },
  careDue: { Icon: Syringe, className: 'bg-pink-50 text-pink-600' },
  careOverdue: { Icon: Syringe, className: 'bg-red-50 text-red-600' },
  pregnancyDecisionDue: { Icon: ClipboardCheck, className: 'bg-amber-50 text-amber-600' },
}

// Resolves a notification's translated title/body. The sow number / task
// title embedded in `data` are user-entered content and are only
// interpolated as-is — never translated.
function useNotificationText(notification: AppNotification): { title: string; body: string } {
  const { t } = useLanguage()
  const { type, data } = notification
  const days = data.days ?? 0

  const titleKeys: Record<AppNotification['type'], TranslationKey> = {
    farrowingReminder: 'farrowingReminderLabel',
    taskReminder: 'taskReminderLabel',
    taskOverdue: 'taskOverdueLabel',
    sowAttention: 'sowAttentionLabel',
    caretakerJoined: 'caretakerJoinedLabel',
    invitationDeclined: 'invitationDeclinedLabel',
    caretakerLeaveRequested: 'caretakerLeaveRequestedLabel',
    taskCompleted: 'taskCompletedLabel',
    farrowingRecorded: 'farrowingRecordedLabel',
    taskReopened: 'taskReopenedLabel',
    taskCreated: 'taskCreatedLabel',
    taskEdited: 'taskEditedLabel',
    taskDeleted: 'taskDeletedLabel',
    healthAssessmentCreated: 'healthAssessmentCreatedLabel',
    healthAssessmentUpdated: 'healthAssessmentUpdatedLabel',
    careUpdatedByCaretaker: 'careUpdatedByCaretakerLabel',
    heatCheckDue: 'heatCheckDueLabel',
    secondHeatCheckDue: 'secondHeatCheckDueLabel',
    heatCheckRecorded: 'heatCheckRecordedLabel',
    heatCheckLastDay: 'heatCheckLastDayLabel',
    pregnancyConfirmedByCaretaker: 'pregnancyConfirmedByCaretakerLabel',
    breedingUnsuccessfulByCaretaker: 'breedingUnsuccessfulByCaretakerLabel',
    careDue: 'careDueLabel',
    careOverdue: 'careOverdueLabel',
    pregnancyDecisionDue: 'pregnancyDecisionDueLabel',
  }
  const title = t(titleKeys[type])

  let body = ''
  switch (type) {
    case 'farrowingReminder':
      body =
        days < 0
          ? t('notifFarrowingBodyLate', { sow: data.sowNumber || '', days: -days })
          : days === 0
          ? t('notifFarrowingBodyToday', { sow: data.sowNumber || '' })
          : days === 1
            ? t('notifFarrowingBodyOne', { sow: data.sowNumber || '' })
            : t('notifFarrowingBodyMany', { sow: data.sowNumber || '', days })
      break
    case 'taskReminder':
      body =
        days <= 0
          ? t('notifTaskReminderBodyToday', { task: data.taskTitle || '' })
          : days === 1
            ? t('notifTaskReminderBodyOne', { task: data.taskTitle || '' })
            : t('notifTaskReminderBodyMany', { task: data.taskTitle || '', days })
      break
    case 'taskOverdue':
      body = t('notifTaskOverdueBody', {
        task: data.taskTitle || '',
        date: formatDate(data.dueDate),
      })
      break
    case 'sowAttention':
      // Phase 11 — riskLevel is absent on any notification generated before
      // this change; treat that as "high" (the only band that existed then).
      body =
        data.riskLevel === 'medium'
          ? t('notifSowAttentionBodyMedium', { sow: data.sowNumber || '' })
          : t('notifSowAttentionBody', { sow: data.sowNumber || '' })
      break
    // Phase 11 — Owner-notify-on-Caretaker-action bodies.
    case 'caretakerJoined':
      body = t('notifCaretakerJoinedBody', { name: data.caretakerName || '' })
      break
    case 'invitationDeclined':
      body = t('notifInvitationDeclinedBody', { name: data.caretakerName || '' })
      break
    case 'caretakerLeaveRequested':
      body = t('notifCaretakerLeaveRequestedBody', {
        name: data.caretakerName || '',
        sows: data.assignedSowCount ?? 0,
        tasks: data.activeTaskCount ?? 0,
      })
      break
    case 'taskCompleted':
      body = t('notifTaskCompletedBody', {
        name: data.caretakerName || '',
        task: data.taskTitle || '',
      })
      break
    case 'farrowingRecorded':
      body = t('notifFarrowingRecordedBody', {
        name: data.caretakerName || '',
        sow: data.sowNumber || '',
        bornAlive: data.bornAlive ?? 0,
        totalBorn: data.totalBorn ?? 0,
      })
      break
    case 'taskReopened':
      body = t('notifTaskReopenedBody', { name: data.caretakerName || '', task: data.taskTitle || '' })
      break
    case 'taskCreated':
      body = t('notifTaskCreatedBody', { name: data.caretakerName || '', task: data.taskTitle || '' })
      break
    case 'taskEdited':
      body = t('notifTaskEditedBody', { name: data.caretakerName || '', task: data.taskTitle || '' })
      break
    case 'taskDeleted':
      body = t('notifTaskDeletedBody', { name: data.caretakerName || '', task: data.taskTitle || '' })
      break
    case 'healthAssessmentCreated':
      body = t('notifHealthAssessmentCreatedBody', {
        name: data.caretakerName || '',
        sow: data.sowNumber || '',
      })
      break
    case 'healthAssessmentUpdated':
      body = t('notifHealthAssessmentUpdatedBody', {
        name: data.caretakerName || '',
        sow: data.sowNumber || '',
      })
      break
    case 'heatCheckDue':
    case 'secondHeatCheckDue':
      body = t(type === 'heatCheckDue' ? 'notifHeatCheckDueBody' : 'notifSecondHeatCheckDueBody', {
        sow: data.sowNumber || '',
        from: formatDate(data.from),
        to: formatDate(data.to),
      })
      break
    case 'heatCheckLastDay':
      body = t(data.round === 2 ? 'notifHeatCheckLastDaySecondBody' : 'notifHeatCheckLastDayBody', {
        sow: data.sowNumber || '',
      })
      break
    case 'pregnancyConfirmedByCaretaker':
    case 'breedingUnsuccessfulByCaretaker':
      body = t(
        type === 'pregnancyConfirmedByCaretaker'
          ? 'notifPregnancyConfirmedByCaretakerBody'
          : 'notifBreedingUnsuccessfulByCaretakerBody',
        { name: data.caretakerName || '', sow: data.sowNumber || '' },
      )
      break
    case 'heatCheckRecorded': {
      const values = { name: data.caretakerName || '', sow: data.sowNumber || '', day: data.day ?? 0 }
      body = t(
        data.result === 'heat'
          ? 'notifHeatCheckRecordedHeat'
          : data.result === 'pregnant'
            ? 'notifScanRecordedPregnant'
            : data.result === 'not-pregnant'
              ? 'notifScanRecordedNotPregnant'
              : 'notifHeatCheckRecordedNoHeat',
        values,
      )
      break
    }
    case 'pregnancyDecisionDue':
      body = t('notifPregnancyDecisionDueBody', { sow: data.sowNumber || '', day: data.day ?? 0 })
      break
    case 'careDue':
    case 'careOverdue':
      body = t(type === 'careDue' ? 'notifCareDueBody' : 'notifCareOverdueBody', {
        care: data.name || '',
        sow: data.sowNumber || '',
        date: formatDate(data.dueDate),
      })
      break
    case 'careUpdatedByCaretaker': {
      const values = { name: data.caretakerName || '', care: data.name || '', sow: data.sowNumber || '', n: data.count ?? 1 }
      body =
        data.action === 'cleaned'
          ? t('notifPenCleanedBody', values)
          : data.action === 'moved'
            ? t('notifPenMovedBody', values)
            : data.action === 'recorded'
          ? t('notifCareRecordedBody', values)
          : data.action === 'changed'
            ? t('notifCareChangedBody', values)
            : data.action === 'deleted'
              ? t('notifCareDeletedBody', values)
              : (data.count ?? 1) > 1
                ? t('notifCarePlannedManyBody', values)
                : t('notifCarePlannedBody', values)
      break
    }
  }

  return { title, body }
}

export function NotificationItem({
  notification,
  onSelect,
}: {
  notification: AppNotification
  onSelect: (notification: AppNotification) => void
}) {
  const { title, body } = useNotificationText(notification)
  const { Icon, className } = TYPE_STYLE[notification.type]

  return (
    <button
      type="button"
      onClick={() => onSelect(notification)}
      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-50 ${
        notification.read ? '' : 'bg-emerald-50/40'
      }`}
    >
      <div className={`flex size-9 flex-shrink-0 items-center justify-center rounded-full ${className}`}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-neutral-900">{title}</span>
          {!notification.read && (
            <span className="size-1.5 flex-shrink-0 rounded-full bg-emerald-600" />
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-sm text-neutral-600">{body}</p>
        <p className="mt-1 text-xs text-neutral-400">{formatNotificationTime(notification.createdAt)}</p>
      </div>
      {!notification.read && <CheckCircle2 className="mt-1 size-4 flex-shrink-0 text-neutral-300" />}
    </button>
  )
}
