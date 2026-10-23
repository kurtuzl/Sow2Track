import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  Eye,
  History,
  Hourglass,
  RefreshCw,
  X,
  ChevronRight } from 'lucide-react'
import { PlanHealthCheckModal } from '../../components/sowCondition/PlanHealthCheckModal'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { HealthAssessmentModal } from '../../components/sowCondition/HealthAssessmentModal'
import { AssessmentHistoryModal } from '../../components/sowCondition/AssessmentHistoryModal'
import { AssessmentViewModal } from '../../components/sowCondition/AssessmentViewModal'
import { RISK_STYLES } from '../../components/sowCondition/riskStyles'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { taskApi } from '../../lib/api/tasks'
import { caretakerReturnPath, type BackToCaretaker } from '../../lib/backToCaretaker'
import { calendarReturnState, type BackToCalendar } from '../../lib/backToCalendar'
import { caretakerApi } from '../../lib/api/caretakers'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { formatDate, formatDisplayDate, formatTimeString12h, getTodayString, isPastDue } from '../../lib/dates'
import {
  cappedGestationDay,
  gestationDay as gestationDayOf,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'
import { lactationOf, sowLifecycleOf } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import { signsOf } from '../../lib/assessmentRules'
import { isNothingYetAction } from '../../lib/actionTaken'
import { cycleNumbersOf } from '../../lib/cycles'
import type { AssessmentStage, Breeding, Caretaker, HealthAssessment, RiskLevel, Sow, Task } from '../../lib/types'
import { TaskBanner } from '../../components/ui/TaskBanner'
import { flashElement } from '../../lib/flash'
import { useFlash } from '../../hooks/useFlash'
import { HealthIcon } from '../../components/icons/HealthIcon'
import { ViewAllSowsButton } from '../../components/ui/ViewAllSowsButton'
import { WhoBox } from '../../components/ui/WhoBox'
import { daysBetweenDates } from '../../lib/gestation'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

type RiskFilter = 'all' | RiskLevel | 'none'

/** Her stage now and the cycle a new assessment belongs to — the same rule
 *  as the server (utils/assessmentStage.resolveAssessmentStage). */
function assessmentStageOf(list: Breeding[], today: string): { stage: AssessmentStage; breeding: Breeding | null } {
  const life = sowLifecycleOf(list, today)
  if (life.status === 'gestation' || life.status === 'lactating') return { stage: life.status, breeding: life.breeding }
  // A check that said "not pregnant" (Needs Rebreeding) makes her Open.
  if (life.breeding && !life.breeding.completed && life.breeding.pregnancyStatus !== 'unsuccessful') {
    return { stage: 'bred', breeding: life.breeding }
  }
  const latest = [...list].sort((a, b) => b.breedingDate.localeCompare(a.breedingDate))[0] ?? null
  return { stage: 'open', breeding: latest }
}

type StageTab = 'all' | 'gestation' | 'lactating' | 'other'
const tabOf = (stage: AssessmentStage): Exclude<StageTab, 'all'> =>
  stage === 'gestation' || stage === 'lactating' ? stage : 'other'

// Figma Make `SowCondition.tsx` — daily health-risk monitoring for every
// active sow, at every stage. Events come from the real
// `/api/health-assessments`, `/api/breedings` and `/api/sows` endpoints.
export function SowConditionPage() {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const navState = location.state as
    // tab/vaxSowId: an old link to the former Vaccination tab — it now has
    // its own page (/care), so those are sent there.
    | {
        sowId?: string
        assessmentId?: string | null
        tab?: 'assessment' | 'vaccination'
        vaxSowId?: string
        /** "Do health check" on a Health Assessment task: its sow's card
         *  only, with the green task banner; "Do health check" on her card
         *  opens the form, and saving it completes the task. */
        assessTaskId?: string
        /** Opened from Tasks: "← Back to Tasks" (that task outlined). */
        fromTasks?: boolean
        /** Opened from a caretaker's details: "← Back to {name}" (their
         *  details reopened on that task). */
        backToCaretaker?: BackToCaretaker
        /** Opened from a Calendar card: "← Back to Calendar" (that day). */
        backToCalendar?: BackToCalendar
        /** After "View all sows": this sow's card outlined. */
        highlightSowId?: string
      }
    | null
  const focusedSowId = navState?.sowId
  // Set by a health notification (Health Assessment Created/Updated, Sow
  // Attention): the assessment it's about opens once the data has loaded.
  const focusedAssessmentId = navState?.assessmentId ?? null
  const openedForKey = useRef<string | null>(null)

  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [filter, setFilter] = useState<RiskFilter>('all')
  // After a save: her card outlined (once her check's result is closed).
  const flash = useFlash()
  const justAssessed = useRef<string | null>(null)
  function showHerCard(sowId: string) {
    setFilter('all')
    flash(`[data-testid="health-card-${sowId}"]`, t('flashSaved'))
  }
  const [assessingSowId, setAssessingSowId] = useState<string | null>(null)
  const [historyFor, setHistoryFor] = useState<{
    breedingId: string | null
    sowId: string
    sowNumber: string
  } | null>(null)
  const [viewing, setViewing] = useState<HealthAssessment | null>(null)
  // "See all" on a card's signs: every sign in a small window.
  const [signsFor, setSignsFor] = useState<{ sow: Sow; assessment: HealthAssessment } | null>(null)
  // Caretakers' Health Assessment tasks — assessing a sow with one pending
  // completes it (same as on the caretaker's Health page). Extra: the page
  // loads without them.
  const [caretakerTasks, setCaretakerTasks] = useState<Task[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  // "Next check · Plan check / Change" on a sow's card: when, and who checks
  // her — her caretaker or Me (a Health Assessment task either way).
  const [planningFor, setPlanningFor] = useState<{ sow: Sow; riskLevel: RiskLevel | null } | null>(null)

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowList, breedingList, assessmentList, taskList, caretakerList] = await Promise.all([
        sowApi.list(),
        breedingApi.list(),
        healthAssessmentApi.list(),
        // Caretakers' tasks, plus the Owner's own Health Assessment tasks
        // (rechecks they took).
        Promise.all([
          taskApi.listCaretakerManagement().catch(() => [] as Task[]),
          taskApi
            .list()
            .then((own) => own.filter((tk) => isHealthAssessmentTask(tk) && !tk.assignedTo))
            .catch(() => [] as Task[]),
        ]).then(([theirs, own]) => [...theirs, ...own]),
        caretakerApi.list().catch(() => [] as Caretaker[]),
      ])
      setCaretakerTasks(taskList)
      setCaretakers(caretakerList)
      setSows(sowList)
      setBreedings(breedingList)
      setAssessments(assessmentList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(
        error instanceof Error
          ? error.message
          : t('couldNotLoadHealthAssessmentData'),
      )
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  // Once per navigation: open the notification's assessment in the existing
  // view dialog. Undone/deleted assessments aren't in the current list, so
  // those get a message instead while the page stays focused on the sow.
  useEffect(() => {
    if (!focusedAssessmentId || status !== 'ready') return
    if (openedForKey.current === location.key) return
    openedForKey.current = location.key
    const target = assessments.find((a) => a.id === focusedAssessmentId)
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewing(target)
    } else {
      toast.error(t('assessmentNoLongerAvailable'))
    }
  }, [focusedAssessmentId, status, assessments, location.key, t])

  // "Do health check" from a task: only that sow's card, with the green
  // task banner (same as the caretaker's and a heat check task). The form
  // opens from "Do health check" on her card. Her sow gone: say so, once.
  const [assessTaskId, setAssessTaskId] = useState<string | null>(null)
  const launchTaskId = navState?.assessTaskId ?? null
  const launchTask = launchTaskId ? (caretakerTasks.find((tk) => tk.id === launchTaskId) ?? null) : null
  const warnedTaskForKey = useRef<string | null>(null)
  useEffect(() => {
    if (!launchTaskId || !focusedSowId || status !== 'ready') return
    if (warnedTaskForKey.current === location.key) return
    warnedTaskForKey.current = location.key
    if (!sows.some((sw) => sw.id === focusedSowId && !sw.archived)) toast.error(t('assessTaskNoGestation'))
  }, [launchTaskId, focusedSowId, status, sows, location.key, t])

  // After "View all sows": the sow you were on, outlined.
  const highlightSowId = navState?.highlightSowId
  useEffect(() => {
    if (!highlightSowId || status !== 'ready') return
    return flashElement(`[data-testid="health-card-${highlightSowId}"]`)
  }, [highlightSowId, status, location.key])

  // Each sow's earliest pending Health Assessment task (a caretaker's, or the
  // Owner's own recheck).
  const pendingTaskBySow = useMemo(() => {
    const map = new Map<string, Task>()
    const pending = caretakerTasks
      .filter((tk) => isHealthAssessmentTask(tk) && !tk.completed && tk.sowId)
      .sort((a, b) => `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`))
    for (const tk of pending) if (!map.has(tk.sowId!)) map.set(tk.sowId!, tk)
    return map
  }, [caretakerTasks])
  // Assess / Reassess on a sow: carries its pending task, if any.
  function openAssess(sowId: string) {
    setAssessTaskId(pendingTaskBySow.get(sowId)?.id ?? null)
    setAssessingSowId(sowId)
  }

  // Every active sow, at every stage — In Gestation, After Farrowing, and
  // Open & waiting (weaned / not bred, or bred and waiting for her check).
  // "All" first: the counts cover the whole farm.
  const [stageTab, setStageTab] = useState<StageTab>('all')
  const stageRows = useMemo(() => {
    const today = getTodayString()
    return sows
      .filter((sow) => !sow.archived && (!focusedSowId || sow.id === focusedSowId))
      .map((sow) => ({ sow, ...assessmentStageOf(breedings.filter((b) => b.sowId === sow.id), today) }))
  }, [sows, breedings, focusedSowId])
  const stageCounts = {
    all: stageRows.length,
    gestation: stageRows.filter((r) => tabOf(r.stage) === 'gestation').length,
    lactating: stageRows.filter((r) => tabOf(r.stage) === 'lactating').length,
    other: stageRows.filter((r) => tabOf(r.stage) === 'other').length,
  }
  // Each stage's sows needing attention / monitoring — shown on its tab, so
  // you see where the problems are without opening it.
  const riskByTab = useMemo(() => {
    const latest = new Map<string, RiskLevel>()
    for (const a of [...assessments].sort((x, y) =>
      `${x.assessmentDate}${x.createdAt}`.localeCompare(`${y.assessmentDate}${y.createdAt}`),
    )) {
      latest.set(a.sowId, a.riskLevel)
    }
    const out: Record<StageTab, { high: number; medium: number }> = {
      all: { high: 0, medium: 0 },
      gestation: { high: 0, medium: 0 },
      lactating: { high: 0, medium: 0 },
      other: { high: 0, medium: 0 },
    }
    for (const r of stageRows) {
      const risk = latest.get(r.sow.id)
      if (risk === 'high' || risk === 'medium') {
        out[tabOf(r.stage)][risk]++
        out.all[risk]++
      }
    }
    return out
  }, [stageRows, assessments])

  const sowData = useMemo(() => {
    const rank: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 }
    // One stage at a time (a sow-focused link shows her whatever her stage).
    return stageRows
      .filter((r) => focusedSowId || stageTab === 'all' || tabOf(r.stage) === stageTab)
      .map(({ sow, stage, breeding }) => {
        // Her latest assessment, whatever the stage it was made in.
        const forSow = assessments
          .filter((a) => a.sowId === sow.id)
          .sort((a, b) => `${b.assessmentDate}${b.createdAt}`.localeCompare(`${a.assessmentDate}${a.createdAt}`))
        const latestAssessment = forSow[0] ?? null
        return {
          sow,
          stage,
          breeding,
          latestAssessment,
          hasAssessmentToday: forSow.some((a) => a.assessmentDate === getTodayString()),
          assessmentCount: forSow.length,
          // Every check this cycle, oldest first — the dots on her card.
          cycleChecks: forSow
            .filter((a) => (breeding ? a.breedingId === breeding.id : !a.breedingId))
            .reverse(),
        }
      })
      .sort((a, b) => {
        const ra = a.latestAssessment ? rank[a.latestAssessment.riskLevel] : 3
        const rb = b.latestAssessment ? rank[b.latestAssessment.riskLevel] : 3
        return ra - rb
      })
  }, [stageRows, stageTab, focusedSowId, assessments])

  const counts = useMemo(() => {
    const c = { low: 0, medium: 0, high: 0, none: 0 }
    for (const { latestAssessment } of sowData) {
      if (!latestAssessment) c.none++
      else c[latestAssessment.riskLevel]++
    }
    return c
  }, [sowData])

  const filteredData = useMemo(() => {
    if (filter === 'all') return sowData
    if (filter === 'none') return sowData.filter((d) => !d.latestAssessment)
    return sowData.filter((d) => d.latestAssessment?.riskLevel === filter)
  }, [sowData, filter])

  // Not in Gestation: two groups — waiting for her pregnancy check (she may
  // be pregnant) first, then Open (between litters).
  const showGroups = !focusedSowId && stageTab === 'other'
  const groupOf = (stage: AssessmentStage) => (stage === 'bred' ? 'waiting' : 'open')
  const displayData = useMemo(
    () =>
      showGroups
        ? [...filteredData.filter((d) => d.stage === 'bred'), ...filteredData.filter((d) => d.stage !== 'bred')]
        : filteredData,
    [filteredData, showGroups],
  )

  const assessing = assessingSowId ? (stageRows.find((r) => r.sow.id === assessingSowId) ?? null) : null

  function handleSaved(assessment: HealthAssessment) {
    setAssessments((prev) => [
      assessment,
      ...prev.filter((a) => a.id !== assessment.id),
    ])
  }

  function handleChanged(assessment: HealthAssessment) {
    setAssessments((prev) =>
      prev.map((a) => (a.id === assessment.id ? assessment : a)),
    )
  }

  function handleDeleted(id: string) {
    setAssessments((prev) => prev.filter((a) => a.id !== id))
  }

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // Scoped to the current gestation cycle only — a past/completed cycle's
  // assessments are its own history, reachable instead from Sow Details →
  // Reproductive History → "View Health Assessments" (GestationAssessmentsModal).
  const historyAssessments = historyFor
    ? assessments.filter((a) => a.breedingId === historyFor.breedingId && a.sowId === historyFor.sowId)
    : []

  // The former Vaccination tab is its own page now.
  if (navState?.tab === 'vaccination') {
    return <Navigate to="/care" replace state={{ vaxSowId: navState.vaxSowId }} />
  }

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Page header */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-5 pt-6">
        {focusedSowId && (
          <div className="mb-4 flex items-center justify-between gap-3">
            {navState?.backToCalendar ? (
              <button
                type="button"
                data-testid="health-back-to-calendar"
                onClick={() => navigate('/calendar', { state: calendarReturnState(navState.backToCalendar!) })}
                className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
              >
                <ArrowLeft className="size-4" />
                {t('backToCalendar')}
              </button>
            ) : navState?.backToCaretaker ? (
              <button
                type="button"
                data-testid="health-back-to-caretaker"
                onClick={() => navigate(caretakerReturnPath(navState.backToCaretaker!))}
                className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
              >
                <ArrowLeft className="size-4" />
                {t('ctBackToName', { name: navState.backToCaretaker.name })}
              </button>
            ) : navState?.fromTasks && launchTaskId ? (
              <button
                type="button"
                data-testid="health-task-back"
                onClick={() => navigate('/tasks', { state: { highlightId: launchTaskId } })}
                className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
              >
                <ArrowLeft className="size-4" />
                {t('backToTasks')}
              </button>
            ) : (
              <span />
            )}
            <ViewAllSowsButton
              testId="health-view-all"
              onClick={() =>
                navigate('/sow-condition', { replace: true, state: { highlightSowId: focusedSowId } })
              }
            />
          </div>
        )}

        <h1 className="mb-1 text-2xl font-bold text-neutral-900">
          {focusedSowId
            ? t('healthForSowTitle', { sow: sowData[0]?.sow.tagId ?? t('sow') })
            : t('healthPageTitle')}
        </h1>
        <p className="text-sm text-neutral-500">{t('dailyConditionMonitoring')}</p>

        {focusedSowId && launchTask && launchTask.sowId === focusedSowId && (
          <div className="mt-4">
            <TaskBanner
              title={launchTask.title}
              when={[
                formatDisplayDate(launchTask.dueDate, language),
                ...(launchTask.dueTime ? [formatTimeString12h(launchTask.dueTime)] : []),
              ].join(' · ')}
              hint={t('healthTaskBannerHint')}
              done={launchTask.completed}
            />
          </div>
        )}

        {/* In Gestation · After Farrowing · Open & waiting */}
        {!focusedSowId && (
          <div
            role="group"
            data-testid="health-stage-filter"
            className="mt-4 flex max-w-full gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1 sm:w-fit [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none' }}
          >
            {(['all', 'gestation', 'lactating', 'other'] as const).map((stage) => (
              <button
                key={stage}
                type="button"
                data-testid={`health-stage-${stage}`}
                aria-pressed={stageTab === stage}
                onClick={() => setStageTab(stage)}
                className={`flex flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  stageTab === stage ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {stage !== 'all' && (
                  <span
                    className={`size-2 rounded-full ${
                      stage === 'gestation' ? 'bg-emerald-500' : stage === 'lactating' ? 'bg-pink-500' : 'bg-neutral-400'
                    }`}
                  />
                )}
                {t(
                  stage === 'all'
                    ? 'allStagesTab'
                    : stage === 'gestation'
                      ? 'inGestation'
                      : stage === 'lactating'
                        ? 'lactatingSectionTitle'
                        : 'otherStagesTab',
                )}{' '}
                ({stageCounts[stage]})
                {/* Where the problems are, without opening the tab. */}
                {stage !== 'all' && riskByTab[stage].high > 0 && (
                  <span
                    data-testid={`health-stage-${stage}-attention`}
                    className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-100 px-1 text-[10px] font-bold text-red-700"
                  >
                    {riskByTab[stage].high}
                  </span>
                )}
                {stage !== 'all' && riskByTab[stage].medium > 0 && (
                  <span
                    data-testid={`health-stage-${stage}-monitoring`}
                    className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-amber-100 px-1 text-[10px] font-bold text-amber-800"
                  >
                    {riskByTab[stage].medium}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {!focusedSowId && (
          <>
            {/* Normal · Monitoring · Attention · Not assessed — tap one to
                show only those (tap again for everyone). */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(['low', 'medium', 'high'] as const).map((level) => {
                const cfg = RISK_STYLES[level]
                const isActive = filter === level
                return (
                  <button
                    key={level}
                    type="button"
                    data-testid={`health-count-${level}`}
                    aria-pressed={isActive}
                    onClick={() => setFilter(isActive ? 'all' : level)}
                    className={`rounded-xl border-2 p-3 text-left transition-all ${cfg.bg} ${
                      isActive
                        ? `${cfg.activeBorder} ring-2 ${cfg.ring}`
                        : cfg.border
                    }`}
                  >
                    <div className={`text-2xl font-bold ${cfg.text}`}>
                      {counts[level]}
                    </div>
                    <div
                      className={`mt-1 text-xs font-medium ${cfg.text} opacity-80`}
                    >
                      {t(cfg.shortLabelKey)}
                    </div>
                  </button>
                )
              })}
              <button
                type="button"
                data-testid="health-count-none"
                aria-pressed={filter === 'none'}
                onClick={() => setFilter(filter === 'none' ? 'all' : 'none')}
                className={`rounded-xl border-2 bg-neutral-50 p-3 text-left transition-all ${
                  filter === 'none' ? 'border-neutral-500 ring-2 ring-neutral-200' : 'border-neutral-200'
                }`}
              >
                <div className="text-2xl font-bold text-neutral-700">{counts.none}</div>
                <div className="mt-1 text-xs font-medium text-neutral-500">{t('notAssessed')}</div>
              </button>
            </div>
          </>
        )}
      </div>

      {/* sows/breedings loading/error — shared by both tabs (same fetch);
          shown regardless of activeTab so switching to Vaccination while
          this is still in flight never flashes an empty "no sows" state. */}
      {status === 'loading' && (
        <div className="flex items-center justify-center gap-3 px-8 py-12 text-sm text-neutral-500">
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
          />
          {t('loadingHealthAssessments')}
        </div>
      )}

      {status === 'error' && (
        <div className="px-8 py-12 text-center">
          <p className="text-sm text-neutral-600">{errorMessage}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
            {t('tryAgain')}
          </Button>
        </div>
      )}

      <div className="px-8 py-6">
        {status === 'ready' && (
          <div key={`${stageTab}-${filter}`} className="anim-page anim-list grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {filteredData.length === 0 ? (
              <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
                <HealthIcon className="mx-auto mb-4 size-16 text-neutral-300" />
                <p className="mb-2 font-semibold text-neutral-900">
                  {t('noSowsFoundTitle')}
                </p>
                <p className="text-sm text-neutral-500">
                  {t('noSowsMatchFilter')}
                </p>
              </div>
            ) : (
              displayData.map(
                ({ sow, stage, breeding, latestAssessment, hasAssessmentToday, cycleChecks }, index) => {
                  const group = groupOf(stage)
                  const groupStarts =
                    showGroups && (index === 0 || groupOf(displayData[index - 1].stage) !== group)
                  const cfg = latestAssessment
                    ? RISK_STYLES[latestAssessment.riskLevel]
                    : null
                  const day = breeding ? gestationDayOf(breeding.breedingDate) : 0
                  const progress = breeding ? gestationProgress(day, breeding.gestationDays) : 0
                  // After Farrowing: day of lactation and weaning date instead.
                  const lactation =
                    stage === 'lactating' && breeding ? lactationOf([breeding], getTodayString()) : null

                  return (
                    <Fragment key={sow.id}>
                    {groupStarts && (
                      <div
                        data-testid={`health-group-${group}`}
                        className="col-span-full pt-1 text-xs font-semibold uppercase tracking-wide text-neutral-500"
                      >
                        {t(group === 'waiting' ? 'groupWaitingCheck' : 'groupOpenSows')} (
                        {displayData.filter((d) => groupOf(d.stage) === group).length})
                      </div>
                    )}
                    <div
                      data-testid={`health-card-${sow.id}`}
                      className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm ${
                        cfg ? cfg.border : 'border-neutral-100'
                      }`}
                    >
                      {/* Sow info */}
                      <div className="px-4 py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-base font-semibold text-neutral-900">
                              {sow.tagId}
                            </div>
                            <div className="text-sm text-neutral-500" data-testid={`health-stage-line-${sow.id}`}>
                              {sow.breed || '—'} ·{' '}
                              {stage === 'lactating'
                                ? t('lactatingSectionTitle')
                                : stage === 'gestation'
                                  ? t('gestationDayInline', { day })
                                  : stage === 'bred'
                                    ? t('stageBredDay', { day })
                                    : breeding && !breeding.completed && breeding.pregnancyStatus === 'unsuccessful'
                                      ? t('stageNeedsRebreeding')
                                      : t('stageOpen')}
                            </div>
                            {/* Always this row (kept empty when nothing applies). */}
                            <div className="mt-0.5 min-h-4 text-xs text-neutral-400">
                              {lactation
                                ? t('weaningOnLabel', { date: formatDate(lactation.weaningDate) })
                                : stage === 'gestation' && breeding
                                  ? t('dueOnShort', { date: formatDate(breeding.expectedFarrowingDate) })
                                  : stage === 'bred'
                                    ? t('groupWaitingCheck')
                                    : ' '}
                            </div>
                          </div>

                          {cfg && latestAssessment ? (
                            <div
                              className={`flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 ${cfg.bg} ${cfg.border}`}
                            >
                              <span
                                className={`size-2 rounded-full ${cfg.dot}`}
                              />
                              <span
                                className={`text-xs font-semibold ${cfg.text}`}
                              >
                                {t(cfg.shortLabelKey)}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-100 px-3 py-1.5">
                              <span className="size-2 rounded-full bg-neutral-400" />
                              <span className="text-xs font-semibold text-neutral-500">
                                {t('notAssessed')}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* After Farrowing: lactation progress (until weaning) */}
                        <div className="mt-3 h-4">
                        {lactation && breeding ? (
                          <div className="flex h-4 items-center gap-3" data-testid={`health-lactation-${breeding.id}`}>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                              <div
                                className="h-full rounded-full bg-pink-500"
                                style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }}
                              />
                            </div>
                            <span className="flex-shrink-0 text-xs font-medium text-pink-700">
                              {t('dayXofY', { day: lactation.day, total: lactation.total })}
                            </span>
                          </div>
                        ) : stage === 'gestation' && breeding ? (
                        /* Gestation progress */
                        <div className="flex h-4 items-center gap-3" title={t('dayOfTotalDays', { day: cappedGestationDay(day, breeding.gestationDays), total: breeding.gestationDays })}>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="flex-shrink-0 text-xs font-medium text-emerald-700">
                            {progress}% ·{' '}
                            {t('weekOfTotalWeeks', {
                              week: gestationWeek(cappedGestationDay(day, breeding.gestationDays)),
                              total: totalGestationWeeks(breeding.gestationDays),
                            })}
                          </span>
                        </div>
                        ) : null}
                        </div>

                        {(
                          <div className="mt-3 flex min-h-[2.25rem] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-neutral-100 pt-3 text-xs text-neutral-500">
                            <span>
                              {t('lastAssessed', {
                                date: latestAssessment ? formatDate(latestAssessment.assessmentDate) : '—',
                              })}
                              {hasAssessmentToday && (
                                <span className="ml-2 font-medium text-emerald-600">
                                  ✓ {t('doneToday')}
                                </span>
                              )}
                            </span>
                        {/* Her checks this cycle as dots, oldest → newest. */}
                        {cycleChecks.length > 1 && (
                          <div data-testid={`health-timeline-${sow.id}`} className="flex items-center gap-2">
                            <span>{t('healthTimelineLabel')}</span>
                            <span className="flex flex-wrap items-center gap-1">
                              {cycleChecks.length > 12 && <span className="mr-0.5">+{cycleChecks.length - 12}</span>}
                              {cycleChecks.slice(-12).map((a) => (
                                <span
                                  key={a.id}
                                  data-testid="health-timeline-dot"
                                  data-risk={a.riskLevel}
                                  title={`${formatDate(a.assessmentDate)} · ${t(RISK_STYLES[a.riskLevel].labelKey)}`}
                                  className={`size-2.5 rounded-full ${RISK_STYLES[a.riskLevel].dot}`}
                                />
                              ))}
                            </span>
                          </div>
                        )}
                          </div>
                        )}
                        {/* Monitor / Needs Attention with no follow-up yet */}
                        {/* Where the follow-up stands — every card has this line. */}
                        <div className="mt-2 h-7">
                          {!latestAssessment ? (
                            <div
                              data-testid={`sow-follow-up-${sow.id}`}
                              className="flex h-7 items-center gap-1.5 rounded-lg bg-neutral-50 px-2.5 text-xs font-medium text-neutral-500"
                            >
                              <span className="size-1.5 rounded-full bg-neutral-300" />
                              {t('noChecksThisCycle')}
                            </div>
                          ) : latestAssessment.riskLevel === 'low' ? (
                            <div
                              data-testid={`sow-follow-up-${sow.id}`}
                              className="flex h-7 items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700"
                            >
                              <span aria-hidden="true">✓</span>
                              {t('noFollowUpNeeded')}
                            </div>
                          ) : latestAssessment.actionTaken && isNothingYetAction(latestAssessment.actionTaken, t) ? (
                            // "Nothing yet" isn't done — amber with an hourglass, no ✓.
                            <div
                              data-testid={`sow-follow-up-${sow.id}`}
                              className="flex h-7 min-w-0 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-xs text-amber-800"
                            >
                              <Hourglass className="size-3 flex-shrink-0" aria-hidden="true" />
                              <span className="flex-shrink-0 font-semibold">{t('actionRecordedShort')}</span>
                              <span className="truncate">{latestAssessment.actionTaken}</span>
                            </div>
                          ) : latestAssessment.actionTaken ? (
                            <div
                              data-testid={`sow-follow-up-${sow.id}`}
                              className="flex h-7 min-w-0 items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 text-xs text-emerald-800"
                              title={latestAssessment.actionTaken}
                            >
                              <span aria-hidden="true">✓</span>
                              <span className="flex-shrink-0 font-semibold">{t('actionRecordedShort')}</span>
                              <span className="truncate">{latestAssessment.actionTaken.replace(/; /g, ' · ')}</span>
                            </div>
                          ) : (
                            <div
                              data-testid={`sow-no-action-${sow.id}`}
                              className="flex h-7 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-xs font-medium text-amber-800"
                            >
                              <span className="size-1.5 rounded-full bg-amber-500" />
                              {t('noActionRecordedYet')}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Signs — always right above the buttons. */}
                      <div className="mt-auto">
                      {latestAssessment &&
                        latestAssessment.riskIndicators.length > 0 &&
                        cfg ? (
                          <div
                            data-testid={`health-signs-${sow.id}`}
                            className={`flex items-center gap-2 border-t px-4 py-2.5 ${cfg.bg} ${cfg.border}`}
                          >
                            <cfg.Icon className={`size-4 flex-shrink-0 ${cfg.text}`} />
                            {(() => {
                              const labels = signsOf(latestAssessment, t).map((sign) => sign.label)
                              const more = labels.length - 2
                              return (
                                <p className={`min-w-0 flex-1 truncate text-xs ${cfg.text}`}>
                                  <span className="font-semibold">
                                    {t(labels.length === 1 ? 'signsCountOne' : 'signsCount', { n: labels.length })}
                                  </span>{' '}
                                  {labels.slice(0, 2).join(' · ')}
                                  {more > 0 && ` · ${t('signsMore', { n: more })}`}
                                </p>
                              )
                            })()}
                            <button
                              type="button"
                              data-testid={`health-signs-all-${sow.id}`}
                              onClick={() => setSignsFor({ sow, assessment: latestAssessment })}
                              className={`flex flex-shrink-0 items-center gap-0.5 text-xs font-semibold underline-offset-2 hover:underline ${cfg.text}`}
                            >
                              {t('seeAllSigns')}
                              <ChevronRight className="size-3.5" />
                            </button>
                          </div>
                        ) : (
                          // Normal: no warning signs. Never checked: not assessed yet.
                          <div
                            data-testid={`health-signs-${sow.id}`}
                            className={`flex items-center gap-2 border-t px-4 py-2.5 text-xs ${
                              latestAssessment
                                ? 'border-emerald-100 bg-emerald-50/60 text-emerald-700'
                                : 'border-neutral-100 bg-neutral-50 text-neutral-500'
                            }`}
                          >
                            <span
                              className={`size-2 flex-shrink-0 rounded-full ${latestAssessment ? 'bg-emerald-500' : 'bg-neutral-300'}`}
                            />
                            {latestAssessment ? t('noWarningSigns') : t('notAssessedYet')}
                          </div>
                        )}
                      </div>

                      {/* Actions — mt-auto pins this to the bottom of the
                          card regardless of how much content sits above it
                          (e.g. a missing risk strip or "Last assessed" line
                          on a Not Assessed card), so every card in a row
                          lines its buttons up at the same height. */}
                      <div className="space-y-2 border-t border-neutral-100 px-4 py-3">
                        {/* Next check: her open Health Assessment task (mine
                            or her caretaker's) — assessing her completes it.
                            Planned / changed right here. */}
                        {(() => {
                          const pending = pendingTaskBySow.get(sow.id)
                          const who = pending
                            ? !pending.assignedTo
                              ? t('youLabel')
                              : (caretakers.find((c) => c.id === pending.assignedTo)?.name ?? t('caretakerRoleWord'))
                            : null
                          const today = getTodayString()
                          // Red once its day — or its time today — has passed.
                          const late = Boolean(pending && isPastDue(pending.dueDate, pending.dueTime))
                          const lateDays = pending && pending.dueDate < today ? daysBetweenDates(pending.dueDate, today) : 0
                          const given = Boolean(pending?.assignedTo)
                          const time = pending?.dueTime ? `, ${formatTimeString12h(pending.dueTime)}` : ''
                          const date = pending
                            ? `${pending.dueDate === today ? t('planCheckToday') : formatDate(pending.dueDate)}${time}`
                            : ''
                          // The shared "who" box: white = yours, green = given
                          // to a caretaker; green "Plan check" when nothing is
                          // planned, calm grey "Change" once it is.
                          return (
                            <WhoBox
                              testId={`sow-next-check-${sow.id}`}
                              title={
                                <span className="flex items-center gap-1.5">
                                  <CalendarClock aria-hidden="true" className="size-3.5" />
                                  {t('nextCheckLabel')}
                                </span>
                              }
                              given={given}
                              late={late}
                              muted={!pending}
                              valueTestId={`sow-next-check-value-${sow.id}`}
                              value={
                                !pending
                                  ? t('nextCheckNotPlanned')
                                  : lateDays > 0
                                    ? t(lateDays === 1 ? 'heatWhoLateOne' : 'heatWhoLate', {
                                        name: who ?? '',
                                        n: lateDays,
                                        date: `${formatDate(pending.dueDate)}${time}`,
                                      })
                                    : late
                                      ? `${date} · ${who} · ${t('lateTag')}`
                                      : `${date} · ${who}`
                              }
                              note={
                                pending
                                  ? given
                                    ? t('heatGivenNote', { name: who ?? '' })
                                    : t('heatMineNote')
                                  : // Same height as a planned one (cards stay even).
                                    t('nextCheckPlanNote')
                              }
                              button={{
                                kind: pending ? 'change' : 'give',
                                label: pending ? t('changeLink') : t('planCheckButton'),
                                testId: `plan-check-${sow.id}`,
                                onClick: () => setPlanningFor({ sow, riskLevel: latestAssessment?.riskLevel ?? null }),
                              }}
                            />
                          )
                        })()}
                        {/* View Assessment / History always render (so every
                            card has the same layout/height) — both are
                            disabled until there's something to view, since a
                            Not Assessed sow has no history for this cycle. */}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              latestAssessment && setViewing(latestAssessment)
                            }
                            disabled={!latestAssessment}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                              latestAssessment
                                ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                                : 'cursor-not-allowed bg-neutral-50 text-neutral-300'
                            }`}
                          >
                            <Eye className="size-3.5" />
                            {t('viewAssessment')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              latestAssessment &&
                              setHistoryFor({
                                breedingId: breeding?.id ?? null,
                                sowId: sow.id,
                                sowNumber: sow.tagId,
                              })
                            }
                            disabled={!latestAssessment}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                              latestAssessment
                                ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                                : 'cursor-not-allowed bg-neutral-50 text-neutral-300'
                            }`}
                          >
                            <History className="size-3.5" />
                            {t('history')}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => openAssess(sow.id)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          {launchTask && !launchTask.completed && launchTask.sowId === sow.id ? (
                            // A task brought you here: say what to do.
                            <>
                              <ClipboardCheck className="size-4" />
                              {t('doAssessmentButton')}
                            </>
                          ) : latestAssessment ? (
                            <>
                              <RefreshCw className="size-4" />
                              {t('reassess')}
                            </>
                          ) : (
                            <>
                              <ClipboardCheck className="size-4" />
                              {t('startAssessment')}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    </Fragment>
                  )
                },
              )
            )}
          </div>
        )}
      </div>

      {assessing && (
        <HealthAssessmentModal
          sow={assessing.sow}
          stage={assessing.stage}
          breeding={assessing.breeding}
          previousAssessment={
            assessments
              .filter((a) => a.sowId === assessing.sow.id)
              .sort((a, b) => `${b.assessmentDate}${b.createdAt}`.localeCompare(`${a.assessmentDate}${a.createdAt}`))[0]
          }
          taskId={assessTaskId ?? undefined}
          onPreviousUpdated={handleChanged}
          onClose={() => {
            setAssessingSowId(null)
            setAssessTaskId(null)
            if (justAssessed.current) showHerCard(justAssessed.current)
            justAssessed.current = null
          }}
          onSaved={(assessment) => {
            handleSaved(assessment)
            justAssessed.current = assessment.sowId
            if (assessTaskId) {
              toast.success(t('assessTaskCompleted'))
              // Its task is done: drop it from the sow's card.
              const doneId = assessTaskId
              setCaretakerTasks((prev) => prev.map((tk) => (tk.id === doneId ? { ...tk, completed: true } : tk)))
            }
            setAssessTaskId(null)
          }}
          onViewHistory={() => {
            setHistoryFor({
              breedingId: assessing.breeding?.id ?? null,
              sowId: assessing.sow.id,
              sowNumber: assessing.sow.tagId,
            })
            setAssessingSowId(null)
          }}
        />
      )}

      {historyFor && (
        <AssessmentHistoryModal
          breedingId={historyFor.breedingId}
          sowId={historyFor.sowId}
          sowNumber={historyFor.sowNumber}
          cycleNumber={
            historyFor.breedingId
              ? cycleNumbersOf(breedings.filter((b) => b.sowId === historyFor.sowId))[historyFor.breedingId]
              : null
          }
          assessments={historyAssessments}
          onClose={() => setHistoryFor(null)}
          onChanged={handleChanged}
          onDeleted={handleDeleted}
        />
      )}

      {/* Every sign of a card's latest check. */}
      {signsFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade"
          onClick={() => setSignsFor(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="health-signs-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl anim-pop"
          >
            <div className="flex items-start justify-between gap-3 border-b border-neutral-100 px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-neutral-900">{signsFor.sow.tagId}</h2>
                <p className="text-xs text-neutral-500">
                  {t('lastAssessed', { date: formatDate(signsFor.assessment.assessmentDate) })} ·{' '}
                  {t(RISK_STYLES[signsFor.assessment.riskLevel].labelKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSignsFor(null)}
                aria-label={t('close')}
                className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-5 py-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t('signsNoticedLabel')} ({signsOf(signsFor.assessment, t).length})
              </div>
              <ul className="space-y-1.5">
                {signsOf(signsFor.assessment, t).map((sign) => (
                  <li key={sign.code} className="flex items-start gap-2 text-sm text-neutral-800">
                    <span className={`mt-1.5 size-2 flex-shrink-0 rounded-full ${RISK_STYLES[signsFor.assessment.riskLevel].dot}`} />
                    {sign.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {viewing && (
        <AssessmentViewModal
          assessment={viewing}
          onClose={() => setViewing(null)}
          onChanged={(assessment) => {
            handleChanged(assessment)
            setViewing(assessment)
          }}
        />
      )}
      {planningFor && (
        <PlanHealthCheckModal
          sow={planningFor.sow}
          caretakers={caretakers}
          task={pendingTaskBySow.get(planningFor.sow.id) ?? null}
          riskLevel={planningFor.riskLevel}
          onClose={() => setPlanningFor(null)}
          onSaved={() => {
            const sowId = planningFor.sow.id
            setPlanningFor(null)
            void loadData()
            showHerCard(sowId)
          }}
        />
      )}
    </div>
  )
}
