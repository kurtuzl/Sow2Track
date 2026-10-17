import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Edit,
  LogOut,
  PiggyBank,
  RotateCcw,
  Trash2,
  UserX,
  Users } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatTime12h, getManilaToday } from '../../lib/dates'
import type { AppNotification, HealthAssessment } from '../../lib/types'
import { HealthIcon } from '../icons/HealthIcon'

type ActivityType =
  | 'assessment'
  | 'assessment_alert'
  | 'assessment_updated'
  | 'task_completed'
  | 'task_reopened'
  | 'task_created'
  | 'task_edited'
  | 'task_deleted'
  | 'farrowing_recorded'
  | 'caretaker_joined'
  | 'invitation_declined'
  | 'leave_requested'

interface ActivityItem {
  id: string
  type: ActivityType
  /** The caretaker's name — rendered as its own highlighted span, never
   *  interpolated into `description` (see the row markup below). */
  actorName: string
  /** The verb phrase only, e.g. "completed a task" — `actorName` is
   *  prepended at render time. */
  description: string
  sub?: string
  riskLevel?: 'low' | 'medium' | 'high'
  time: string
}

interface Props {
  notifications: AppNotification[]
  healthAssessments: HealthAssessment[]
  /** The signed-in Owner's own uid — used to tell a Caretaker-submitted
   *  assessment apart from one the Owner recorded themselves (health
   *  assessments carry no role field, only `submittedBy`/`submittedByName`). */
  ownerUid: string | undefined
  /** Overrides the default "Recent Activity" header — used by the Dashboard's
   *  "Caretaker Activity" card for a more specific title. Omitted on
   *  CaretakersPage, which keeps its original generic heading. */
  title?: string
  subtitle?: string
  /** When set, shows a "View All" link in the header pointing here. */
  viewAllTo?: string
}

/**
 * Figma `Caretaker.tsx`'s "Recent Activity" — caretaker joined, a caretaker's
 * health assessment (any risk level, including "Normal"), and a caretaker's
 * completed task. Built entirely from data this app already loads elsewhere:
 * - "joined"/"completed a task" come from the existing Phase 11
 *   `caretakerJoined`/`taskCompleted` Owner notifications (already carry a
 *   resolved `caretakerName`).
 * - Health assessments come from `GET /api/health-assessments`, filtered to
 *   `submittedBy !== ownerUid` — the only way to get *every* risk level
 *   (medium/high-only would miss "Normal", since only medium/high ever
 *   generate a `sowAttention` notification).
 * No new backend endpoint or schema — same approach as the Figma prototype's
 * own `recentActivity` memo, just against the real APIs instead of mock state.
 */
export function RecentActivityCard({
  notifications,
  healthAssessments,
  ownerUid,
  title,
  subtitle,
  viewAllTo,
}: Props) {
  const { t } = useLanguage()

  const activity = useMemo((): ActivityItem[] => {
    const items: ActivityItem[] = []

    for (const n of notifications) {
      const actorName = n.data.caretakerName || ''
      if (n.type === 'caretakerJoined') {
        items.push({
          id: `joined-${n.id}`,
          type: 'caretaker_joined',
          actorName,
          description: t('activityJoinedFarm'),
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskCompleted') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_completed',
          actorName,
          description: t('activityCompletedTask'),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskReopened') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_reopened',
          actorName,
          description: t('activityReopenedTask'),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskCreated') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_created',
          actorName,
          description: t('activityCreatedTask'),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskEdited') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_edited',
          actorName,
          description: t('activityEditedTask'),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskDeleted') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_deleted',
          actorName,
          description: t('activityDeletedTask'),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'farrowingRecorded') {
        items.push({
          id: `farrowing-${n.id}`,
          type: 'farrowing_recorded',
          actorName,
          description: t('activityFarrowedSow', { sow: n.data.sowNumber || '' }),
          time: n.createdAt || '',
        })
      } else if (n.type === 'healthAssessmentUpdated') {
        items.push({
          id: `assessment-updated-${n.id}`,
          type: 'assessment_updated',
          actorName,
          description: t('activityUpdatedAssessment', { sow: n.data.sowNumber || '' }),
          sub: n.data.sowNumber || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'invitationDeclined') {
        items.push({
          id: `invitation-declined-${n.id}`,
          type: 'invitation_declined',
          actorName,
          description: t('activityDeclinedInvitation'),
          time: n.createdAt || '',
        })
      } else if (n.type === 'caretakerLeaveRequested') {
        items.push({
          id: `leave-requested-${n.id}`,
          type: 'leave_requested',
          actorName,
          description: t('activityRequestedLeave'),
          time: n.createdAt || '',
        })
      }
      // "healthAssessmentCreated" notifications are deliberately NOT surfaced
      // here — the healthAssessments loop below already covers every
      // Caretaker-submitted assessment (every risk level, with its badge),
      // straight from GET /api/health-assessments. Adding the notification
      // too would show the same event twice.
    }

    if (ownerUid) {
      for (const a of healthAssessments) {
        if (!a.submittedBy || a.submittedBy === ownerUid) continue
        items.push({
          id: `assessment-${a.id}`,
          type: a.riskLevel === 'low' ? 'assessment' : 'assessment_alert',
          actorName: a.submittedByName || '',
          description: t('activityAssessmentFor', { sow: a.sowNumber }),
          sub: a.sowNumber,
          riskLevel: a.riskLevel,
          // The actual submission timestamp, not assessmentDate (a plain
          // calendar date the caretaker can backdate) — otherwise same-day
          // assessments all collapse to the same noon sort key and lose
          // their real order relative to each other and to every other
          // activity type here, which all already sort by a real timestamp
          // (notification.createdAt).
          time: a.createdAt || (a.assessmentDate ? `${a.assessmentDate}T12:00:00` : ''),
        })
      }
    }

    return items
      .sort((x, y) => new Date(y.time).getTime() - new Date(x.time).getTime())
      .slice(0, 12)
  }, [notifications, healthAssessments, ownerUid, t])

  const today = getManilaToday()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  // Date label + time-of-day, e.g. "Today · 14:05" — every activity type
  // here now carries a real timestamp (see the activity memo above), so the
  // clock time is always meaningful, not just a relative day label.
  function formatActivityTime(iso: string): string {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    const dateStart = new Date(date)
    dateStart.setHours(0, 0, 0, 0)
    const dateLabel =
      dateStart.getTime() === today.getTime()
        ? t('activityToday')
        : dateStart.getTime() === yesterday.getTime()
          ? t('activityYesterday')
          : formatDate(iso)
    return `${dateLabel} · ${formatTime12h(date)}`
  }

  const ICON_CONFIG: Record<
    ActivityType,
    { bg: string; render: (riskLevel?: string) => React.ReactNode }
  > = {
    assessment: { bg: 'bg-emerald-50', render: () => <HealthIcon className="size-4 text-emerald-600" /> },
    assessment_alert: {
      bg: '',
      render: (risk) => (
        <HealthIcon className={`size-4 ${risk === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
      ),
    },
    task_completed: { bg: 'bg-emerald-50', render: () => <CheckCircle2 className="size-4 text-emerald-600" /> },
    task_reopened: { bg: 'bg-amber-50', render: () => <RotateCcw className="size-4 text-amber-600" /> },
    task_created: { bg: 'bg-neutral-100', render: () => <ClipboardList className="size-4 text-neutral-500" /> },
    task_edited: { bg: 'bg-neutral-100', render: () => <Edit className="size-4 text-neutral-500" /> },
    task_deleted: { bg: 'bg-red-50', render: () => <Trash2 className="size-4 text-red-600" /> },
    farrowing_recorded: { bg: 'bg-pink-50', render: () => <PiggyBank className="size-4 text-pink-600" /> },
    caretaker_joined: { bg: 'bg-emerald-50', render: () => <Users className="size-4 text-emerald-600" /> },
    assessment_updated: { bg: 'bg-neutral-100', render: () => <Edit className="size-4 text-neutral-500" /> },
    invitation_declined: { bg: 'bg-neutral-100', render: () => <UserX className="size-4 text-neutral-500" /> },
    leave_requested: { bg: 'bg-amber-50', render: () => <LogOut className="size-4 text-amber-600" /> },
  }

  function riskBadge(riskLevel?: string) {
    if (riskLevel === 'low') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
          <span className="size-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
          {t('activityRiskNormal')}
        </span>
      )
    }
    if (riskLevel === 'medium') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
          <span className="size-1.5 flex-shrink-0 rounded-full bg-amber-500" />
          {t('activityRiskMonitoring')}
        </span>
      )
    }
    if (riskLevel === 'high') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700">
          <span className="size-1.5 flex-shrink-0 rounded-full bg-red-500" />
          {t('activityRiskAttention')}
        </span>
      )
    }
    return null
  }

  return (
    <div className="flex flex-col rounded-2xl border border-neutral-100 bg-white shadow-sm">
      <div className="flex flex-shrink-0 items-center justify-between gap-2.5 border-b border-neutral-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Activity className="size-5 flex-shrink-0 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold text-neutral-900">{title ?? t('recentActivityTitle')}</h2>
            {subtitle && <p className="text-xs text-neutral-500">{subtitle}</p>}
          </div>
        </div>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="flex flex-shrink-0 items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700"
          >
            {t('viewAll')}
            <ChevronRight className="size-4" />
          </Link>
        )}
      </div>
      {activity.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Activity className="mx-auto mb-2 size-10 text-neutral-200" />
          <p className="text-sm font-medium text-neutral-500">{t('noRecentActivityTitle')}</p>
          <p className="mt-1 text-xs text-neutral-400">{t('noRecentActivityDesc')}</p>
        </div>
      ) : (
        <ul
          className="max-h-[340px] divide-y divide-neutral-50 overflow-y-auto py-0.5 pl-5 pr-3 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
        >
          {activity.map((item) => {
            const cfg = ICON_CONFIG[item.type]
            const bg =
              item.type === 'assessment_alert'
                ? item.riskLevel === 'high'
                  ? 'bg-red-50'
                  : 'bg-amber-50'
                : cfg.bg
            const badge = riskBadge(item.riskLevel)
            return (
              <li key={item.id} className="flex items-start gap-3 py-3.5">
                <div
                  className={`mt-0.5 flex size-9 flex-shrink-0 items-center justify-center rounded-full ${bg}`}
                >
                  {cfg.render(item.riskLevel)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug text-neutral-900">
                    {item.actorName && (
                      <span className="font-semibold text-emerald-700">{item.actorName}</span>
                    )}
                    {item.actorName ? ' ' : ''}
                    {item.description}
                  </p>
                  {(item.sub || badge) && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      {item.sub && (
                        <span className="text-xs text-neutral-500">{item.sub}</span>
                      )}
                      {item.sub && badge && <span className="text-xs text-neutral-300">·</span>}
                      {badge}
                    </div>
                  )}
                  <p className="mt-1 text-[11px] font-medium text-neutral-400">
                    {formatActivityTime(item.time)}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
