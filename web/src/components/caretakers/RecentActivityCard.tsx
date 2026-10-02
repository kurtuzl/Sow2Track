import { useMemo } from 'react'
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Edit,
  PiggyBank,
  RotateCcw,
  Stethoscope,
  Trash2,
  Users,
} from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatTime12h, getManilaToday } from '../../lib/dates'
import type { AppNotification, HealthAssessment } from '../../lib/types'

type ActivityType =
  | 'assessment'
  | 'assessment_alert'
  | 'task_completed'
  | 'task_reopened'
  | 'task_created'
  | 'task_edited'
  | 'task_deleted'
  | 'farrowing_recorded'
  | 'caretaker_joined'

interface ActivityItem {
  id: string
  type: ActivityType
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
export function RecentActivityCard({ notifications, healthAssessments, ownerUid }: Props) {
  const { t } = useLanguage()

  const activity = useMemo((): ActivityItem[] => {
    const items: ActivityItem[] = []

    for (const n of notifications) {
      if (n.type === 'caretakerJoined') {
        items.push({
          id: `joined-${n.id}`,
          type: 'caretaker_joined',
          description: t('activityJoinedFarm', { name: n.data.caretakerName || '' }),
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskCompleted') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_completed',
          description: t('activityCompletedTask', { name: n.data.caretakerName || '' }),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskReopened') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_reopened',
          description: t('activityReopenedTask', { name: n.data.caretakerName || '' }),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskCreated') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_created',
          description: t('activityCreatedTask', { name: n.data.caretakerName || '' }),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskEdited') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_edited',
          description: t('activityEditedTask', { name: n.data.caretakerName || '' }),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'taskDeleted') {
        items.push({
          id: `task-${n.id}`,
          type: 'task_deleted',
          description: t('activityDeletedTask', { name: n.data.caretakerName || '' }),
          sub: n.data.taskTitle || undefined,
          time: n.createdAt || '',
        })
      } else if (n.type === 'farrowingRecorded') {
        items.push({
          id: `farrowing-${n.id}`,
          type: 'farrowing_recorded',
          description: t('activityFarrowedSow', {
            name: n.data.caretakerName || '',
            sow: n.data.sowNumber || '',
          }),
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
          description: t('activityAssessmentFor', {
            name: a.submittedByName || '',
            sow: a.sowNumber,
          }),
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
    assessment: { bg: 'bg-emerald-50', render: () => <Stethoscope className="size-4 text-emerald-600" /> },
    assessment_alert: {
      bg: '',
      render: (risk) => (
        <Stethoscope className={`size-4 ${risk === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
      ),
    },
    task_completed: { bg: 'bg-blue-50', render: () => <CheckCircle2 className="size-4 text-blue-600" /> },
    task_reopened: { bg: 'bg-amber-50', render: () => <RotateCcw className="size-4 text-amber-600" /> },
    task_created: { bg: 'bg-purple-50', render: () => <ClipboardList className="size-4 text-purple-600" /> },
    task_edited: { bg: 'bg-blue-50', render: () => <Edit className="size-4 text-blue-600" /> },
    task_deleted: { bg: 'bg-red-50', render: () => <Trash2 className="size-4 text-red-600" /> },
    farrowing_recorded: { bg: 'bg-pink-50', render: () => <PiggyBank className="size-4 text-pink-600" /> },
    caretaker_joined: { bg: 'bg-emerald-50', render: () => <Users className="size-4 text-emerald-600" /> },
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
      <div className="flex flex-shrink-0 items-center gap-2.5 border-b border-neutral-100 px-5 py-4">
        <Activity className="size-5 flex-shrink-0 text-emerald-600" />
        <h2 className="text-base font-semibold text-neutral-900">{t('recentActivityTitle')}</h2>
      </div>
      {activity.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Activity className="mx-auto mb-2 size-10 text-neutral-200" />
          <p className="text-sm font-medium text-neutral-500">{t('noRecentActivityTitle')}</p>
          <p className="mt-1 text-xs text-neutral-400">{t('noRecentActivityDesc')}</p>
        </div>
      ) : (
        <ul
          className="max-h-[340px] divide-y divide-neutral-50 overflow-y-auto px-5 [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none' }}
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
