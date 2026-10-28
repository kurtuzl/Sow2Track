import type React from 'react'
import type { ReactNode } from 'react'
import { SowHeadIcon } from '../icons/PigIcons'
import {
  careKind,
  daysNow,
  dueDateOf,
  KIND,
  notificationStyle,
  pastDueTime,
  relDay,
  riskLabelOf,
  shortDay,
  taskKind,
  type Colour,
  type NameFilter,
  type Urgency,
} from '../../lib/notificationStyle'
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

/** The icon's own colour — the same as on Tasks and the Calendar. */
const COLOUR_CLASS: Record<Colour, string> = {
  farm: 'bg-cyan-50 text-cyan-700',
  health: 'bg-emerald-100 text-emerald-800',
  heat: 'bg-amber-50 text-amber-700',
  care: 'bg-pink-50 text-pink-700',
  sow: 'bg-emerald-50 text-emerald-700',
  litter: 'bg-pink-50 text-pink-700',
  people: 'bg-neutral-100 text-neutral-600',
}
// A light tint on the row while it still needs acting on (red when overdue,
// amber otherwise) — gone, like the label, once read or dealt with.
const RED_ROW = 'bg-red-50/70 hover:bg-red-50'
const AMBER_ROW = 'bg-amber-50/70 hover:bg-amber-50'
/** The word label, only when it needs acting on. */
const URGENCY: Record<Urgency, { labelKey: TranslationKey; className: string; rowClassName: string }> = {
  overdue: { labelKey: 'notifLabelOverdue', className: 'border-red-200 bg-red-50 text-red-700', rowClassName: RED_ROW },
  dueToday: { labelKey: 'notifLabelDueToday', className: 'border-amber-200 bg-amber-50 text-amber-800', rowClassName: AMBER_ROW },
  dueSoon: { labelKey: 'notifLabelDueSoon', className: 'border-amber-200 bg-amber-50 text-amber-800', rowClassName: AMBER_ROW },
  actionNeeded: { labelKey: 'notifLabelActionNeeded', className: 'border-amber-200 bg-amber-50 text-amber-800', rowClassName: AMBER_ROW },
}

// Resolves a notification's translated title/body. The sow number / task
// title embedded in `data` are user-entered content and are only
// interpolated as-is — never translated.
function useNotificationText(notification: AppNotification): { title: string; body: string } {
  const { t } = useLanguage()
  const { type, data } = notification
  // As of today — "in 2 days" sent two days ago is "today" now.
  const days = daysNow(notification)

  const titleKeys: Record<AppNotification['type'], TranslationKey> = {
    farrowingReminder: 'farrowingReminderLabel',
    taskReminder: 'taskReminderLabel',
    taskOverdue: 'taskOverdueLabel',
    sowAttention: 'sowAttentionLabel',
    caretakerJoined: 'caretakerJoinedLabel',
    invitationDeclined: 'invitationDeclinedLabel',
    caretakerAccountDeleted: 'caretakerAccountDeletedLabel',
    caretakerLeaveRequested: 'caretakerLeaveRequestedLabel',
    taskCompleted: 'taskCompletedLabel',
    taskNoteAdded: 'taskNoteAddedLabel',
    farrowingRecorded: 'farrowingRecordedLabel',
    litterEndRecorded: 'litterEndRecordedLabel',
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
  // Task and care notifications say which kind and what happened, e.g.
  // "Farm Task overdue", "Vaccine given".
  const kind = t(KIND[taskKind(data)].labelKey)
  const care = t(KIND[careKind(data.category)].labelKey)
  const title =
    type === 'taskReminder'
      ? t('notifTitleUpcoming', { kind })
      : type === 'taskOverdue'
        ? t('notifTitleOverdue', { kind })
        : type === 'taskCompleted'
          ? t('notifTitleDone', { kind })
          : type === 'taskNoteAdded'
          ? t('notifTitleNote', { kind })
          : type === 'taskReopened'
            ? t('notifTitleReopened', { kind })
            : type === 'taskCreated'
              ? t('notifTitleNew', { kind })
              : type === 'taskEdited'
                ? t('notifTitleChanged', { kind })
                : type === 'taskDeleted'
                  ? t('notifTitleDeleted', { kind })
                  : type === 'healthAssessmentCreated'
                    ? t('notifTitleDone', { kind: t('kindHealthCheck') })
                    : type === 'healthAssessmentUpdated'
                      ? data.actionTaken
                        ? t('notifTitleActionWritten')
                        : t('notifTitleChanged', { kind: t('kindHealthCheck') })
                      : type === 'careDue'
                        ? t('notifTitleDueToday', { kind: care })
                        : type === 'careOverdue'
                          ? t('notifTitleOverdue', { kind: care })
                          : type === 'careUpdatedByCaretaker'
                            ? data.action === 'cleaned'
                              ? t('notifTitlePenCleaned')
                              : data.action === 'moved'
                                ? t('notifTitlePenMoved')
                                : data.action === 'recorded'
                                  ? t('notifTitleGiven', { kind: care })
                                  : data.action === 'changed'
                                    ? t('notifTitleChanged', { kind: care })
                                    : data.action === 'deleted'
                                      ? t('notifTitleRemoved', { kind: care })
                                      : data.action === 'undone'
                                        ? t('notifTitleReopened', { kind: care })
                                        : t('notifTitlePlanned', { kind: care })
                            : t(titleKeys[type])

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
        // Past its day — or its time today: "was due today / yesterday".
        days < 0 || (days === 0 && pastDueTime(notification))
          ? t('notifTaskOverdueBody', { task: data.taskTitle || '', date: relDay(t, data.dueDate || dueDateOf(notification)) })
          : days === 0
          ? t('notifTaskReminderBodyToday', { task: data.taskTitle || '' })
          : days === 1
            ? t('notifTaskReminderBodyOne', { task: data.taskTitle || '' })
            : t('notifTaskReminderBodyMany', { task: data.taskTitle || '', days })
      break
    case 'taskOverdue':
      body = t('notifTaskOverdueBody', {
        task: data.taskTitle || '',
        date: relDay(t, data.dueDate),
      })
      break
    case 'sowAttention':
      // Phase 11 — riskLevel is absent on any notification generated before
      // this change; treat that as "high" (the only band that existed then).
      // Who checked her, when known: "Kurtaker checked OCT 12: high risk."
      body = data.checkedBy
        ? t(data.riskLevel === 'medium' ? 'notifSowAttentionByBodyMedium' : 'notifSowAttentionByBody', {
            name: data.checkedBy,
            sow: data.sowNumber || '',
          })
        : data.riskLevel === 'medium'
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
    case 'caretakerAccountDeleted':
      body = t('notifCaretakerAccountDeletedBody', { name: data.caretakerName || '' })
      break
    case 'caretakerLeaveRequested': {
      // "Still theirs: 2 farrowings, 7 tasks." — plain counts. (Older
      // notices counted assigned sows; there's no sow assignment any more.)
      const farrowings = data.farrowingCount ?? 0
      const tasks = data.activeTaskCount ?? 0
      const what = [
        farrowings > 0
          ? farrowings === 1
            ? t('notifCountFarrowingOne')
            : t('notifCountFarrowings', { n: farrowings })
          : '',
        tasks > 0 ? (tasks === 1 ? t('notifCountTaskOne') : t('notifCountTasks', { n: tasks })) : '',
      ].filter(Boolean)
      body = t('notifCaretakerLeaveRequestedBody', { name: data.caretakerName || '' })
      if (what.length > 0) body += ' ' + t('notifLeaveStillAssigned', { what: what.join(', ') })
      break
    }
    case 'taskCompleted':
      body = t('notifTaskCompletedBody', {
        name: data.caretakerName || '',
        task: data.taskTitle || '',
      })
      break
    case 'taskNoteAdded':
      body = t('notifTaskNoteAddedBody', {
        name: data.caretakerName || '',
        task: data.taskTitle || '',
        note: data.note || '',
      })
      break
    case 'litterEndRecorded':
      body = t(
        data.sowDied
          ? 'notifLitterEndSowDiedBody'
          : data.reason === 'died'
            ? 'notifLitterEndDiedBody'
            : data.reason === 'fostered'
              ? 'notifLitterEndTakenBody'
              : data.reason === 'gone'
                ? 'notifLitterEndGoneBody'
                : 'notifLitterEndWeanedBody',
        { name: data.caretakerName || '', sow: data.sowNumber || '' },
      )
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
      // What the caretaker wrote was done, when that's all that changed.
      body = data.actionTaken
        ? t('notifActionWrittenBody', {
            name: data.caretakerName || '',
            sow: data.sowNumber || '',
            action: data.actionTaken,
          })
        : t('notifHealthAssessmentUpdatedBody', {
            name: data.caretakerName || '',
            sow: data.sowNumber || '',
          })
      break
    case 'heatCheckDue':
    case 'secondHeatCheckDue':
      body = t(type === 'heatCheckDue' ? 'notifHeatCheckDueBody' : 'notifSecondHeatCheckDueBody', {
        sow: data.sowNumber || '',
        from: shortDay(data.from),
        to: shortDay(data.to),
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
        date: relDay(t, data.dueDate),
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
              : data.action === 'undone'
                ? t('notifCareUndoneBody', values)
                : (data.count ?? 1) > 1
                ? t('notifCarePlannedManyBody', values)
                : t('notifCarePlannedBody', values)
      break
    }
  }

  return { title, body }
}

/** "2:23 PM" for today and yesterday (the group already says the day),
 *  else "Oct 12" — one width, so all times line up. */
function shortTime(iso: string | null | undefined, withDate: boolean): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return formatNotificationTime(iso)
  if (!withDate) return formatTime12h(date)
  return formatDate(iso).replace(/,? \d{4}$/, '')
}

/** One title style everywhere: "Farm task overdue", "Leave request". */
/** Who and which sow stand out: the caretaker in bold after a small teal
 *  circle with their initial (like a profile picture — teal means
 *  "caretaker" across the app), the sow in bold after a small pig head
 *  (in a small pink badge, like the logo). A task / care name in quotes is
 *  a little darker, so it reads as a name. */
function highlightNames(
  text: string,
  caretaker: string | null | undefined,
  sow: string | null | undefined,
  onPickName?: (filter: NameFilter) => void,
): ReactNode {
  // Tap a name: only that sow's / caretaker's notifications (not the row's own tap).
  const pick = (filter: NameFilter) =>
    onPickName
      ? {
          onClick: (event: React.MouseEvent) => {
            event.stopPropagation()
            onPickName(filter)
          },
          className: 'cursor-pointer hover:underline',
        }
      : { className: '' }
  const names = [caretaker, sow].filter((n): n is string => Boolean(n && n.trim()))
  const escaped = [...names]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`(${[...escaped, '"[^"]+"'].join('|')})`, 'g'))
  // Only the first mention of each name gets its badge.
  const seen = new Set<string>()
  const first = (part: string) => (seen.has(part) ? false : (seen.add(part), true))
  return parts.map((part, i) =>
    part && part === caretaker && first(part) ? (
      <strong
        key={i}
        data-testid="notification-caretaker"
        onClick={pick({ kind: 'caretaker', name: part }).onClick}
        className={`whitespace-nowrap font-semibold text-neutral-900 ${pick({ kind: 'caretaker', name: part }).className}`}
      >
        <span
          aria-hidden="true"
          data-testid="notification-caretaker-initial"
          className="mr-1 inline-flex size-[18px] -translate-y-px items-center justify-center rounded-full bg-teal-600 align-middle text-[10px] font-bold text-white"
        >
          {part.trim().charAt(0).toUpperCase()}
        </span>
        {part}
      </strong>
    ) : part && part === sow && first(part) ? (
      <strong
        key={i}
        data-testid="notification-sow"
        onClick={pick({ kind: 'sow', name: part }).onClick}
        className={`whitespace-nowrap font-semibold text-neutral-900 ${pick({ kind: 'sow', name: part }).className}`}
      >
        {/* A small pink pig badge (like the logo) — a pair with the caretaker's "K". */}
        <span
          aria-hidden="true"
          data-testid="notification-sow-badge"
          className="mr-1 inline-flex size-[18px] -translate-y-px items-center justify-center rounded-full bg-pink-100 align-middle text-pink-600"
        >
          <SowHeadIcon className="size-3" />
        </span>
        {part}
      </strong>
    ) : part.length > 2 && part.startsWith('"') && part.endsWith('"') ? (
      <span key={i} data-testid="notification-quoted" className="font-medium text-neutral-800">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

function sentenceCase(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : text
}

export function NotificationItem({
  notification,
  onSelect,
  withDate = true,
  onPickName,
}: {
  notification: AppNotification
  onSelect: (notification: AppNotification) => void
  /** Tap a sow / caretaker name to see only theirs. */
  onPickName?: (filter: NameFilter) => void
  /** Show the date next to the time (not needed under Today / Yesterday). */
  withDate?: boolean
}) {
  const { t } = useLanguage()
  const { title, body } = useNotificationText(notification)
  // The icon (in its own colour) says what it's about; a word label says
  // when it needs acting on.
  const { Icon, colour, urgency } = notificationStyle(notification)
  const unread = !notification.read
  const risk = riskLabelOf(notification)
  const label = urgency
    ? URGENCY[urgency]
    : risk === 'high'
      ? { labelKey: 'notifLabelHighRisk' as const, className: 'border-red-200 bg-red-50 text-red-700', rowClassName: '' }
      : risk === 'medium'
        ? { labelKey: 'notifLabelMediumRisk' as const, className: 'border-amber-200 bg-amber-50 text-amber-800', rowClassName: '' }
        : null

  return (
    <button
      type="button"
      data-testid="notification-item"
      data-colour={colour}
      data-urgency={urgency ?? 'none'}
      data-unread={unread ? 'yes' : 'no'}
      onClick={() => onSelect(notification)}
      className={`relative flex min-h-[68px] w-full items-start gap-3 px-4 py-3 text-left transition-colors ${label?.rowClassName || 'hover:bg-neutral-50'}`}
    >
      {/* Unread: one green bar on the left. */}
      {unread && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-[3px] rounded-r bg-emerald-600" />}
      {/* Every icon the same size, in the same round tile. */}
      <div className={`flex size-9 flex-shrink-0 items-center justify-center rounded-full ${COLOUR_CLASS[colour]}`}>
        <Icon className="size-[18px]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          {/* One line — a long title ends with "…". */}
          <span className={`min-w-0 flex-1 truncate text-sm leading-snug text-neutral-900 ${unread ? 'font-semibold' : 'font-medium'}`}>
            {sentenceCase(title)}
          </span>
          {/* Right: the label just left of the time — same line, same place on every row. */}
          <span className="flex flex-shrink-0 items-center gap-2">
            {label && (
              <span
                data-testid="notification-label"
                className={`whitespace-nowrap rounded-full border px-2 py-px text-[11px] font-semibold ${label.className}`}
              >
                {t(label.labelKey)}
              </span>
            )}
            {/* The time in one fixed column, so all times line up. */}
            <span data-testid="notification-time" className="w-14 text-right text-xs text-neutral-400">
              {shortTime(notification.createdAt, withDate)}
            </span>
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-neutral-600">
          {highlightNames(
            body,
            notification.data.caretakerName || notification.data.checkedBy,
            notification.data.sowNumber,
            onPickName,
          )}
        </p>
      </div>
    </button>
  )
}

/** A caretaker's action as a Recent Activity row — the bell's own words,
 *  icon and colour, their name in green; "Needs you" while it does. Same
 *  as Mobile. */
export function CaretakerActivityRow({
  notification,
  time,
  onOpen,
}: {
  notification: AppNotification
  time: string
  onOpen: () => void
}) {
  const { t } = useLanguage()
  const { title, body } = useNotificationText(notification)
  const { Icon, colour, urgency } = notificationStyle(notification)
  const name = notification.data.caretakerName?.trim() || ''
  const at = name ? body.indexOf(name) : -1
  const needsYou = urgency === 'actionNeeded'
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-neutral-50/60 ${needsYou ? 'bg-amber-50/50' : ''}`}
      >
        <div className={`mt-0.5 flex size-9 flex-shrink-0 items-center justify-center rounded-full ${COLOUR_CLASS[colour]}`}>
          <Icon className="size-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-neutral-900">
            {at >= 0 ? (
              <>
                {body.slice(0, at)}
                <span className="font-semibold text-emerald-700">{name}</span>
                {body.slice(at + name.length)}
              </>
            ) : (
              body
            )}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-neutral-500">{title}</span>
            {needsYou && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                {t('notifLabelActionNeeded')}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] font-medium text-neutral-400">{time}</p>
        </div>
      </button>
    </li>
  )
}
