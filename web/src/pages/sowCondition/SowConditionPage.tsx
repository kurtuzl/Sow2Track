import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  CircleAlert,
  ClipboardCheck,
  Eye,
  History,
  Hourglass,
  RefreshCw,
  X,
  ChevronRight,
  Search } from 'lucide-react'
import { PlanHealthCheckModal } from '../../components/sowCondition/PlanHealthCheckModal'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { useAuth } from '../../hooks/useAuth'
import { HealthAssessmentModal } from '../../components/sowCondition/HealthAssessmentModal'
import { AssessmentHistoryModal } from '../../components/sowCondition/AssessmentHistoryModal'
import { AssessmentViewModal } from '../../components/sowCondition/AssessmentViewModal'
import type { NextCheckInfo } from '../../components/sowCondition/AssessmentDetails'
import { RISK_STYLES } from '../../components/sowCondition/riskStyles'
import { HealthIssuesChip, HealthSearchLine, Highlight } from '../../components/sowCondition/HealthSearch'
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
import { signsOf, signsWithWords, signWordsOf } from '../../lib/assessmentRules'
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
import { GroupByPenSwitch, PenFilter, PenGroupHeading, PenTag } from '../../components/pens/PenControls'
import { compareSowTags } from '../../lib/sowOrder'
import { OpenCard, ShortListCount, ShortListSwitch, ShortListTip } from '../../components/shortList/ShortList'
import { HealthShortRow } from '../../components/sowCondition/HealthShortRow'
import { useShortList } from '../../hooks/useShortList'
import { farmPens, groupByPen, groupByPenOn, inPen, penKey, savePenFilter, savedPenFilter, setGroupByPenOn } from '../../lib/pens'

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

// Awaiting Check (bred, waiting for her pregnancy check) and Open (between
// litters / needs rebreeding) are separate tabs, so they're never mixed up.
type StageTab = 'all' | 'gestation' | 'lactating' | 'bred' | 'open'
const tabOf = (stage: AssessmentStage): Exclude<StageTab, 'all'> =>
  stage === 'gestation' || stage === 'lactating' || stage === 'bred' ? stage : 'open'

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
  // Search (her tag, name, pen — or a sign from her last check) and
  // "Health issues" (only Attention + Monitoring).
  const [query, setQuery] = useState('')
  const [issuesOnly, setIssuesOnly] = useState(false)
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
  // Opened from 👁 on her card: "Last check" in the window's header.
  const [viewingLast, setViewingLast] = useState(false)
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
      setViewingLast(false)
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
  // Assess / Reassess on a sow: carries its pending task once it's due —
  // checked before its day, the planned check stays (asked first).
  function openAssess(sowId: string, again = false) {
    const pending = pendingTaskBySow.get(sowId)
    const early = Boolean(pending && pending.dueDate > getTodayString())
    const taskId = early ? null : (pending?.id ?? null)
    // Someone already checked her today: ask before a second one (not when
    // a task asks for this check — then a new one is wanted).
    const latest = assessments
      .filter((a) => a.sowId === sowId)
      .sort((a, b) => `${b.assessmentDate}${b.createdAt}`.localeCompare(`${a.assessmentDate}${a.createdAt}`))[0]
    if (!again && pending && early) {
      setPlannedAsk(pending)
      return
    }
    if (!again && !taskId && latest?.assessmentDate === getTodayString()) {
      setCheckedToday(latest)
      return
    }
    setAssessTaskId(taskId)
    setAssessingSowId(sowId)
  }
  const { user } = useAuth()
  const [checkedToday, setCheckedToday] = useState<HealthAssessment | null>(null)
  const [plannedAsk, setPlannedAsk] = useState<Task | null>(null)

  // Every active sow, at every stage — In Gestation, After Farrowing, and
  // Open & waiting (weaned / not bred, or bred and waiting for her check).
  // "All" first: the counts cover the whole farm.
  const [stageTab, setStageTab] = useState<StageTab>('all')
  // Pens: the farm's pens and the Pen filter (a sow-focused link shows her
  // whatever her pen) — the order stays: who needs a check first.
  const pens = useMemo(() => farmPens(sows.filter((s) => !s.archived).map((s) => s.pen)), [sows])
  const [penFilter, setPenFilter] = useState(() => savedPenFilter('health'))
  const shortList = useShortList('health')
  // Group by pen — the same switch (and setting) as Sow & Boar.
  const [grouped, setGrouped] = useState(groupByPenOn)
  // One sow shown (from a task): always her full card.
  const shortOn = shortList.on && !focusedSowId
  const stageRows = useMemo(() => {
    const today = getTodayString()
    return sows
      .filter((sow) => !sow.archived && (!focusedSowId || sow.id === focusedSowId))
      .filter((sow) => Boolean(focusedSowId) || pens.length === 0 || inPen(sow.pen, penFilter))
      .map((sow) => ({ sow, ...assessmentStageOf(breedings.filter((b) => b.sowId === sow.id), today) }))
  }, [sows, breedings, focusedSowId, pens, penFilter])
  const stageCounts = {
    all: stageRows.length,
    gestation: stageRows.filter((r) => tabOf(r.stage) === 'gestation').length,
    lactating: stageRows.filter((r) => tabOf(r.stage) === 'lactating').length,
    bred: stageRows.filter((r) => tabOf(r.stage) === 'bred').length,
    open: stageRows.filter((r) => tabOf(r.stage) === 'open').length,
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
      bred: { high: 0, medium: 0 },
      open: { high: 0, medium: 0 },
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
        // Attention → Monitoring → Normal → Not assessed; then by tag.
        return ra - rb || compareSowTags(a.sow, b.sow)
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

  const q = focusedSowId ? '' : query.trim().toLowerCase()
  const issuesOn = issuesOnly && !focusedSowId
  // Does the search find her by a sign of her last check?
  const bySign = useCallback(
    (a: HealthAssessment | null) => Boolean(q && a && signWordsOf(a, t).includes(q)),
    [q, t],
  )
  const filteredData = useMemo(() => {
    const byRisk =
      filter === 'all'
        ? sowData
        : filter === 'none'
          ? sowData.filter((d) => !d.latestAssessment)
          : sowData.filter((d) => d.latestAssessment?.riskLevel === filter)
    return byRisk
      .filter((d) => !issuesOn || d.latestAssessment?.riskLevel === 'high' || d.latestAssessment?.riskLevel === 'medium')
      .filter(
        (d) =>
          !q ||
          [d.sow.tagId, d.sow.looks ?? '', d.sow.pen ?? ''].some((v) => v.toLowerCase().includes(q)) ||
          bySign(d.latestAssessment),
      )
  }, [sowData, filter, issuesOn, q, bySign])
  const foundBySign = filteredData.filter((d) => bySign(d.latestAssessment)).length

  // Awaiting Check and Open have their own tabs now: no groups inside a tab.
  const showGroups = false
  const groupOf = (stage: AssessmentStage) => (stage === 'bred' ? 'waiting' : 'open')
  const penGrouped = grouped && pens.length > 0 && !focusedSowId
  const displayData = useMemo(
    () =>
      penGrouped
        ? groupByPen(filteredData, (d) => d.sow.pen).flatMap((g) => g.items)
        : showGroups
          ? [...filteredData.filter((d) => d.stage === 'bred'), ...filteredData.filter((d) => d.stage !== 'bred')]
          : filteredData,
    [filteredData, showGroups, penGrouped],
  )
  const penCount = (pen: string | null | undefined) => displayData.filter((d) => penKey(d.sow.pen ?? '') === penKey(pen ?? '')).length

  const assessing = assessingSowId ? (stageRows.find((r) => r.sow.id === assessingSowId) ?? null) : null

  // The check window's "Next check": her planned Health Assessment task (the
  // same one her card shows), with the same planner.
  function nextCheckForSow(sowId: string): NextCheckInfo | null {
    const sow = sows.find((s) => s.id === sowId)
    if (!sow) return null
    const latest = assessments
      .filter((a) => a.sowId === sowId)
      .sort((a, b) => `${b.assessmentDate}${b.createdAt}`.localeCompare(`${a.assessmentDate}${a.createdAt}`))[0]
    const task = pendingTaskBySow.get(sowId) ?? null
    const caretaker = task?.assignedTo ? (caretakers.find((c) => c.id === task.assignedTo) ?? null) : null
    return {
      when: task ? `${formatDate(task.dueDate)}${task.dueTime ? ` · ${formatTimeString12h(task.dueTime)}` : ''}` : null,
      who: task?.assignedTo ? (caretaker?.name ?? t('caretakerRoleWord')) : t('youLabel'),
      caretaker: Boolean(task?.assignedTo),
      onPlan: () => setPlanningFor({ sow, riskLevel: latest?.riskLevel ?? null }),
    }
  }
  // …only on her latest check (an older one has no "next").
  function nextCheckFor(assessment: HealthAssessment): NextCheckInfo | null {
    const latest = assessments
      .filter((a) => a.sowId === assessment.sowId)
      .sort((a, b) => `${b.assessmentDate}${b.createdAt}`.localeCompare(`${a.assessmentDate}${a.createdAt}`))[0]
    return latest?.id === assessment.id ? nextCheckForSow(assessment.sowId) : null
  }
  // "Also add to her care records": her cycle, while she's In Gestation or
  // After Farrowing (care records exist only then).
  function careBreedingFor(sowId: string): string | null {
    const row = stageRows.find((r) => r.sow.id === sowId)
    return row && (row.stage === 'gestation' || row.stage === 'lactating') && row.breeding ? row.breeding.id : null
  }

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
            {/* Her cycle order — the same on every page. */}
            {(['all', 'gestation', 'bred', 'lactating', 'open'] as const).map((stage) => (
              <button
                key={stage}
                type="button"
                data-testid={`health-stage-${stage}`}
                aria-pressed={stageTab === stage}
                onClick={() => setStageTab(stage)}
                className={`flex flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  stageTab === stage ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {stage !== 'all' && (
                  <span
                    className={`size-2 rounded-full ${
                      stage === 'gestation'
                        ? 'bg-emerald-500'
                        : stage === 'lactating'
                          ? 'bg-pink-500'
                          : stage === 'bred'
                            ? 'bg-amber-500'
                            : 'bg-blue-500'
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
                        : stage === 'bred'
                          ? 'awaitingCheckGroup'
                          : 'notInGestationSectionTitle',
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
            <div className="mt-3 flex items-center gap-3">
              <div className="relative min-w-0 max-w-xl flex-1">
                <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  data-testid="health-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('searchSowPlaceholder')}
                  className="w-full rounded-xl border border-neutral-300 py-3 pl-12 pr-4 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <HealthIssuesChip on={issuesOnly} count={counts.high + counts.medium} onChange={setIssuesOnly} />
            </div>
            <HealthSearchLine found={foundBySign} shown={filteredData.length} q={q} />
          </>
        )}
        {!focusedSowId && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <PenFilter
              pens={sows.filter((s) => !s.archived).map((s) => s.pen)}
              value={penFilter}
              onChange={(v) => {
                setPenFilter(v)
                savePenFilter('health', v)
              }}
            />
            {pens.length > 0 && (
              <GroupByPenSwitch
                on={grouped}
                onChange={(on) => {
                  setGrouped(on)
                  setGroupByPenOn(on)
                }}
              />
            )}
            {/* Short list: one row per sow, tap one for her card. */}
            <ShortListSwitch on={shortList.on} onChange={shortList.setOn} />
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
          <>
          {shortOn && filteredData.length > 0 && (
            <>
              {shortList.showTip && <ShortListTip onOk={shortList.dismissTip} />}
              <ShortListCount n={filteredData.length} />
            </>
          )}
          <div key={`${stageTab}-${filter}`} className={`anim-page anim-list grid grid-cols-1 ${shortOn ? 'gap-2' : 'gap-4 lg:grid-cols-2 xl:grid-cols-3'}`}>
            {filteredData.length === 0 ? (
              <div data-testid="health-empty" className="col-span-full rounded-2xl border border-neutral-100 bg-white py-12 text-center">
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

                  // Her card exactly as before.
                  const card = (
                    <div
                      data-testid={`health-card-${sow.id}`}
                      className={`flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm ${
                        latestAssessment?.riskLevel === 'high'
                          ? 'shadow-[inset_3px_0_0_#ef4444]'
                          : latestAssessment?.riskLevel === 'medium'
                            ? 'shadow-[inset_3px_0_0_#f59e0b]'
                            : ''
                      }`}
                    >
                      <div className="flex flex-1 flex-col gap-3.5 p-4">
                        {/* Name; breed · stage (a small coloured dot); one status badge. */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="truncate text-base font-semibold tracking-tight text-neutral-900">{sow.tagId}</div>
                            <div
                              data-testid={`health-stage-line-${sow.id}`}
                              className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-neutral-500"
                            >
                              <span>{sow.breed || '—'}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1.5 font-medium ${
                                  stage === 'gestation'
                                    ? 'text-emerald-700'
                                    : stage === 'lactating'
                                      ? 'text-pink-700'
                                      : stage === 'bred'
                                        ? 'text-amber-800'
                                        : 'text-blue-700'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`size-1.5 rounded-full ${
                                    stage === 'gestation'
                                      ? 'bg-emerald-500'
                                      : stage === 'lactating'
                                        ? 'bg-pink-500'
                                        : stage === 'bred'
                                          ? 'bg-amber-400'
                                          : 'bg-blue-500'
                                  }`}
                                />
                                {stage === 'lactating'
                                  ? t('lactatingSectionTitle')
                                  : stage === 'gestation'
                                    ? `${t('inGestation')} · ${t('heatCheckDayLine', { day })}`
                                    : stage === 'bred'
                                      ? `${t('awaitingCheckGroup')} · ${t('heatCheckDayLine', { day })}`
                                      : breeding && !breeding.completed && breeding.pregnancyStatus === 'unsuccessful'
                                        ? t('stageNeedsRebreeding')
                                        : t('stageOpen')}
                              </span>
                            </div>
                            {/* Where she is (farms that record pens). */}
                            <PenTag pen={sow.pen} farmHasPens={pens.length > 0} />
                          </div>
                          <span
                            data-testid={latestAssessment && latestAssessment.riskIndicators.length > 0 ? undefined : `health-signs-${sow.id}`}
                            className={`inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              cfg ? `${cfg.bg} ${cfg.border} ${cfg.text}` : 'border-neutral-200 bg-neutral-50 text-neutral-500'
                            }`}
                          >
                            <span aria-hidden="true" className={`size-1.5 rounded-full ${cfg ? cfg.dot : 'bg-neutral-400'}`} />
                            {cfg ? t(cfg.shortLabelKey) : t('notAssessed')}
                          </span>
                        </div>

                        {/* A coloured box only when there's a problem: her signs and the follow-up. */}
                        {latestAssessment && cfg && latestAssessment.riskLevel !== 'low' && (
                          <div className={`space-y-1 rounded-xl border px-3 py-2 text-[12.5px] ${cfg.bg} ${cfg.border}`}>
                            {latestAssessment.riskIndicators.length > 0 && (
                              <div data-testid={`health-signs-${sow.id}`} className={`flex items-center gap-2 ${cfg.text}`}>
                                {(() => {
                                  const all = signsWithWords(latestAssessment, t)
                                  const hit = (x: { words: string }) => Boolean(q) && x.words.includes(q)
                                  const labels = (q ? [...all.filter(hit), ...all.filter((x) => !hit(x))] : all).map((x) => x.label)
                                  const more = labels.length - 2
                                  return (
                                    <p className="min-w-0 flex-1 truncate">
                                      <span className="font-semibold">
                                        {t(labels.length === 1 ? 'signsCountOne' : 'signsCount', { n: labels.length })}
                                      </span>{' '}
                                      <Highlight text={labels.slice(0, 2).join(' · ')} q={q} />
                                      {more > 0 && ` · ${t('signsMore', { n: more })}`}
                                    </p>
                                  )
                                })()}
                                <button
                                  type="button"
                                  data-testid={`health-signs-all-${sow.id}`}
                                  onClick={() => setSignsFor({ sow, assessment: latestAssessment })}
                                  className="flex flex-shrink-0 items-center gap-0.5 text-xs font-semibold hover:underline"
                                >
                                  {t('seeAllSigns')}
                                  <ChevronRight className="size-3.5" />
                                </button>
                              </div>
                            )}
                            {latestAssessment.actionTaken && isNothingYetAction(latestAssessment.actionTaken, t) ? (
                              <div data-testid={`sow-follow-up-${sow.id}`} className="flex min-w-0 items-center gap-1.5 text-amber-800">
                                <Hourglass className="size-3 flex-shrink-0" aria-hidden="true" />
                                <span className="flex-shrink-0 font-semibold">{t('actionRecordedShort')}</span>
                                <span className="truncate">{latestAssessment.actionTaken}</span>
                              </div>
                            ) : latestAssessment.actionTaken ? (
                              <div
                                data-testid={`sow-follow-up-${sow.id}`}
                                className="flex min-w-0 items-center gap-1.5 text-emerald-800"
                                title={latestAssessment.actionTaken}
                              >
                                <span aria-hidden="true">✓</span>
                                <span className="flex-shrink-0 font-semibold">{t('actionRecordedShort')}</span>
                                <span className="truncate">{latestAssessment.actionTaken.replace(/; /g, ' · ')}</span>
                              </div>
                            ) : (
                              <div data-testid={`sow-no-action-${sow.id}`} className="flex items-center gap-1.5 font-medium text-amber-800">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                {t('noActionRecordedYet')}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Progress — only when there is one. */}
                        {lactation && breeding ? (
                          <div data-testid={`health-lactation-${breeding.id}`}>
                            <div className="mb-1.5 flex justify-between text-xs text-neutral-500">
                              <span>{t('weaningOnLabel', { date: formatDate(lactation.weaningDate) })}</span>
                              <span>{t('dayXofY', { day: lactation.day, total: lactation.total })}</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                              <div
                                className="h-full rounded-full bg-pink-500"
                                style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }}
                              />
                            </div>
                          </div>
                        ) : stage === 'gestation' && breeding ? (
                          <div title={t('dayOfTotalDays', { day: cappedGestationDay(day, breeding.gestationDays), total: breeding.gestationDays })}>
                            <div className="mb-1.5 flex justify-between text-xs text-neutral-500">
                              <span>{t('dueOnShort', { date: formatDate(breeding.expectedFarrowingDate) })}</span>
                              <span>
                                {t('weekOfTotalWeeks', {
                                  week: gestationWeek(cappedGestationDay(day, breeding.gestationDays)),
                                  total: totalGestationWeeks(breeding.gestationDays),
                                })}{' '}
                                · {progress}%
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                            </div>
                          </div>
                        ) : null}

                        {/* Last check · Checked by · This cycle — one neat panel. */}
                        {(() => {
                          const today = getTodayString()
                          const ago = latestAssessment ? daysBetweenDates(latestAssessment.assessmentDate, today) : null
                          const short = (d: string) => formatDate(d).replace(/,? \d{4}$/, '')
                          // Each header keeps room for 2 lines, so the values line up in English and Tagalog.
                          const head = 'min-h-[28px] text-[10.5px] font-semibold uppercase leading-[14px] tracking-wider text-neutral-400'
                          const val = 'mt-0.5 truncate text-[13.5px] font-semibold'
                          const sub = 'mt-px truncate text-[11.5px] text-neutral-500'
                          return (
                            <div className="grid grid-cols-3 divide-x divide-neutral-200 rounded-xl border border-neutral-200">
                              <div className="min-w-0 px-2.5 py-2">
                                <p className={head}>{t('lastCheckLabel')}</p>
                                <p
                                  className={`${val} ${
                                    ago === null ? 'font-medium text-neutral-400' : ago === 0 ? 'text-emerald-700' : ago >= 7 ? 'text-amber-700' : 'text-neutral-900'
                                  }`}
                                >
                                  {ago === null
                                    ? t('lastCheckNever')
                                    : hasAssessmentToday || ago === 0
                                      ? t('planCheckToday')
                                      : ago === 1
                                        ? t('yesterdayWord')
                                        : t('daysAgoShort', { n: ago })}
                                </p>
                                <p className={sub}>{latestAssessment ? short(latestAssessment.assessmentDate) : '\u00a0'}</p>
                              </div>
                              <div className="min-w-0 px-2.5 py-2">
                                <p className={head}>{t('checkedByLabel')}</p>
                                <p className={`${val} ${latestAssessment ? 'text-neutral-900' : 'font-medium text-neutral-400'}`}>
                                  {!latestAssessment
                                    ? '—'
                                    : latestAssessment.submittedBy === user?.uid
                                      ? t('youLabel')
                                      : latestAssessment.submittedByName || '—'}
                                </p>
                                <p className={sub}>
                                  {latestAssessment
                                    ? latestAssessment.ownerId && latestAssessment.submittedBy !== latestAssessment.ownerId
                                      ? t('caretakerRoleWord')
                                      : t('roleOwnerWord')
                                    : '\u00a0'}
                                </p>
                              </div>
                              <div className="min-w-0 px-2.5 py-2">
                                <p className={head}>{t('thisCycleLabel')}</p>
                                <p className={`${val} ${cycleChecks.length ? 'text-neutral-900' : 'font-medium text-neutral-400'}`}>
                                  {cycleChecks.length === 0
                                    ? t('checksNone')
                                    : cycleChecks.length === 1
                                      ? t('checksCountOne')
                                      : t('checksCount', { n: cycleChecks.length })}
                                </p>
                                {/* Her checks this cycle as dots, oldest → newest. */}
                                <p
                                  data-testid={cycleChecks.length > 1 ? `health-timeline-${sow.id}` : undefined}
                                  className="mt-1 flex h-3 items-center gap-1 overflow-hidden"
                                >
                                  {cycleChecks.slice(-10).map((a) => (
                                    <span
                                      key={a.id}
                                      data-testid="health-timeline-dot"
                                      data-risk={a.riskLevel}
                                      title={`${formatDate(a.assessmentDate)} · ${t(RISK_STYLES[a.riskLevel].labelKey)}`}
                                      className={`size-1.5 flex-shrink-0 rounded-full ${RISK_STYLES[a.riskLevel].dot}`}
                                    />
                                  ))}
                                </p>
                              </div>
                            </div>
                          )
                        })()}

                        {/* Next check + the buttons — pinned to the bottom so they line up across a row. */}
                        <div className="mt-auto space-y-3">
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
                                note={pending ? (given ? t('heatGivenNote', { name: who ?? '' }) : t('heatMineNote')) : undefined}
                                button={{
                                  // Outlined: Reassess is the card's one solid button.
                                  kind: pending ? 'change' : 'outline',
                                  label: pending ? t('changeLink') : t('planCheckButton'),
                                  testId: `plan-check-${sow.id}`,
                                  onClick: () => setPlanningFor({ sow, riskLevel: latestAssessment?.riskLevel ?? null }),
                                }}
                              />
                            )
                          })()}
                          {/* Reassess (the main button), then View last check and History
                              as two small square buttons — the same windows as before. */}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => openAssess(sow.id)}
                              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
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
                            <button
                              type="button"
                              onClick={() => {
                                if (!latestAssessment) return
                                setViewing(latestAssessment)
                                setViewingLast(true)
                              }}
                              disabled={!latestAssessment}
                              aria-label={t('viewLastCheck')}
                              title={t('viewLastCheck')}
                              className="grid size-10 flex-shrink-0 place-items-center rounded-xl border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-300"
                            >
                              <Eye className="size-4" />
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
                              aria-label={t('history')}
                              title={t('history')}
                              className="grid size-10 flex-shrink-0 place-items-center rounded-xl border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-300"
                            >
                              <History className="size-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                  const penStarts =
                    penGrouped && (index === 0 || penKey(displayData[index - 1].sow.pen ?? '') !== penKey(sow.pen ?? ''))
                  return (
                    <Fragment key={sow.id}>
                    {penStarts && (
                      <div className="col-span-full pt-1">
                        <PenGroupHeading pen={(sow.pen ?? '').trim()} count={penCount(sow.pen)} />
                      </div>
                    )}
                    {groupStarts && (
                      <div
                        data-testid={`health-group-${group}`}
                        className="col-span-full pt-1 text-xs font-semibold uppercase tracking-wide text-neutral-500"
                      >
                        {t(group === 'waiting' ? 'groupWaitingCheck' : 'groupOpenSows')} (
                        {displayData.filter((d) => groupOf(d.stage) === group).length})
                      </div>
                    )}
                    {!shortOn ? (
                      card
                    ) : shortList.openId === sow.id ? (
                      <OpenCard id={sow.id} onHide={shortList.close}>
                        {card}
                      </OpenCard>
                    ) : (
                      <HealthShortRow
                        sow={sow}
                        stage={stage}
                        breeding={breeding}
                        latestAssessment={latestAssessment}
                        hasAssessmentToday={hasAssessmentToday}
                        pens={pens}
                        onOpen={() => shortList.toggle(sow.id)}
                      />
                    )}
                    </Fragment>
                  )
                },
              )
            )}
          </div>
          </>
        )}
      </div>

      {checkedToday && (
        <ConfirmDialog
          icon={CircleAlert}
          tone="amber"
          title={t('alreadyCheckedTitle')}
          message={
            checkedToday.submittedBy === user?.uid
              ? t('alreadyCheckedHealthYou', { sow: checkedToday.sowNumber })
              : t('alreadyCheckedHealthBody', { sow: checkedToday.sowNumber, name: checkedToday.submittedByName || '—' })
          }
          cancelLabel={t('cancel')}
          confirmLabel={t('recordAnotherAnyway')}
          onCancel={() => setCheckedToday(null)}
          onConfirm={() => {
            const sowId = checkedToday.sowId
            setCheckedToday(null)
            openAssess(sowId, true)
          }}
        />
      )}

      {plannedAsk && (
        <ConfirmDialog
          icon={CalendarClock}
          tone="amber"
          title={t('plannedCheckTitle')}
          message={(() => {
            const sow = sows.find((s) => s.id === plannedAsk.sowId)?.tagId ?? t('sow')
            const date = `${formatDate(plannedAsk.dueDate)}${plannedAsk.dueTime ? `, ${formatTimeString12h(plannedAsk.dueTime)}` : ''}`
            return `${
              plannedAsk.assignedTo
                ? t('plannedCheckBody', {
                    sow,
                    date,
                    name: caretakers.find((c) => c.id === plannedAsk.assignedTo)?.name ?? t('caretakerRoleWord'),
                  })
                : t('plannedCheckYou', { sow, date })
            } ${t('plannedCheckStays')}`
          })()}
          cancelLabel={t('cancel')}
          confirmLabel={t('checkNowAnyway')}
          onCancel={() => setPlannedAsk(null)}
          onConfirm={() => {
            const sowId = plannedAsk.sowId!
            setPlannedAsk(null)
            openAssess(sowId, true)
          }}
        />
      )}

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
          next={nextCheckForSow(assessing.sow.id)}
          careBreedingId={careBreedingFor(assessing.sow.id)}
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
          onOpen={(assessment) => {
            setViewing(assessment)
            setViewingLast(false)
          }}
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
          key={viewing.id}
          assessment={viewing}
          lastBadge={viewingLast}
          next={nextCheckFor(viewing)}
          careBreedingId={careBreedingFor(viewing.sowId)}
          onClose={() => setViewing(null)}
          onChanged={(assessment) => {
            handleChanged(assessment)
            setViewing(assessment)
          }}
          onViewHistory={() => {
            const row = stageRows.find((r) => r.sow.id === viewing.sowId)
            setHistoryFor({
              breedingId: viewing.breedingId ?? null,
              sowId: viewing.sowId,
              sowNumber: row?.sow.tagId ?? viewing.sowNumber,
            })
            setViewing(null)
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
