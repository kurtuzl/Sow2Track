import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  PiggyBank,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SowStatCard } from '../../components/sows/SowStatCard'
import { RecentActivityCard } from '../../components/caretakers/RecentActivityCard'
import { YourActivityCard } from '../../components/dashboard/YourActivityCard'
import { RISK_STYLES } from '../../components/sowCondition/riskStyles'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { breedingApi } from '../../lib/api/breedings'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { notificationApi } from '../../lib/api/notifications'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import {
  formatDate,
  formatLongDate,
  formatTimeString12h,
  formatWeekday,
  getManilaNow,
  getTodayString,
  toISODate,
} from '../../lib/dates'
import {
  daysUntilFarrowing,
  farrowingUrgency,
  gestationDay,
  gestationProgress,
} from '../../lib/gestation'
import { categoryConfig, taskStatus } from '../../lib/taskCategories'
import { useAuth } from '../../hooks/useAuth'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import type {
  AppNotification,
  Boar,
  Breeding,
  Caretaker,
  HealthAssessment,
  RiskLevel,
  Sow,
  Task,
} from '../../lib/types'

const FARROWING_PILL_TONE: Record<ReturnType<typeof farrowingUrgency>, string> = {
  overdue: 'bg-red-50 text-red-700',
  near: 'bg-amber-50 text-amber-700',
  onTrack: 'bg-emerald-50 text-emerald-700',
}

const RISK_RANK: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 }

/** Not-yet-completed tasks, nearest due date + time first — overdue dates
 *  sort before today's, which sort before future dates, so this single
 *  comparator already produces "overdue, then due-today, then upcoming"
 *  without separate bucket-and-concat logic. */
function prioritizeTasks(list: Task[]): Task[] {
  return [...list]
    .filter((task) => !task.completed)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '').localeCompare(b.dueTime || ''),
    )
}

/**
 * Owner Dashboard — the farm overview landing page (Figma Make `Dashboard.tsx`).
 * Every figure here is derived from data this app already loads elsewhere
 * (sows, breedings, tasks, health assessments, notifications); no new backend
 * endpoint was added. Each section summarizes and links to its own detailed
 * page (Sow Condition, Calendar, Tasks) rather than duplicating it.
 */
export function DashboardPage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { currentFarm } = useFarm()
  const navigate = useNavigate()

  const [sows, setSows] = useState<Sow[]>([])
  const [boars, setBoars] = useState<Boar[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  // Caretaker-assigned tasks come from a separate endpoint — `taskApi.list()`
  // (above) deliberately excludes them (Owner's own task list), mirroring
  // `CaretakersPage`'s own split between the two sources.
  const [caretakerTasks, setCaretakerTasks] = useState<Task[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [taskFilter, setTaskFilter] = useState<'owner' | 'caretaker'>('owner')
  // The "Tasks Due" overview card covers BOTH owner and caretaker tasks, so
  // clicking it asks which one to open rather than silently following
  // whatever tab happens to be selected in the Tasks Due card below.
  const [tasksDueMenuOpen, setTasksDueMenuOpen] = useState(false)
  const tasksDueMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!tasksDueMenuOpen) return
    function onClick(e: MouseEvent) {
      if (tasksDueMenuRef.current && !tasksDueMenuRef.current.contains(e.target as Node)) {
        setTasksDueMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [tasksDueMenuOpen])

  const loadData = useCallback(async () => {
    try {
      const [
        sowList,
        boarList,
        breedingList,
        taskList,
        caretakerTaskList,
        caretakerList,
        assessmentList,
        notificationRes,
      ] = await Promise.all([
        sowApi.list(),
        boarApi.list(),
        breedingApi.list(),
        taskApi.list(),
        taskApi.listCaretakerManagement(),
        caretakerApi.list(),
        healthAssessmentApi.list(),
        notificationApi.list(),
      ])
      setSows(sowList)
      setBoars(boarList)
      setBreedings(breedingList)
      setTasks(taskList)
      setCaretakerTasks(caretakerTaskList)
      setCaretakers(caretakerList)
      setAssessments(assessmentList)
      setNotifications(notificationRes.notifications)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('genericError'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const now = getManilaNow()
  const todayISO = getTodayString()

  // ── Overview counts ────────────────────────────────────────────────────
  const activeSows = useMemo(() => sows.filter((s) => !s.archived), [sows])
  const inGestationCount = useMemo(
    () => activeSows.filter((s) => s.status === 'In Gestation').length,
    [activeSows],
  )
  const confirmedBreedings = useMemo(
    () => breedings.filter((b) => !b.completed && b.pregnancyStatus === 'confirmed'),
    [breedings],
  )
  const farrowingSoonCount = useMemo(
    () =>
      confirmedBreedings.filter((b) => {
        const d = daysUntilFarrowing(b.expectedFarrowingDate)
        return d >= 0 && d <= 7
      }).length,
    [confirmedBreedings],
  )

  // ── Tasks — Owner's own list and the Caretaker-assigned complement,
  // shown as two sections within one Tasks Due card. ──────────────────────
  const tomorrowISO = useMemo(() => {
    const tomorrow = new Date(now)
    tomorrow.setDate(tomorrow.getDate() + 1)
    return toISODate(tomorrow)
  }, [now])

  const ownerTasksSorted = useMemo(() => prioritizeTasks(tasks), [tasks])
  const caretakerTasksSorted = useMemo(() => prioritizeTasks(caretakerTasks), [caretakerTasks])

  const tasksDueCount = useMemo(() => {
    const isDueSoon = (task: Task) =>
      !task.completed &&
      (taskStatus(task) === 'overdue' ||
        (taskStatus(task) === 'upcoming' && task.dueDate === todayISO))
    return tasks.filter(isDueSoon).length + caretakerTasks.filter(isDueSoon).length
  }, [tasks, caretakerTasks, todayISO])

  // ── Needs attention (latest medium/high risk assessment per active gestation) ──
  const attentionRows = useMemo(() => {
    return confirmedBreedings
      .map((breeding) => {
        const sow = sows.find((s) => s.id === breeding.sowId)
        const latest = assessments
          .filter((a) => a.breedingId === breeding.id)
          .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate))[0]
        return { breeding, sow, latest }
      })
      .filter((row) => row.latest && (row.latest.riskLevel === 'high' || row.latest.riskLevel === 'medium'))
      .sort((a, b) => RISK_RANK[a.latest!.riskLevel] - RISK_RANK[b.latest!.riskLevel])
      .slice(0, 5)
  }, [confirmedBreedings, sows, assessments])

  // ── Upcoming farrowing (soonest expected date first) ───────────────────
  const upcomingFarrowings = useMemo(
    () =>
      [...confirmedBreedings]
        .sort(
          (a, b) =>
            daysUntilFarrowing(a.expectedFarrowingDate) - daysUntilFarrowing(b.expectedFarrowingDate),
        )
        .slice(0, 5),
    [confirmedBreedings],
  )

  /** Due-status text + color for one task row — "Overdue - {date}[, time]",
   *  "Due today · {time}", "Due tomorrow · {time}", or a plain future date. */
  function taskDueMeta(task: Task): { text: string; colorClass: string } {
    const timeStr = task.dueTime ? formatTimeString12h(task.dueTime) : ''
    if (taskStatus(task) === 'overdue') {
      return {
        text: `${t('overdueDash')}${formatDate(task.dueDate)}${timeStr ? t('atTime', { time: timeStr }) : ''}`,
        colorClass: 'text-red-600',
      }
    }
    if (task.dueDate === todayISO) {
      return {
        text: timeStr ? `${t('taskDueTodayLabel')} · ${timeStr}` : t('taskDueTodayLabel'),
        colorClass: 'text-amber-600',
      }
    }
    if (task.dueDate === tomorrowISO) {
      return {
        text: timeStr ? `${t('taskDueTomorrowLabel')} · ${timeStr}` : t('taskDueTomorrowLabel'),
        colorClass: 'text-neutral-500',
      }
    }
    return {
      text: timeStr ? `${formatDate(task.dueDate)}${t('atTime', { time: timeStr })}` : formatDate(task.dueDate),
      colorClass: 'text-neutral-500',
    }
  }

  /** One Tasks Due row. Owner rows navigate to the Tasks page and highlight
   *  the task there (reuses that page's own existing `openTaskId` nav-state
   *  handling — no changes to the Tasks page needed). Caretaker rows navigate
   *  to the Caretaker page with `?caretakerId=` and open that caretaker's own
   *  detail view (reuses `CaretakersPage`'s existing `detailFor` modal via its
   *  new `caretakerId` query-param handling), so the Owner can immediately
   *  see who owns it. A real query param (not nav state) so the destination
   *  survives a refresh/back-forward and is visible for debugging. */
  function renderTaskRow(task: Task, caretakerName?: string) {
    const cfg = categoryConfig(task.category)
    const Icon = cfg.Icon
    const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
    const due = taskDueMeta(task)
    function handleClick() {
      if (caretakerName && task.assignedTo) {
        navigate(`/caretaker?caretakerId=${encodeURIComponent(task.assignedTo)}`)
      } else {
        navigate('/tasks', { state: { openTaskId: task.id } })
      }
    }
    return (
      <li key={task.id}>
        <button
          type="button"
          onClick={handleClick}
          className="-mx-1 flex w-full items-start gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-neutral-50"
        >
          <div className={`mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-full ${cfg.bgClass}`}>
            <Icon className={`size-4 ${cfg.textClass}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-neutral-900">{task.title}</p>
            {sow && <p className="mt-0.5 truncate text-xs text-neutral-500">{sow.tagId}</p>}
            {caretakerName && (
              <p className="mt-0.5 truncate text-xs font-medium text-neutral-600">{caretakerName}</p>
            )}
            <p className={`mt-0.5 text-xs font-medium ${due.colorClass}`}>{due.text}</p>
          </div>
        </button>
      </li>
    )
  }

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">{t('navDashboard')}</h1>
            <p className="mt-1 text-sm text-neutral-500">
              {currentFarm?.name ? `${currentFarm.name} — ${t('dashboardSubtitle')}` : t('dashboardSubtitle')}
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-5 py-3">
            <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm">
              <Calendar className="size-5" />
            </div>
            <div>
              <div className="text-base font-bold leading-tight text-neutral-900">
                {formatLongDate(now)}
              </div>
              <div className="text-sm font-semibold text-emerald-700">{formatWeekday(now)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6 px-8 py-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loading')}
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              {t('tryAgain')}
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {/* Overview cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <SowStatCard
                icon={PiggyBank}
                label={t('dashboardTotalSows')}
                value={activeSows.length}
                caption={t('dashboardActiveSowsCaption')}
                tone="neutral"
                to="/sows"
              />
              <SowStatCard
                icon={PiggyBank}
                label={t('inGestation')}
                value={inGestationCount}
                caption={t('activePregnanciesCaption')}
                tone="emerald"
                to="/gestation"
              />
              <SowStatCard
                icon={Calendar}
                label={t('dashboardFarrowingSoon')}
                value={farrowingSoonCount}
                caption={t('dashboardWithin7DaysCaption')}
                tone="amber"
                to="/gestation"
              />
              {/* This card covers both Owner and Caretaker tasks, so it asks
                  which to open instead of guessing from the Tasks Due card's
                  own filter tab below. */}
              <div className="relative" ref={tasksDueMenuRef}>
                <button
                  type="button"
                  onClick={() => setTasksDueMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={tasksDueMenuOpen}
                  className="w-full rounded-xl border border-red-200 bg-red-50 p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <CheckSquare className="size-5 text-red-600" />
                    <span className="text-xs font-medium text-red-700">{t('dashboardTasksDue')}</span>
                  </div>
                  <div className="text-3xl font-bold text-red-700">{tasksDueCount}</div>
                  <div className="mt-1 text-xs text-red-600">{t('dashboardOverdueOrDueTodayCaption')}</div>
                </button>

                {tasksDueMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTasksDueMenuOpen(false)
                        navigate('/tasks')
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <span className="flex items-center gap-2">
                        <span className="size-2 flex-shrink-0 rounded-full bg-emerald-600" />
                        {t('ownerTasksLabel')}
                      </span>
                      <span className="text-xs font-semibold text-neutral-400">{ownerTasksSorted.length}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTasksDueMenuOpen(false)
                        navigate('/caretaker#team-members')
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <span className="flex items-center gap-2">
                        <span className="size-2 flex-shrink-0 rounded-full bg-neutral-400" />
                        {t('caretakerTasksLabel')}
                      </span>
                      <span className="text-xs font-semibold text-neutral-400">{caretakerTasksSorted.length}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Needs Attention */}
            <div className="flex flex-col rounded-2xl border border-neutral-100 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="size-5 flex-shrink-0 text-red-600" />
                  <div>
                    <h2 className="text-base font-semibold text-neutral-900">{t('needsAttention')}</h2>
                    <p className="text-xs text-neutral-500">{t('needsAttentionSubtitle')}</p>
                  </div>
                </div>
                <Link
                  to="/sow-condition"
                  className="flex flex-shrink-0 items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700"
                >
                  {t('viewAll')}
                  <ChevronRight className="size-4" />
                </Link>
              </div>

              {attentionRows.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <AlertCircle className="mx-auto mb-2 size-10 text-neutral-200" />
                  <p className="text-sm font-medium text-neutral-500">{t('dashboardNoAttentionTitle')}</p>
                  <p className="mt-1 text-xs text-neutral-400">{t('dashboardNoAttentionDesc')}</p>
                </div>
              ) : (
                <ul className="divide-y divide-neutral-50 px-5">
                  {attentionRows.map(({ breeding, latest }) => {
                    const style = RISK_STYLES[latest!.riskLevel]
                    const Icon = style.Icon
                    const info = latest!.riskIndicators.slice(0, 2).join(', ') || latest!.recommendation
                    return (
                      <li key={breeding.id} className="flex items-start gap-3 py-3.5">
                        <div className={`mt-0.5 flex size-9 flex-shrink-0 items-center justify-center rounded-full ${style.bg}`}>
                          <Icon className={`size-4 ${style.text}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-neutral-900">{breeding.sowNumber}</p>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.bg} ${style.text}`}>
                              {t(style.labelKey)}
                            </span>
                          </div>
                          {info && <p className="mt-0.5 truncate text-xs text-neutral-500">{info}</p>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {/* Tasks Due + Upcoming Farrowing */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              {/* Tasks Due */}
              <div className="flex flex-col rounded-2xl border border-neutral-100 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <ClipboardList className="size-5 flex-shrink-0 text-emerald-600" />
                    <h2 className="text-base font-semibold text-neutral-900">{t('dashboardTasksDue')}</h2>
                  </div>
                  {/* Follows the active filter — Owner Tasks selected goes to
                      the Tasks page, Caretaker Tasks selected goes straight to
                      the Team Members section of the Caretaker page. */}
                  <Link
                    to={taskFilter === 'owner' ? '/tasks' : '/caretaker#team-members'}
                    className="flex flex-shrink-0 items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700"
                  >
                    {t('viewAll')}
                    <ChevronRight className="size-4" />
                  </Link>
                </div>

                {ownerTasksSorted.length === 0 && caretakerTasksSorted.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <ClipboardList className="mx-auto mb-2 size-10 text-neutral-200" />
                    <p className="text-sm font-medium text-neutral-500">{t('dashboardNoTasksDueTitle')}</p>
                    <p className="mt-1 text-xs text-neutral-400">{t('dashboardNoTasksDueDesc')}</p>
                  </div>
                ) : (
                  <div className="px-5 pb-1 pt-3.5">
                    {/* Owner / Caretaker filter — same pill-switch style as the
                        In Gestation / Open filter on Sow Management. */}
                    <div className="inline-flex gap-0 rounded-xl bg-neutral-100 p-1">
                      <button
                        type="button"
                        onClick={() => setTaskFilter('owner')}
                        className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          taskFilter === 'owner'
                            ? 'bg-white text-neutral-900 shadow-sm'
                            : 'text-neutral-500 hover:text-neutral-700'
                        }`}
                      >
                        <span className="size-2 rounded-full bg-emerald-600" />
                        {t('ownerTasksLabel')} ({ownerTasksSorted.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaskFilter('caretaker')}
                        className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          taskFilter === 'caretaker'
                            ? 'bg-white text-neutral-900 shadow-sm'
                            : 'text-neutral-500 hover:text-neutral-700'
                        }`}
                      >
                        <span className="size-2 rounded-full bg-neutral-400" />
                        {t('caretakerTasksLabel')} ({caretakerTasksSorted.length})
                      </button>
                    </div>

                    {taskFilter === 'owner' ? (
                      ownerTasksSorted.length === 0 ? (
                        <p className="py-6 text-center text-xs text-neutral-400">{t('noOwnerTasksDue')}</p>
                      ) : (
                        <ul className="mt-3 divide-y divide-neutral-50">
                          {ownerTasksSorted.slice(0, 5).map((task) => renderTaskRow(task))}
                        </ul>
                      )
                    ) : caretakerTasksSorted.length === 0 ? (
                      <p className="py-6 text-center text-xs text-neutral-400">{t('noCaretakerTasksDue')}</p>
                    ) : (
                      <ul className="mt-3 divide-y divide-neutral-50">
                        {caretakerTasksSorted.slice(0, 5).map((task) =>
                          renderTaskRow(task, caretakers.find((c) => c.id === task.assignedTo)?.name),
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Upcoming Farrowing */}
              <div className="flex flex-col rounded-2xl border border-neutral-100 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <PiggyBank className="size-5 flex-shrink-0 text-emerald-600" />
                    <h2 className="text-base font-semibold text-neutral-900">{t('upcomingFarrowingTitle')}</h2>
                  </div>
                  <Link
                    to="/calendar"
                    className="flex flex-shrink-0 items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700"
                  >
                    {t('viewCalendarAction')}
                    <ChevronRight className="size-4" />
                  </Link>
                </div>

                {upcomingFarrowings.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <PiggyBank className="mx-auto mb-2 size-10 text-neutral-200" />
                    <p className="text-sm font-medium text-neutral-500">{t('dashboardNoUpcomingFarrowing')}</p>
                    <p className="mt-1 text-xs text-neutral-400">{t('dashboardNoUpcomingFarrowingDesc')}</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-neutral-50 px-5">
                    {upcomingFarrowings.map((breeding) => {
                      const daysLeft = daysUntilFarrowing(breeding.expectedFarrowingDate)
                      const urgency = farrowingUrgency(daysLeft)
                      const day = gestationDay(breeding.breedingDate)
                      const progress = gestationProgress(day, breeding.gestationDays)
                      const pillLabel =
                        daysLeft < 0 ? t('overdue') : daysLeft === 0 ? t('dueToday') : t('daysLeftShort', { n: daysLeft })
                      return (
                        <li key={breeding.id} className="py-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-neutral-900">{breeding.sowNumber}</p>
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${FARROWING_PILL_TONE[urgency]}`}>
                              {pillLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-neutral-500">
                            {t('expectedShort', { date: formatDate(breeding.expectedFarrowingDate) })} ·{' '}
                            {t('dayOfGestation', { day })}
                          </p>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* Activity — secondary, kept compact so it never outweighs the
                urgent sections above (each card scrolls internally at
                max-h-[340px]). Side-by-side on desktop, stacked on mobile;
                "Your Recent Activity" is the Owner's own actions, "Caretaker
                Activity" is the existing Caretaker-activity feed also shown
                on the Caretaker page. */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <YourActivityCard
                tasks={tasks}
                caretakerTasks={caretakerTasks}
                healthAssessments={assessments}
                breedings={breedings}
                sows={sows}
                boars={boars}
                caretakers={caretakers}
                ownerUid={user?.uid}
                title={t('yourActivityTitle')}
                subtitle={t('yourActivitySubtitle')}
                viewAllTo="/tasks"
              />
              <RecentActivityCard
                notifications={notifications}
                healthAssessments={assessments}
                ownerUid={user?.uid}
                title={t('caretakerActivityTitle')}
                subtitle={t('caretakerActivitySubtitle')}
                viewAllTo="/caretaker"
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
