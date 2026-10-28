import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, ChevronRight } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate, formatTime12h, getManilaToday } from '../../lib/dates'
import { notificationDestination } from '../../lib/notifications'
import type { AppNotification, HealthAssessment } from '../../lib/types'
import { HealthIcon } from '../icons/HealthIcon'
import { CaretakerActivityRow } from '../notifications/NotificationItem'

/** What a caretaker did that the Owner should see — each shown with the
 *  bell's own words and icon, so the two always match. Not reminders
 *  ("Heat check due", "Care overdue": not something a caretaker did), and
 *  not decisions only the Owner makes. A health check comes from the
 *  assessments themselves (every risk level, with its dot), so its
 *  "healthAssessmentCreated" notice isn't shown twice. */
const CARETAKER_ACTIVITY = new Set<AppNotification['type']>([
  // Sow work
  'farrowingRecorded',
  'litterEndRecorded',
  'heatCheckRecorded',
  'healthAssessmentUpdated',
  'careUpdatedByCaretaker',
  // Tasks
  'taskCompleted',
  'taskNoteAdded',
  'taskCreated',
  'taskEdited',
  'taskReopened',
  'taskDeleted',
  // People
  'caretakerJoined',
  'invitationDeclined',
  'caretakerLeaveRequested',
  'caretakerAccountDeleted',
])

/** How many rows the card keeps (newest first; it scrolls inside). */
const MAX_ROWS = 30

type ActivityItem =
  | { kind: 'notification'; id: string; time: string; notification: AppNotification }
  | { kind: 'assessment'; id: string; time: string; assessment: HealthAssessment }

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
 * "Recent Activity" — everything the farm's caretakers did: sow work
 * (health checks, heat checks, farrowing, weaning, care, pen cleaning /
 * move), tasks, and joining / leaving. Built from data the page already
 * loads (the Owner's notifications + GET /api/health-assessments). A
 * caretaker's Undo removes its notice, so it leaves this list too. Tap a
 * row: the same place the bell opens. Same as Mobile.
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
  const navigate = useNavigate()

  const activity = useMemo((): ActivityItem[] => {
    const items: ActivityItem[] = []
    for (const n of notifications) {
      if (!CARETAKER_ACTIVITY.has(n.type)) continue
      items.push({ kind: 'notification', id: `n-${n.id}`, time: n.createdAt || '', notification: n })
    }
    if (ownerUid) {
      for (const a of healthAssessments) {
        if (!a.submittedBy || a.submittedBy === ownerUid) continue
        items.push({
          kind: 'assessment',
          id: `assessment-${a.id}`,
          // The actual submission time (assessmentDate can be backdated).
          time: a.createdAt || (a.assessmentDate ? `${a.assessmentDate}T12:00:00` : ''),
          assessment: a,
        })
      }
    }
    return items
      .sort((x, y) => new Date(y.time).getTime() - new Date(x.time).getTime())
      .slice(0, MAX_ROWS)
  }, [notifications, healthAssessments, ownerUid])

  const today = getManilaToday()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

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
          {activity.map((item) =>
            item.kind === 'notification' ? (
              <CaretakerActivityRow
                key={item.id}
                notification={item.notification}
                time={formatActivityTime(item.time)}
                onOpen={() => {
                  const { path, state } = notificationDestination(item.notification)
                  navigate(path, state ? { state } : undefined)
                }}
              />
            ) : (
              <AssessmentRow
                key={item.id}
                assessment={item.assessment}
                time={formatActivityTime(item.time)}
                onOpen={() =>
                  navigate('/sow-condition', {
                    state: { sowId: item.assessment.sowId, assessmentId: item.assessment.id },
                  })
                }
              />
            ),
          )}
        </ul>
      )}
    </div>
  )
}

/** A caretaker's health check — with how she was (Normal / Monitoring /
 *  Attention). The same row look as the others (health colour). */
function AssessmentRow({ assessment, time, onOpen }: { assessment: HealthAssessment; time: string; onOpen: () => void }) {
  const { t } = useLanguage()
  const risk =
    assessment.riskLevel === 'high'
      ? { text: 'text-red-700', dot: 'bg-red-500', key: 'activityRiskAttention' as const }
      : assessment.riskLevel === 'medium'
        ? { text: 'text-amber-700', dot: 'bg-amber-500', key: 'activityRiskMonitoring' as const }
        : { text: 'text-emerald-700', dot: 'bg-emerald-500', key: 'activityRiskNormal' as const }
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-neutral-50/60"
      >
        <div className="mt-0.5 flex size-9 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
          <HealthIcon className="size-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-neutral-900">
            <span className="font-semibold text-emerald-700">{assessment.submittedByName || ''}</span>{' '}
            {t('activityAssessmentFor', { sow: assessment.sowNumber })}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${risk.text}`}>
              <span className={`size-1.5 flex-shrink-0 rounded-full ${risk.dot}`} />
              {t(risk.key)}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-medium text-neutral-400">{time}</p>
        </div>
      </button>
    </li>
  )
}
