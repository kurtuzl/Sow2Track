import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ClipboardCheck,
  Eye,
  History,
  RefreshCw,
  UserPlus,
} from 'lucide-react'
import { CreateCaretakerTaskModal } from '../../components/caretakers/CreateCaretakerTaskModal'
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
import { caretakerApi } from '../../lib/api/caretakers'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { formatDate, getTodayString } from '../../lib/dates'
import {
  cappedGestationDay,
  gestationDay as gestationDayOf,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'
import { lactationOf, sowLifecycleOf } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import { signsOf } from '../../lib/assessmentRules'
import { cycleNumbersOf } from '../../lib/cycles'
import type { AssessmentStage, Breeding, Caretaker, HealthAssessment, RiskLevel, Sow, Task } from '../../lib/types'

type RiskFilter = 'all' | RiskLevel | 'none'

const FILTER_CHIPS: { value: RiskFilter; labelKey: TranslationKey }[] = [
  { value: 'all', labelKey: 'allSowsFilter' },
  { value: 'high', labelKey: 'needsAttentionFilter' },
  { value: 'medium', labelKey: 'needsMonitoringFilter' },
  { value: 'low', labelKey: 'normalFilter' },
  { value: 'none', labelKey: 'notAssessedFilter' },
]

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

type StageTab = 'gestation' | 'lactating' | 'other'
const tabOf = (stage: AssessmentStage): StageTab =>
  stage === 'gestation' || stage === 'lactating' ? stage : 'other'

// Figma Make `SowCondition.tsx` — daily health-risk monitoring for every
// active sow, at every stage. Events come from the real
// `/api/health-assessments`, `/api/breedings` and `/api/sows` endpoints.
export function SowConditionPage() {
  const { t } = useLanguage()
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
        /** "Do Assessment" on a Health Assessment task: its sow's form opens
         *  and saving it completes the task. */
        assessTaskId?: string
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
  const [assessingSowId, setAssessingSowId] = useState<string | null>(null)
  const [historyFor, setHistoryFor] = useState<{
    breedingId: string | null
    sowId: string
    sowNumber: string
  } | null>(null)
  const [viewing, setViewing] = useState<HealthAssessment | null>(null)
  // Caretakers' Health Assessment tasks — assessing a sow with one pending
  // completes it (same as on the caretaker's Health page). Extra: the page
  // loads without them.
  const [caretakerTasks, setCaretakerTasks] = useState<Task[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  // "Assign" on a sow's card: a Health Assessment task for her caretaker
  // (e.g. when the Owner is away).
  const [assigningHealthFor, setAssigningHealthFor] = useState<{ sow: Sow; caretaker: Caretaker } | null>(null)

  const loadData = useCallback(async () => {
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

  // "Do Assessment" from a task: once per navigation, open that sow's
  // assessment form, carrying the task.
  const [assessTaskId, setAssessTaskId] = useState<string | null>(null)
  const openedTaskForKey = useRef<string | null>(null)
  useEffect(() => {
    const taskId = navState?.assessTaskId
    if (!taskId || !focusedSowId || status !== 'ready') return
    if (openedTaskForKey.current === location.key) return
    openedTaskForKey.current = location.key
    // Any active sow can be assessed, at any stage.
    if (sows.some((sw) => sw.id === focusedSowId && !sw.archived)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAssessTaskId(taskId)
      setAssessingSowId(focusedSowId)
    } else {
      toast.error(t('assessTaskNoGestation'))
    }
  }, [navState?.assessTaskId, focusedSowId, status, sows, location.key, t])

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
  const [stageTab, setStageTab] = useState<StageTab>('gestation')
  const stageRows = useMemo(() => {
    const today = getTodayString()
    return sows
      .filter((sow) => !sow.archived && (!focusedSowId || sow.id === focusedSowId))
      .map((sow) => ({ sow, ...assessmentStageOf(breedings.filter((b) => b.sowId === sow.id), today) }))
  }, [sows, breedings, focusedSowId])
  const stageCounts = {
    gestation: stageRows.filter((r) => tabOf(r.stage) === 'gestation').length,
    lactating: stageRows.filter((r) => tabOf(r.stage) === 'lactating').length,
    other: stageRows.filter((r) => tabOf(r.stage) === 'other').length,
  }

  const sowData = useMemo(() => {
    const rank: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 }
    // One stage at a time (a sow-focused link shows her whatever her stage).
    return stageRows
      .filter((r) => focusedSowId || tabOf(r.stage) === stageTab)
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
          <button
            type="button"
            onClick={() => navigate('/sow-condition', { replace: true, state: {} })}
            className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
          >
            <ArrowLeft className="size-4" />
            {t('viewAllSows')}
          </button>
        )}

        <h1 className="mb-1 text-2xl font-bold text-neutral-900">
          {focusedSowId
            ? t('healthForSowTitle', { sow: sowData[0]?.sow.tagId ?? t('sow') })
            : t('healthPageTitle')}
        </h1>
        <p className="text-sm text-neutral-500">{t('dailyConditionMonitoring')}</p>

        {/* In Gestation · After Farrowing · Open & waiting */}
        {!focusedSowId && (
          <div role="group" data-testid="health-stage-filter" className="mt-4 flex w-fit gap-1 rounded-xl bg-neutral-100 p-1">
            {(['gestation', 'lactating', 'other'] as const).map((stage) => (
              <button
                key={stage}
                type="button"
                data-testid={`health-stage-${stage}`}
                aria-pressed={stageTab === stage}
                onClick={() => setStageTab(stage)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  stageTab === stage ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <span
                  className={`size-2 rounded-full ${
                    stage === 'gestation' ? 'bg-emerald-500' : stage === 'lactating' ? 'bg-pink-500' : 'bg-neutral-400'
                  }`}
                />
                {t(stage === 'gestation' ? 'inGestation' : stage === 'lactating' ? 'lactatingSectionTitle' : 'otherStagesTab')} (
                {stageCounts[stage]})
              </button>
            ))}
          </div>
        )}

        {!focusedSowId && (
          <>
            {/* Today's condition stats */}
            <div className="mt-5 grid grid-cols-3 gap-3">
              {(['low', 'medium', 'high'] as const).map((level) => {
                const cfg = RISK_STYLES[level]
                const isActive = filter === level
                return (
                  <button
                    key={level}
                    type="button"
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
            </div>

            {/* Filter chips */}
            <div
              className="mt-4 flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none' }}
            >
              {FILTER_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setFilter(chip.value)}
                  className={`min-w-[9rem] flex-shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-center text-sm font-medium transition-colors ${
                    filter === chip.value
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  {t(chip.labelKey)}
                </button>
              ))}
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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {filteredData.length === 0 ? (
              <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
                <Activity className="mx-auto mb-4 size-16 text-neutral-300" />
                <p className="mb-2 font-semibold text-neutral-900">
                  {t('noSowsFoundTitle')}
                </p>
                <p className="text-sm text-neutral-500">
                  {t('noSowsMatchFilter')}
                </p>
              </div>
            ) : (
              displayData.map(
                ({ sow, stage, breeding, latestAssessment, hasAssessmentToday }, index) => {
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
                            {(lactation || (stage === 'gestation' && breeding)) && (
                              <div className="mt-0.5 text-xs text-neutral-400">
                                {lactation
                                  ? t('weaningOnLabel', { date: formatDate(lactation.weaningDate) })
                                  : t('expectedFarrowingInline', {
                                      date: formatDate(breeding!.expectedFarrowingDate),
                                    })}
                              </div>
                            )}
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
                        {lactation && breeding ? (
                          <div className="mt-3" data-testid={`health-lactation-${breeding.id}`}>
                            <div className="mb-1 flex justify-between text-xs text-neutral-500">
                              <span>{t('dayXofY', { day: lactation.day, total: lactation.total })}</span>
                              <span className="font-semibold text-pink-700">
                                {t('weaningOnLabel', { date: formatDate(lactation.weaningDate) })}
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                              <div
                                className="h-full rounded-full bg-pink-500"
                                style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }}
                              />
                            </div>
                          </div>
                        ) : stage === 'gestation' && breeding ? (
                        /* Gestation progress */
                        <div className="mt-3">
                          <div className="mb-1 flex justify-between text-xs text-neutral-500">
                            <span>{t('gestationProgress')}</span>
                            <span className="font-semibold text-emerald-600">
                              {progress}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400">
                            <span>{t('dayOfTotalDays', { day: cappedGestationDay(day, breeding.gestationDays), total: breeding.gestationDays })}</span>
                            <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-medium leading-normal text-emerald-700">
                              {t('weekOfTotalWeeks', {
                                week: gestationWeek(cappedGestationDay(day, breeding.gestationDays)),
                                total: totalGestationWeeks(breeding.gestationDays),
                              })}
                            </span>
                          </div>
                        </div>
                        ) : null}

                        {latestAssessment && (
                          <div className="mt-2 text-xs text-neutral-500">
                            {t('lastAssessed', { date: formatDate(latestAssessment.assessmentDate) })}
                            {hasAssessmentToday && (
                              <span className="ml-2 font-medium text-emerald-600">
                                ✓ {t('doneToday')}
                              </span>
                            )}
                          </div>
                        )}
                        {/* Monitor / Needs Attention with no follow-up yet */}
                        {latestAssessment && latestAssessment.riskLevel !== 'low' && !latestAssessment.actionTaken && (
                          <div
                            data-testid={`sow-no-action-${sow.id}`}
                            className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800"
                          >
                            <span className="size-1.5 rounded-full bg-amber-500" />
                            {t('noActionRecordedYet')}
                          </div>
                        )}
                      </div>

                      {/* Risk indicators strip */}
                      {latestAssessment &&
                        latestAssessment.riskIndicators.length > 0 &&
                        cfg && (
                          <div
                            className={`border-t px-4 py-2.5 ${cfg.bg} ${cfg.border}`}
                          >
                            <div className="flex items-start gap-1.5">
                              <cfg.Icon
                                className={`mt-0.5 size-4 flex-shrink-0 ${cfg.text}`}
                              />
                              <p
                                className={`text-xs leading-relaxed ${cfg.text}`}
                              >
                                {signsOf(latestAssessment, t).map((sign) => sign.label).join(' · ')}
                              </p>
                            </div>
                          </div>
                        )}

                      {/* A caretaker's pending Health Assessment task for
                          this sow — assessing it here completes it. */}
                      {pendingTaskBySow.get(sow.id) && (
                        <div
                          data-testid={`sow-pending-task-${sow.id}`}
                          className="flex items-start gap-1.5 border-t border-emerald-100 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-800"
                        >
                          <ClipboardCheck className="mt-0.5 size-3.5 flex-shrink-0" />
                          <span>
                            {t('ownerPendingAssessmentTask', {
                              title: pendingTaskBySow.get(sow.id)!.title,
                              // No assignee: the Owner's own recheck.
                              name: !pendingTaskBySow.get(sow.id)!.assignedTo
                                ? t('youLabel')
                                : (caretakers.find((c) => c.id === pendingTaskBySow.get(sow.id)!.assignedTo)
                                    ?.name ?? t('caretakerRoleWord')),
                              date: formatDate(pendingTaskBySow.get(sow.id)!.dueDate),
                            })}
                          </span>
                        </div>
                      )}

                      {/* Actions — mt-auto pins this to the bottom of the
                          card regardless of how much content sits above it
                          (e.g. a missing risk strip or "Last assessed" line
                          on a Not Assessed card), so every card in a row
                          lines its buttons up at the same height. */}
                      <div className="mt-auto space-y-2 border-t border-neutral-100 px-4 py-3">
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
                        {(() => {
                          const sowCaretaker = caretakers.find(
                            (c) => c.id === sow.assignedTo && c.status === 'active',
                          )
                          const pending = pendingTaskBySow.get(sow.id)
                          return (
                        <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openAssess(sow.id)}
                          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          {latestAssessment ? (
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
                        {/* Hand the check to her caretaker (said up front when
                            she has none, or one is already waiting). */}
                        <button
                          type="button"
                          data-testid={`assign-health-${sow.id}`}
                          disabled={!sowCaretaker || Boolean(pending)}
                          title={
                            !sowCaretaker
                              ? t('healthAssignNoCaretaker')
                              : pending
                                ? t('healthAssignTaskSent')
                                : undefined
                          }
                          onClick={() => sowCaretaker && setAssigningHealthFor({ sow, caretaker: sowCaretaker })}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <UserPlus className="size-4" />
                          {t('assignHealthCheck')}
                        </button>
                        </div>
                          )
                        })()}
                        {!caretakers.some((c) => c.id === sow.assignedTo && c.status === 'active') && (
                          <p data-testid={`assign-health-note-${sow.id}`} className="text-center text-[11px] text-neutral-400">
                            {t('healthAssignNoCaretaker')}
                          </p>
                        )}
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
          onClose={() => {
            setAssessingSowId(null)
            setAssessTaskId(null)
          }}
          onSaved={(assessment) => {
            handleSaved(assessment)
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
      {assigningHealthFor && (
        <CreateCaretakerTaskModal
          caretaker={assigningHealthFor.caretaker}
          sows={sows}
          preset={{ healthSow: assigningHealthFor.sow }}
          onClose={() => setAssigningHealthFor(null)}
          onCreated={() => {
            setAssigningHealthFor(null)
            toast.success(t('taskCreatedSuccess'))
            void loadData()
          }}
        />
      )}
    </div>
  )
}
