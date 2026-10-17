import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  PiggyBank,
  UserPlus } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatLongDate, formatTime12h, getManilaToday } from '../../lib/dates'
import type { Boar, Breeding, Caretaker, HealthAssessment, Sow, Task } from '../../lib/types'
import { HealthIcon } from '../icons/HealthIcon'

type ActivityType =
  | 'task_created'
  | 'task_completed'
  | 'assessment'
  | 'assessment_alert'
  | 'breeding_created'
  | 'farrowing_recorded'
  | 'sow_registered'
  | 'boar_registered'
  | 'caretaker_invited'

interface ActivityItem {
  id: string
  type: ActivityType
  description: string
  sub?: string
  riskLevel?: 'low' | 'medium' | 'high'
  time: string
  /** Task completion (`tasks.completed_at`) is a DATE column, not a
   *  timestamp — rendering it through the normal Today/Yesterday + clock-time
   *  formatter would fabricate a time of day that was never recorded. Items
   *  flagged here render as a plain long-form date instead. */
  dateOnly?: boolean
}

interface Props {
  /** The Owner's own task list (excludes Caretaker-assigned tasks). */
  tasks: Task[]
  /** Caretaker-assigned tasks — only the ones the Owner completed themselves
   *  are surfaced here (`completedByRole === 'owner'`). */
  caretakerTasks: Task[]
  healthAssessments: HealthAssessment[]
  breedings: Breeding[]
  /** Sow/boar registration has no Caretaker-facing equivalent, so every row
   *  here is Owner-registered (same reasoning as `breedings` below). */
  sows: Sow[]
  boars: Boar[]
  /** Used only for each caretaker's `invitedAt` — an Owner-initiated action
   *  distinct from `caretakerJoined` (the Caretaker's own action, shown on
   *  the "Caretaker Activity" card instead). */
  caretakers: Caretaker[]
  ownerUid: string | undefined
  title?: string
  subtitle?: string
  /** When set, shows a "View All" link in the header pointing here. */
  viewAllTo?: string
}

/**
 * Dashboard-only "Your Recent Activity" — the Owner's own actions, the
 * complement of `RecentActivityCard` (which is exclusively Caretaker
 * activity). Built entirely from data the Dashboard already loads — tasks,
 * health assessments, breedings — with no new backend endpoint: a task is the
 * Owner's own whenever `createdBy` is unset or matches `ownerUid`, an
 * assessment is the Owner's own via `submittedBy`, and every breeding/sow is
 * Owner-recorded since neither has a Caretaker-facing equivalent (farrowing
 * itself is attributed via `farrowedBy.role`).
 */
export function YourActivityCard({
  tasks,
  caretakerTasks,
  healthAssessments,
  breedings,
  sows,
  boars,
  caretakers,
  ownerUid,
  title,
  subtitle,
  viewAllTo,
}: Props) {
  const { t } = useLanguage()

  const activity = useMemo((): ActivityItem[] => {
    if (!ownerUid) return []
    const items: ActivityItem[] = []

    for (const task of tasks) {
      if (task.createdBy && task.createdBy !== ownerUid) continue
      if (task.createdAt) {
        items.push({
          id: `created-${task.id}`,
          type: 'task_created',
          description: t('activityYouCreatedTask'),
          sub: task.title,
          time: task.createdAt,
        })
      }
      if (task.completed && task.completedAt) {
        items.push({
          // Own-task and Caretaker-task ids are supposed to be disjoint sets,
          // but prefix by source anyway so a single id collision can never
          // corrupt React's list reconciliation for every row after it.
          id: `completed-own-${task.id}`,
          type: 'task_completed',
          description: t('activityYouCompletedTask'),
          sub: task.title,
          time: task.completedAt,
          dateOnly: true,
        })
      }
    }

    for (const task of caretakerTasks) {
      if (task.completed && task.completedByRole === 'owner' && task.completedAt) {
        items.push({
          id: `completed-caretaker-${task.id}`,
          type: 'task_completed',
          description: t('activityYouCompletedTask'),
          sub: task.title,
          time: task.completedAt,
          dateOnly: true,
        })
      }
    }

    for (const a of healthAssessments) {
      if (a.submittedBy !== ownerUid) continue
      items.push({
        id: `assessment-${a.id}`,
        type: a.riskLevel === 'low' ? 'assessment' : 'assessment_alert',
        description: t('activityYouRecordedAssessment', { sow: a.sowNumber }),
        sub: a.sowNumber,
        riskLevel: a.riskLevel,
        time: a.createdAt || (a.assessmentDate ? `${a.assessmentDate}T12:00:00` : ''),
      })
    }

    for (const b of breedings) {
      if (b.createdAt) {
        items.push({
          id: `breeding-${b.id}`,
          type: 'breeding_created',
          description: t('activityYouRecordedBreeding', { sow: b.sowNumber }),
          sub: b.sowNumber,
          time: b.createdAt,
        })
      }
      if (b.completed && b.farrowedBy?.role === 'Owner') {
        items.push({
          id: `farrowing-${b.id}`,
          type: 'farrowing_recorded',
          description: t('activityYouRecordedFarrowing', { sow: b.sowNumber }),
          sub: b.sowNumber,
          time: b.farrowingDate ? `${b.farrowingDate}T12:00:00` : b.createdAt,
        })
      }
    }

    for (const s of sows) {
      if (s.createdAt) {
        items.push({
          id: `sow-${s.id}`,
          type: 'sow_registered',
          description: t('activityYouRegisteredSow'),
          sub: s.tagId,
          time: s.createdAt,
        })
      }
    }

    for (const b of boars) {
      if (b.createdAt) {
        items.push({
          id: `boar-${b.id}`,
          type: 'boar_registered',
          description: t('activityYouRegisteredBoar'),
          sub: b.boarNumber,
          time: b.createdAt,
        })
      }
    }

    for (const c of caretakers) {
      if (c.invitedAt) {
        items.push({
          id: `invited-${c.id}`,
          type: 'caretaker_invited',
          description: t('activityYouInvitedCaretaker'),
          sub: c.name,
          time: c.invitedAt,
        })
      }
    }

    return items
      .filter((item) => item.time)
      .sort((x, y) => new Date(y.time).getTime() - new Date(x.time).getTime())
      .slice(0, 8)
  }, [tasks, caretakerTasks, healthAssessments, breedings, sows, boars, caretakers, ownerUid, t])

  const today = getManilaToday()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  function formatActivityTime(item: ActivityItem): string {
    const date = new Date(item.time)
    if (Number.isNaN(date.getTime())) return ''
    // No real time-of-day was ever recorded for this item (e.g. task
    // completion) — show a plain date, never a fabricated clock time.
    if (item.dateOnly) return formatLongDate(date)
    const dateStart = new Date(date)
    dateStart.setHours(0, 0, 0, 0)
    const dateLabel =
      dateStart.getTime() === today.getTime()
        ? t('activityToday')
        : dateStart.getTime() === yesterday.getTime()
          ? t('activityYesterday')
          : formatDate(item.time)
    return `${dateLabel} · ${formatTime12h(date)}`
  }

  const ICON_CONFIG: Record<ActivityType, { bg: string; render: (riskLevel?: string) => React.ReactNode }> = {
    task_created: { bg: 'bg-neutral-100', render: () => <ClipboardList className="size-4 text-neutral-500" /> },
    task_completed: { bg: 'bg-emerald-50', render: () => <CheckCircle2 className="size-4 text-emerald-600" /> },
    assessment: { bg: 'bg-emerald-50', render: () => <HealthIcon className="size-4 text-emerald-600" /> },
    assessment_alert: {
      bg: '',
      render: (risk) => (
        <HealthIcon className={`size-4 ${risk === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
      ),
    },
    breeding_created: { bg: 'bg-emerald-50', render: () => <PiggyBank className="size-4 text-emerald-600" /> },
    farrowing_recorded: { bg: 'bg-pink-50', render: () => <PiggyBank className="size-4 text-pink-600" /> },
    sow_registered: { bg: 'bg-neutral-100', render: () => <PiggyBank className="size-4 text-neutral-500" /> },
    boar_registered: { bg: 'bg-neutral-100', render: () => <PiggyBank className="size-4 text-neutral-500" /> },
    caretaker_invited: { bg: 'bg-neutral-100', render: () => <UserPlus className="size-4 text-neutral-500" /> },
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
          <p className="text-sm font-medium text-neutral-500">{t('noYourActivityTitle')}</p>
          <p className="mt-1 text-xs text-neutral-400">{t('noYourActivityDesc')}</p>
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
                    <span className="font-semibold text-emerald-700">{t('youLabel')}</span>{' '}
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
                    {formatActivityTime(item)}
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
