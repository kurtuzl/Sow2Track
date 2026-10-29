import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  Circle,
  Clock,
  Edit,
  ListFilter,
  Plus,
  Trash2,
  User } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Button } from '../../components/ui/Button'
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { HeatCheckModal } from '../../components/gestation/HeatCheckModal'
import { LitterEndWindow } from '../../components/gestation/LitterEndWindow'
import { isWeaningPlan } from '../../lib/vaccinationTimeline'
import type { LitterEndInput } from '../../lib/api/breedings'
import { breedingApi } from '../../lib/api/breedings'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { attemptChecks, heatCheckErrorText, type PregnancyCheckInput } from '../../lib/pregnancyCheck'
import { taskApi } from '../../lib/api/tasks'
import { ApiError } from '../../lib/api/client'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import { heatTaskWindow } from '../../lib/heatCalendar'
import { useSowStages } from '../../hooks/useSowStages'
import { sowApi } from '../../lib/api/sows'
import { caretakerApi } from '../../lib/api/caretakers'
import {
  isStillOwnerTask,
  sortByCompletedDesc,
  TASK_FILTER_OPTIONS,
  workKindOf,
  type WorkKindKey,
  taskStatus,
} from '../../lib/taskCategories'
import {
  daysFromToday,
  formatDate,
  formatReadableDate,
  formatTimeString12h,
  getTodayString,
} from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { calendarReturnState, type BackToCalendar } from '../../lib/backToCalendar'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'
import { VaxPlanTaskChip } from '../../components/tasks/VaxPlanTaskPicker'
import { OwnerWorkCard } from '../../components/tasks/OwnerWorkCard'
import { HeatWorkEditModal } from '../../components/tasks/HeatWorkEditModal'
import { AddEditVaxRecordModal } from '../../components/sowCondition/vaccination/AddEditVaxRecordModal'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { RecordDoneModal } from '../../components/sowCondition/vaccination/RecordDoneModal'
import type { PregnancyCheck } from '../../lib/pregnancyCheck'
import type { VaccinationRecord } from '../../lib/types'
import { CardFooter, FooterButton, KindChip, SowTag, StatusPill } from '../../components/tasks/TaskCardParts'
import {
  ownerHeatWork,
  ownerPlanWork,
  planRefDate,
  workCategoryOf,
  type HeatWork,
  type OwnerWork,
} from '../../lib/ownerWork'
import { HealthIcon } from '../../components/icons/HealthIcon'
import { TaskStatTiles } from '../../components/tasks/TaskStatTiles'
import { flashElements } from '../../lib/flash'
import { useFlash } from '../../hooks/useFlash'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

type Filter = 'all' | 'due-today' | 'missing' | 'upcoming' | 'completed'

// Delegates to the shared taskStatus() (lib/taskCategories.ts) — also used
// by the Calendar page's own Status display — so "overdue" is defined once,
// not recalculated separately per page.
/** A Heat Check task's window: any day in it does the check (its time is
 *  only the reminder) — late only after the last day. */
type HeatWin = { from: string; to: string } | null

function isOverdue(task: Task, win: HeatWin = null): boolean {
  if (win) return !task.completed && getTodayString() > win.to
  return taskStatus(task) === 'overdue'
}

/** Not completed, due on today's (Manila) date, and its time hasn't
 *  passed yet (then it's Overdue). */
function isDueToday(task: Task, win: HeatWin = null): boolean {
  if (win) return !task.completed && getTodayString() >= win.from && getTodayString() <= win.to
  return !task.completed && task.dueDate === getTodayString() && !isOverdue(task)
}

/** Relative hints only for dates within this many days of today. */
const RELATIVE_DAYS_LIMIT = 30
// How long a ticked-off card stays, ticked, before it leaves the list.
const DONE_LINGER_MS = 1200

/** The four Figma card states. Upcoming = an active task due after today. */
type CardState = 'overdue' | 'due-today' | 'upcoming' | 'completed'

/** Active and due after today — the Upcoming filter / card state. */
function isUpcoming(task: Task, win: HeatWin = null): boolean {
  return !task.completed && !isOverdue(task, win) && !isDueToday(task, win)
}

function cardStateOf(task: Task, win: HeatWin = null): CardState {
  if (task.completed) return 'completed'
  if (isOverdue(task, win)) return 'overdue'
  if (isDueToday(task, win)) return 'due-today'
  return 'upcoming'
}

/** Card container + due-line styles per state — subtle status colors on the
 *  Figma card; Upcoming is plain neutral (no red / amber / green). */
const CARD_STATE_STYLES: Record<CardState, { card: string; due: string }> = {
  overdue: { card: 'border-red-200 bg-red-50/30 hover:shadow-md', due: 'font-medium text-red-600' },
  'due-today': { card: 'border-amber-200 bg-amber-50/30 hover:shadow-md', due: 'font-medium text-amber-600' },
  upcoming: { card: 'border-neutral-200 bg-white hover:shadow-md', due: 'text-neutral-500' },
  completed: { card: 'border-emerald-100 bg-emerald-50/30', due: 'text-neutral-500' },
}

function sortByDeadline(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) =>
    `${a.dueDate}T${a.dueTime || '00:00'}`.localeCompare(`${b.dueDate}T${b.dueTime || '00:00'}`),
  )
}


export function TasksPage() {
  const { t, language } = useLanguage()
  const location = useLocation()
  // Opened from a Calendar card: "← Back to Calendar" (kept — the highlight
  // below clears the page's incoming state).
  const [backToCalendar] = useState<BackToCalendar | null>(
    () => (location.state as { backToCalendar?: BackToCalendar } | null)?.backToCalendar ?? null,
  )
  const navigate = useNavigate()
  // Heat Check tasks: is the sow still waiting for her pregnancy check?
  const stageOf = useSowStages()
  const [tasks, setTasks] = useState<Task[]>([])
  const [sows, setSows] = useState<Sow[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [filter, setFilter] = useState<Filter>('all')
  const [categoryFilter, setCategoryFilter] = useState<WorkKindKey | 'all'>('all')
  const [showCreate, setShowCreate] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  // "Do heat check": her form, right here (not the whole Awaiting list).
  const [recordingHeatFor, setRecordingHeatFor] = useState<Breeding | null>(null)
  const [savingHeat, setSavingHeat] = useState(false)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  // After a save: the card(s) outlined where they now are.
  const flash = useFlash()
  // Ticked off: shown ticked with "✓ Done" for a moment, then it leaves.
  const [justDone, setJustDone] = useState<string[]>([])
  const mountedRef = useRef(true)
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // My own care work that isn't a task: planned vaccines / medications /
  // practices and heat checks nobody was given (see lib/ownerWork.ts).
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [plans, setPlans] = useState<VaccinationRecord[]>([])
  const [checks, setChecks] = useState<PregnancyCheck[]>([])
  const [caretakerTasks, setCaretakerTasks] = useState<Task[]>([])
  const [editingPlan, setEditingPlan] = useState<VaccinationRecord | null>(null)
  const [deletingPlan, setDeletingPlan] = useState<VaccinationRecord | null>(null)
  const [editingHeat, setEditingHeat] = useState<HeatWork | null>(null)
  const [workLoaded, setWorkLoaded] = useState(false)

  // Optional — the page still shows the tasks without them.
  const loadWork = useCallback(async () => {
    const settle = <T,>(load: () => Promise<T>) => Promise.resolve().then(load)
    const [b, p, c, ct] = await Promise.allSettled([
      settle(() => breedingApi.list()),
      settle(() => vaccinationRecordApi.list()),
      settle(() => pregnancyCheckApi.list()),
      settle(() => taskApi.listCaretakerManagement()),
    ])
    if (!mountedRef.current) return
    const ok = <T,>(r: PromiseSettledResult<T[]>): r is PromiseFulfilledResult<T[]> =>
      r.status === 'fulfilled' && Array.isArray(r.value)
    if (ok(b)) setBreedings(b.value)
    if (ok(p)) setPlans(p.value)
    if (ok(c)) setChecks(c.value)
    if (ok(ct)) setCaretakerTasks(ct.value)
    setWorkLoaded(true)
  }, [])

  const loadData = useCallback(async (quiet = false) => {
    // My own work (plans, heat checks) loads alongside — the page shows once,
    // complete: no counts jumping and cards moving a moment later.
    const work = loadWork()
    try {
      const [taskList, sowList, caretakerList] = await Promise.all([
        taskApi.list(),
        sowApi.list(),
        caretakerApi.list(),
      ])
      await work
      setTasks(sortByDeadline(taskList))
      setSows(sowList)
      setCaretakers(caretakerList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadTasks'))
      setStatus('error')
    }
  }, [t, loadWork])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // A minute tick: a task due today turns Overdue once its time passes.
  const [minuteTick, setMinuteTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setMinuteTick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-sorted each minute
  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks, minuteTick])
  const completedTasks = useMemo(() => sortByCompletedDesc(tasks.filter((t) => t.completed)), [tasks])

  /** An open Heat Check task's window (the check it's for), else null. */
  const heatWinOf = useCallback(
    (task: Task): HeatWin =>
      !task.completed && isHeatCheckTask(task) ? heatTaskWindow(task, breedings, checks, getTodayString()) : null,
    [breedings, checks],
  )

  const filteredTasks = useMemo(() => {
    // Only Completed shows completed tasks. All / Due Today / Missing are
    // active (incomplete) tasks only — same as Mobile.
    const byStatus =
      filter === 'completed'
        ? completedTasks
        : filter === 'missing'
          ? activeTasks.filter((t) => isOverdue(t, heatWinOf(t)))
          : filter === 'due-today'
            ? activeTasks.filter((t) => isDueToday(t, heatWinOf(t)))
            : filter === 'upcoming'
              ? activeTasks.filter((t) => isUpcoming(t, heatWinOf(t)))
              : activeTasks
    if (categoryFilter === 'all') return byStatus
    // Farm tasks = General, Cleaning and the old kinds.
    return byStatus.filter((t) => workKindOf(t.category) === categoryFilter)
  }, [filter, categoryFilter, activeTasks, completedTasks, heatWinOf])

  const work = useMemo((): OwnerWork[] => {
    const today = getTodayString()
    return [
      ...ownerPlanWork(plans, sows, breedings, today),
      ...ownerHeatWork(breedings, checks, [...tasks, ...caretakerTasks], today),
    ]
  }, [plans, sows, breedings, checks, tasks, caretakerTasks])
  const activeWork = useMemo(() => work.filter((w) => w.state !== 'completed'), [work])
  const completedWorkCount = work.length - activeWork.length

  const filteredWork = useMemo(() => {
    const want: Record<Filter, (w: OwnerWork) => boolean> = {
      all: (w) => w.state !== 'completed',
      'due-today': (w) => w.state === 'due-today',
      missing: (w) => w.state === 'overdue',
      upcoming: (w) => w.state === 'upcoming',
      completed: (w) => w.state === 'completed',
    }
    return work.filter(
      (w) => want[filter](w) && (categoryFilter === 'all' || workCategoryOf(w) === categoryFilter),
    )
  }, [work, filter, categoryFilter])

  // Tasks and my care work in one list: by date (Completed: newest first).
  const listItems = useMemo(() => {
    type Item = { key: string; task?: Task; work?: OwnerWork }
    const items: Item[] = [
      ...filteredTasks.map((task) => ({
        key: filter === 'completed' ? (task.completedAt ?? '') : `${task.dueDate}T${task.dueTime || '00:00'}`,
        task,
      })),
      ...filteredWork.map((w) => ({ key: filter === 'completed' ? w.doneKey : `${w.date}T00:00`, work: w })),
    ]
    return filter === 'completed'
      ? items.sort((a, b) => b.key.localeCompare(a.key))
      : items.sort((a, b) => a.key.localeCompare(b.key))
  }, [filteredTasks, filteredWork, filter])

  /** "✓ Done" on the card for a moment, then [apply] takes it off the list
   *  (on Completed it stays, so it's applied right away). */
  function doneThenLeave(elementId: string, apply: () => void) {
    if (filter === 'completed') {
      apply()
      return
    }
    setJustDone((prev) => [...prev, elementId])
    const cancel = flashElements([`#${elementId}`], t('flashDone'))
    setTimeout(() => {
      cancel()
      apply()
      setJustDone((prev) => prev.filter((id) => id !== elementId))
    }, DONE_LINGER_MS)
  }

  // Her Weaning: recorded in its window (how her litter ended, how many),
  // the same as on her card and in Vaccination & Care.
  const [weaningFor, setWeaningFor] = useState<VaccinationRecord | null>(null)
  const reloadAfterWeaning = () => {
    void vaccinationRecordApi.list().then(setPlans).catch(() => {})
    void breedingApi.list().then(setBreedings).catch(() => {})
  }
  async function saveWeaning(input: LitterEndInput): Promise<boolean> {
    const plan = weaningFor
    if (!plan?.breedingId) return false
    const breedingId = plan.breedingId
    const tag = sows.find((s) => s.id === plan.sowId)?.tagId ?? ''
    try {
      await breedingApi.wean(breedingId, input)
      setWeaningFor(null)
      reloadAfterWeaning()
      toast.success(`${t('litterSavedFor', { sow: tag })} ${t('litterHeatLine')}`, {
        duration: 10000,
        action: {
          label: t('undoAction'),
          onClick: () =>
            void breedingApi
              .clearWean(breedingId)
              .then(() => {
                toast.success(t('weanUndone', { sow: tag }))
                reloadAfterWeaning()
              })
              .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding'))),
        },
      })
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      return false
    }
  }

  async function togglePlan(record: VaccinationRecord) {
    if (!record.completed && record.breedingId && isWeaningPlan(record)) {
      setWeaningFor(record)
      return
    }
    setBusyId(record.id)
    try {
      const updated = record.completed
        ? await vaccinationRecordApi.undo(record.id)
        : await vaccinationRecordApi.complete(record.id)
      const apply = () => setPlans((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      if (updated.completed) doneThenLeave(`work-plan-${updated.id}`, apply)
      else apply()
      toast.success(updated.completed ? t('recordMarkedDone') : t('recordUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  // "Record as done" on her own care from a cycle that ended.
  const [recordingDone, setRecordingDone] = useState<VaccinationRecord | null>(null)
  async function recordDone(completedDate: string) {
    if (!recordingDone) return
    setBusyId(recordingDone.id)
    try {
      const updated = await vaccinationRecordApi.complete(recordingDone.id, { completedDate })
      doneThenLeave(`work-plan-${updated.id}`, () =>
        setPlans((prev) => prev.map((r) => (r.id === updated.id ? updated : r))),
      )
      toast.success(t('recordMarkedDone'))
      setRecordingDone(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  async function deletePlan() {
    if (!deletingPlan) return
    const id = deletingPlan.id
    setBusyId(id)
    try {
      await vaccinationRecordApi.remove(id)
      setPlans((prev) => prev.filter((r) => r.id !== id))
      toast.success(t('recordDeleted'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteRecordGeneric'))
    } finally {
      setBusyId(null)
      setDeletingPlan(null)
    }
  }

  // Never infers the completer from `assignedTo` — `completedByName`/
  // `completedByRole` are resolved server-side from the task's actual
  // `completedBy` (or `ownerId` when null), which is the caller's own
  // verified uid at the moment they completed it. When a name can't be
  // resolved (e.g. a deleted account), falls back to a truthful generic
  // "Completed by Owner/Caretaker" label rather than guessing a name.
  function completionLine(task: Task): string {
    // A Caretaker-assigned task only ever appears on this page while the
    // OWNER is the one who completed it (see backend isOwnerTask) — call
    // that out explicitly rather than the generic name+date line below.
    if (task.assignedTo && task.completedByRole === 'owner') {
      return t('completedByYouCaretakerTaskLabel')
    }
    // The Owner did it themselves: "Completed by you on …".
    if (task.completedByRole === 'owner') {
      return t('completedByYouOnDate', { date: task.completedAt ? formatDate(task.completedAt) : '' })
    }
    if (task.completedByName) {
      return t('completedByNameOnDate', {
        name: task.completedByName,
        date: task.completedAt ? formatDate(task.completedAt) : '',
      })
    }
    if (task.completedByRole === 'caretaker') return t('completedByCaretakerLabel')
    return ''
  }

  // Opened via a task notification (NotificationBell passes `openTaskId` in
  // navigation state, which is `null` for the two "deleted" types) —
  // resolves the task's CURRENT status from the already-loaded list and
  // selects the matching filter tab, rather than trusting whatever status
  // the notification implied when it was created. Also clears any active
  // category filter so the target can't be hidden by it, then hands off to
  // the effect below to scroll it into view and highlight it. The key is
  // checked with `in` (not just truthiness) so a `null` openTaskId — arrived
  // from a notification whose task no longer exists — is distinguished from
  // navigation state that was never set at all.
  //
  // This page lists only the Owner's own tasks, so a notification about a
  // task assigned to a caretaker (completed/created/reopened by them, or its
  // reminder/overdue alert) is looked up in the existing caretaker-management
  // list and forwarded to that caretaker's detail view on the Caretakers page
  // (the same `?caretakerId=` destination the Dashboard uses), focused on the
  // task. Only a task found in neither list is reported as unavailable.
  useEffect(() => {
    const state = location.state as { openTaskId?: string | null } | null
    if (!state || !('openTaskId' in state) || status !== 'ready') return
    const targetId = state.openTaskId
    // Clear the nav state so this only ever runs once per notification tap.
    navigate(location.pathname, { replace: true, state: null })
    const target = targetId ? tasks.find((t) => t.id === targetId) : undefined
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilter(target.completed ? 'completed' : isOverdue(target, heatWinOf(target)) ? 'missing' : 'all')
      setCategoryFilter('all')
      setHighlightedTaskId(target.id)
      return
    }
    if (!targetId) {
      toast.error(t('taskNoLongerAvailable'))
      return
    }
    // Clearing the nav state above re-runs this effect, so the lookup is
    // only abandoned if the page itself goes away (see mountedRef).
    taskApi
      .listCaretakerManagement()
      .then((caretakerTasks) => {
        if (!mountedRef.current) return
        const caretakerTask = caretakerTasks.find((t) => t.id === targetId)
        if (caretakerTask?.assignedTo) {
          const params = new URLSearchParams({
            caretakerId: caretakerTask.assignedTo,
            taskId: caretakerTask.id,
          })
          navigate(`/caretaker?${params.toString()}`, { replace: true })
        } else {
          toast.error(t('taskNoLongerAvailable'))
        }
      })
      .catch(() => {
        if (mountedRef.current) toast.error(t('taskNoLongerAvailable'))
      })
  }, [location, navigate, tasks, status, t, heatWinOf])

  // Opened from a care reminder (bell): that plan of mine, highlighted — or
  // a message when it's already done / given to a caretaker.
  useEffect(() => {
    const state = location.state as { openPlanId?: string | null } | null
    if (!state || !('openPlanId' in state) || status !== 'ready' || !workLoaded) return
    navigate(location.pathname, { replace: true, state: null })
    const target = work.find((w) => w.kind === 'plan' && w.record.id === state.openPlanId)
    if (!target || target.state === 'completed') {
      toast.error(t('careNoLongerOnList'))
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFilter(target.state === 'overdue' ? 'missing' : 'all')
    setCategoryFilter('all')
    setHighlightedTaskId(target.id)
  }, [location, navigate, status, workLoaded, work, t])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Scrolls the highlighted task card into view once it's actually rendered
  // (filter/categoryFilter have already been set to guarantee it's in
  // `filteredTasks`), then clears the highlight on its own after a few
  // seconds — a single fade-out, not a repeating flash.
  useEffect(() => {
    if (!highlightedTaskId) return
    const el =
      document.getElementById(`task-${highlightedTaskId}`) ?? document.getElementById(`work-${highlightedTaskId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
    highlightTimeoutRef.current = setTimeout(() => setHighlightedTaskId(null), 2500)
    return () => {
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
    }
  }, [highlightedTaskId, filteredTasks, filteredWork])

  // Mine: shown here, all of them outlined. Given to a caretaker: their
  // details on the Caretakers page, outlined there.
  function handleCreated(created: Task[]) {
    const mine = created.filter(isStillOwnerTask)
    setTasks((prev) => sortByDeadline([...prev, ...mine]))
    setShowCreate(false)
    const given = created.find((task) => !isStillOwnerTask(task))
    if (given?.assignedTo) {
      navigate(`/caretaker?caretakerId=${given.assignedTo}`, {
        state: { flashTaskIds: created.map((task) => task.id), flashTag: 'flashJustAdded' },
      })
      return
    }
    setFilter('all')
    setCategoryFilter('all')
    flash(mine.map((task) => `#task-${task.id}`), t('flashJustAdded'))
  }

  function handleUpdated(task: Task) {
    setTasks((prev) =>
      isStillOwnerTask(task)
        ? sortByDeadline(prev.map((t) => (t.id === task.id ? task : t)))
        : prev.filter((t) => t.id !== task.id),
    )
    setEditingTask(null)
    if (isStillOwnerTask(task)) flash(`#task-${task.id}`, t('flashUpdated'))
  }

  // The Owner's own Health Assessment task (a recheck they took) is done by
  // assessing its sow — same "Do Assessment" as on the Calendar.
  function doAssessment(task: Task) {
    navigate('/sow-condition', { state: { sowId: task.sowId, assessTaskId: task.id, fromTasks: true } })
  }

  // My own heat check → its page (only her card, the banner); my own plan →
  // her Vaccination & Care page with it outlined. ← comes back here, the
  // card outlined.
  function openWork(w: OwnerWork) {
    if (w.kind === 'heat') {
      const h = w.heat
      navigate('/gestation', {
        state: {
          view: 'awaiting',
          heatTask: {
            id: null,
            workId: w.id,
            sowId: h.sowId,
            title: `${t(h.round === 1 ? 'heatRowFirst' : 'heatRowSecond')} · ${h.sowNumber}`,
            dueDate: h.from,
            dueTo: h.to,
            round: h.round,
          },
        },
      })
    } else {
      navigate('/care', { state: { vaxSowId: w.sow.id, highlightRecordId: w.record.id, backToWorkId: w.id } })
    }
  }

  // Back from a task's page: that card outlined and in view.
  useEffect(() => {
    const state = location.state as { highlightId?: string } | null
    if (!state?.highlightId || status !== 'ready') return
    const id = state.highlightId
    navigate(location.pathname, { replace: true, state: null })
    const task = tasks.find((tk) => tk.id === id)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFilter(task?.completed ? 'completed' : 'all')
    setCategoryFilter('all')
    setHighlightedTaskId(id)
  }, [location, navigate, tasks, status])

  // A Heat Check task: Awaiting Check showing only her card, with the task
  // banner — the same flow as a Health check task (and Mobile). Recording
  // her check there completes the task.
  function doHeatCheck(task: Task) {
    navigate('/gestation', {
      state: {
        view: 'awaiting',
        heatTask: { id: task.id, sowId: task.sowId, title: task.title, dueDate: task.dueDate, dueTime: task.dueTime },
      },
    })
  }

  async function handleRecordHeat(input: PregnancyCheckInput) {
    if (!recordingHeatFor) return
    setSavingHeat(true)
    try {
      const saved = await pregnancyCheckApi.record(recordingHeatFor.id, input)
      toast.success(t('heatCheckSaved'), {
        action: {
          label: t('heatUndoShort'),
          onClick: () =>
            void pregnancyCheckApi
              .remove(saved.id)
              .then(() => {
                toast.success(t('heatUndone'))
                void loadData()
              })
              .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotSaveHeatCheck'))),
        },
      })
      const breedingId = recordingHeatFor.id
      setRecordingHeatFor(null)
      // Recording completes her Heat Check task.
      const heat = work.find((w) => w.kind === 'heat' && w.heat.breedingId === breedingId)
      if (heat) doneThenLeave(`work-${heat.id}`, () => void loadData())
      else void loadData()
    } catch (error) {
      toast.error(heatCheckErrorText(error, t, language))
    } finally {
      setSavingHeat(false)
    }
  }

  async function toggleCompletion(task: Task) {
    setBusyId(task.id)
    try {
      const updated = task.completed
        ? await taskApi.reopen(task.id)
        : await taskApi.complete(task.id)
      // Undoing an Owner's completion of a Caretaker-assigned task clears
      // completedByRole, so the task is no longer an Owner task (its
      // assignedTo was never touched by complete/reopen — it was always a
      // Caretaker task underneath). It must leave this list, the same way
      // handleUpdated already drops a task whose assignment changed, rather
      // than being patched in place and incorrectly lingering under Owner
      // Active Tasks.
      const apply = () =>
        setTasks((prev) =>
          isStillOwnerTask(updated)
            ? prev.map((t) => (t.id === task.id ? updated : t))
            : prev.filter((t) => t.id !== task.id),
        )
      if (updated.completed) doneThenLeave(`task-${task.id}`, apply)
      else apply()
      toast.success(updated.completed ? t('taskCompletedMessage') : t('taskMarkedIncomplete'))
    } catch (error) {
      // Ticking a Health Assessment task whose sow can be assessed: assess her.
      if (error instanceof ApiError && error.reason === 'HEALTH_ASSESSMENT_TASK' && task.sowId) {
        doAssessment(task)
        return
      }
      if (error instanceof ApiError && error.reason === 'HEAT_CHECK_TASK') {
        doHeatCheck(task)
        return
      }
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete() {
    if (!deletingId) return
    const id = deletingId
    setBusyId(id)
    try {
      await taskApi.remove(id)
      setTasks((prev) => prev.filter((t) => t.id !== id))
      toast.success(t('taskDeletedShort'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteTask'))
    } finally {
      setBusyId(null)
      setDeletingId(null)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="border-b border-neutral-200 bg-white px-6 pb-6 pt-6">
        {backToCalendar && (
          <button
            type="button"
            data-testid="tasks-back-to-calendar"
            onClick={() => navigate('/calendar', { state: calendarReturnState(backToCalendar) })}
            className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
          >
            <ArrowLeft className="size-4" />
            {t('backToCalendar')}
          </button>
        )}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">{t('navTasks')}</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {t('tasksPagePurpose')} · {t('tasksSubtitle', {
                active: activeTasks.length + activeWork.length,
                completed: completedTasks.length + completedWorkCount,
              })}
            </p>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-4" />
            {t('newTask')}
          </Button>
        </div>

        {/* Status filters — one horizontal row (scrolls sideways when narrow);
            the category dropdown sits full-width below it. Same as Mobile. */}
        <div className="space-y-3">
          <div data-testid="task-status-filters" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
            {(
              [
                { value: 'all', labelKey: 'filterAllTasks' },
                { value: 'due-today', labelKey: 'filterDueToday' },
                { value: 'missing', labelKey: 'filterMissing' },
                { value: 'upcoming', labelKey: 'filterUpcoming' },
                { value: 'completed', labelKey: 'filterCompleted' },
              ] as { value: Filter; labelKey: TranslationKey }[]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
                className={`flex h-9 flex-shrink-0 items-center whitespace-nowrap rounded-xl border px-3.5 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 ${
                  filter === option.value
                    ? 'border-emerald-600 bg-emerald-600 font-semibold text-white'
                    : 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {t(option.labelKey)}
              </button>
            ))}
          </div>
          {/* Category — rounded full-width field: filter icon, label, chevron.
              A chosen category gets a soft emerald border + icon. */}
          <div className="relative">
            <ListFilter
              aria-hidden="true"
              data-testid="task-category-icon"
              className={`pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 ${
                categoryFilter === 'all' ? 'text-neutral-400' : 'text-emerald-600'
              }`}
            />
            <select
              data-testid="task-category-filter"
              aria-label={t('allKinds')}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as WorkKindKey | 'all')}
              className={`h-11 w-full cursor-pointer appearance-none rounded-xl border bg-white pl-10 pr-10 text-sm font-medium text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                categoryFilter === 'all' ? 'border-neutral-200' : 'border-emerald-200'
              }`}
            >
              <option value="all">{t('allKinds')}</option>
              {TASK_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-neutral-500"
            />
          </div>
        </div>
      </div>

      {/* Stat cards (Figma) — each toggles its filter; clicking the active
          one returns to All. Overdue maps to the Missing filter. */}
      <div className="px-6 pb-1 pt-5">
        <TaskStatTiles
          counts={{
            'due-today': activeTasks.filter((t) => isDueToday(t, heatWinOf(t))).length + activeWork.filter((w) => w.state === 'due-today').length,
            overdue: activeTasks.filter((t) => isOverdue(t, heatWinOf(t))).length + activeWork.filter((w) => w.state === 'overdue').length,
            upcoming: activeTasks.filter((t) => isUpcoming(t, heatWinOf(t))).length + activeWork.filter((w) => w.state === 'upcoming').length,
            completed: completedTasks.length + completedWorkCount,
          }}
          // Overdue maps to the Missing filter.
          selected={filter === 'missing' ? 'overdue' : filter === 'all' ? null : filter}
          onSelect={(key) => {
            const value: Filter = key === 'overdue' ? 'missing' : key
            setFilter(filter === value ? 'all' : value)
          }}
          testIdOf={(key) => `task-stat-${key === 'overdue' ? 'missing' : key}`}
        />
      </div>

      <div className="p-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingTasks')}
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

        {status === 'ready' &&
          (listItems.length === 0 ? (
            <div key={`empty-${filter}-${categoryFilter}`} className="anim-page rounded-2xl bg-white py-12 text-center">
              <CheckCircle2 className="mx-auto mb-4 size-16 text-neutral-300" />
              <p className="mb-2 font-semibold text-neutral-900">
                {filter === 'completed'
                  ? t('noCompletedTasks')
                  : filter === 'missing'
                    ? t('noMissingTasks')
                    : filter === 'due-today'
                      ? t('noTasksDueTodayTitle')
                      : filter === 'upcoming'
                        ? t('noUpcomingTasksTitle')
                        : t('noTasksFoundTitle')}
              </p>
              <p className="text-sm text-neutral-500">
                {filter === 'completed'
                  ? t('completedTasksAppearHere')
                  : filter === 'missing'
                    ? t('onTrackMissingTasks')
                    : filter === 'due-today'
                      ? t('noTasksDueTodayHint')
                      : filter === 'upcoming'
                        ? t('noUpcomingTasksHint')
                        : t('createTaskToStart')}
              </p>
            </div>
          ) : (
            <div key={`list-${filter}-${categoryFilter}`} className="anim-page anim-list grid grid-cols-1 gap-3 lg:grid-cols-2">
              {listItems.map(({ task, work: w }) => {
                if (w) {
                  return (
                    <OwnerWorkCard
                      key={w.id}
                      work={w}
                      highlighted={highlightedTaskId === w.id}
                      busy={w.kind === 'plan' && busyId === w.record.id}
                      onTogglePlan={() => w.kind === 'plan' && void togglePlan(w.record)}
                      onEditPlan={() => w.kind === 'plan' && setEditingPlan(w.record)}
                      onDeletePlan={() => w.kind === 'plan' && setDeletingPlan(w.record)}
                      onRecordHeat={() => w.kind === 'heat' && setRecordingHeatFor(w.breeding)}
                      onEditHeat={() => w.kind === 'heat' && setEditingHeat(w)}
                      onRecordDone={w.kind === 'plan' ? () => setRecordingDone(w.record) : undefined}
                      onOpen={() => openWork(w)}
                    />
                  )
                }
                if (!task) return null
                // Figma card states: Overdue (red), Due Today (amber),
                // Upcoming (neutral), Completed (green).
                const heatWin = heatWinOf(task)
                // Her heat check window isn't open yet: nothing to record (same
                // as the Owner's own heat check card) — it says from when.
                const heatNotYet = heatWin !== null && getTodayString() < heatWin.from
                const state = cardStateOf(task, heatWin)
                const stateStyle = CARD_STATE_STYLES[state]
                const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
                const assignee = task.assignedTo
                  ? caretakers.find((c) => c.id === task.assignedTo)
                  : null

                return (
                  <div
                    key={task.id}
                    id={`task-${task.id}`}
                    data-status={state}
                    className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition-all duration-700 ${
                      highlightedTaskId === task.id
                        ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400 ring-offset-2'
                        : stateStyle.card
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCompletion(task)}
                        disabled={busyId === task.id}
                        className="mt-1 flex-shrink-0 disabled:opacity-50"
                      >
                        {task.completed || justDone.includes(`task-${task.id}`) ? (
                          <CheckCircle2 className="size-6 text-emerald-600" />
                        ) : (
                          <Circle className="size-6 text-neutral-300 hover:text-emerald-600" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`font-medium ${
                            task.completed ? 'text-neutral-500 line-through' : 'text-neutral-900'
                          }`}
                        >
                          {task.title}
                        </h3>
                        {task.description && (
                          <p className="mt-1 text-sm text-neutral-600">{task.description}</p>
                        )}
                        {task.completed && task.completionNotes && (
                          <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                            <div className="mb-1 text-xs font-medium text-emerald-900">
                              {t('completionNotesLabel')}
                            </div>
                            <div className="text-sm text-emerald-800">{task.completionNotes}</div>
                          </div>
                        )}
                        {task.completed && (
                          <div className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
                            <User className="size-3" />
                            <span>{completionLine(task)}</span>
                          </div>
                        )}

                        {/* Line 1: kind, sow, who. */}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <KindChip category={task.vaccinationRecord?.category ?? task.category} />
                          {task.vaccinationRecord && <VaxPlanTaskChip plan={task.vaccinationRecord} />}
                          {sow && <SowTag label={sow.tagId} />}
                          {/* "Created by" and "Assigned to" are separate facts:
                              the creator comes from createdByRole/createdByName
                              (resolved server-side from createdBy), never from
                              the assignee — an Owner may reassign a Caretaker's
                              own task. A Caretaker's self-created, still
                              self-assigned task shows only "Created by" (the
                              Owner never assigned it), as before. Legacy tasks
                              with no createdBy were Owner-created. */}
                          {task.createdByRole === 'caretaker' && (
                            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-1 text-xs text-blue-600">
                              {t('createdByBadge', { name: task.createdByName ?? t('caretakerRoleWord') })}
                            </span>
                          )}
                          {assignee &&
                            !(task.createdByRole === 'caretaker' && task.createdByName === assignee.name) && (
                              <span className="flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-1 text-xs text-teal-700">
                                <User className="size-3" />
                                {t('assignedToBadge', { name: assignee.name })}
                              </span>
                            )}
                        </div>
                        {/* Line 2: when — always its own calm line (the
                            status pill beside the title says if it's late). */}
                        <div className="mt-2">
                          <span
                            data-testid="task-due-line"
                            className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500"
                          >
                            {heatWin ? (
                              // Any day in her window; the time is only the reminder.
                              <>
                                <span className="inline-flex items-center gap-1">
                                  <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
                                  <span data-testid="task-heat-window">
                                    {t('workCheckAnyDay', {
                                      from: formatReadableDate(heatWin.from, language).replace(/,? \d{4}$/, ''),
                                      to: formatReadableDate(heatWin.to, language).replace(/,? \d{4}$/, ''),
                                    })}
                                  </span>
                                </span>
                                {task.dueTime && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="size-3.5 flex-shrink-0" aria-hidden="true" />
                                      <span data-testid="task-heat-reminder">
                                        {t('heatTaskReminderLine', {
                                          date: formatReadableDate(task.dueDate, language).replace(/,? \d{4}$/, ''),
                                          time: formatTimeString12h(task.dueTime),
                                        })}
                                      </span>
                                    </span>
                                  </>
                                )}
                              </>
                            ) : (() => {
                              // Readable due date: "Today" / "Tomorrow" for an
                              // active task, else "Oct 2, 2026"; plus a relative
                              // hint for active tasks within a month.
                              const days = daysFromToday(task.dueDate)
                              const active = !task.completed
                              const dateText =
                                active && days === 0
                                  ? t('dueDateToday')
                                  : active && days === 1
                                    ? t('dueDateTomorrow')
                                    : formatReadableDate(task.dueDate, language)
                              const relative = !active
                                ? null
                                : days < 0 && days >= -RELATIVE_DAYS_LIMIT
                                  ? t(days === -1 ? 'dueDaysAgoOne' : 'dueDaysAgoMany', { n: -days })
                                  : days > 1 && days <= RELATIVE_DAYS_LIMIT
                                    ? t('dueInDaysMany', { n: days })
                                    : null
                              return (
                                <>
                                  <span className="inline-flex items-center gap-1">
                                    <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
                                    <span data-testid="task-due-date">{dateText}</span>
                                  </span>
                                  {task.dueTime && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="size-3.5 flex-shrink-0" aria-hidden="true" />
                                        <span data-testid="task-due-time">
                                          {formatTimeString12h(task.dueTime)}
                                        </span>
                                      </span>
                                    </>
                                  )}
                                  {relative && (
                                    <span data-testid="task-due-relative" className="opacity-80">
                                      ({relative})
                                    </span>
                                  )}
                                </>
                              )
                            })()}
                          </span>
                        </div>

                        {/* Line 3: a short note, only when needed. */}
                        {!task.completed && heatWin && heatNotYet && (
                          <p data-testid={`task-heat-from-${task.id}`} className="mt-1.5 text-xs text-neutral-500">
                            {t('heatCalRecordFrom', {
                              date: formatReadableDate(heatWin.from, language).replace(/,? \d{4}$/, ''),
                            })}
                          </p>
                        )}
                        {!task.completed && isHeatCheckTask(task) && task.sowId &&
                          !(stageOf(task.sowId) === 'awaiting' || stageOf(task.sowId) === null) && (
                            <p data-testid={`task-not-needed-${task.id}`} className="mt-2 text-xs font-medium text-neutral-500">
                              {t('taskNotNeeded')}
                            </p>
                          )}
                      </div>

                      <div className="flex flex-shrink-0 items-start gap-1">
                        <StatusPill status={state} />
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            title={t('editTaskTitle')}
                            className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
                          >
                            <Edit className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingId(task.id)}
                          title={t('deleteTaskTitle')}
                          className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                    {/* Footer: the one thing to do, on its own line — a
                        health check / heat check, else Mark Done (same as
                        the circle, e.g. a Farm Task). */}
                    {!task.completed && (
                      <div className="mt-auto pl-9">
                        <CardFooter
                          action={
                            isHealthAssessmentTask(task) && task.sowId ? (
                              <FooterButton
                                testId={`task-do-assessment-${task.id}`}
                                onClick={() => doAssessment(task)}
                                icon={<HealthIcon className="size-3.5" />}
                              >
                                {t('doAssessmentButton')}
                              </FooterButton>
                            ) : isHeatCheckTask(task) &&
                              task.sowId &&
                              (stageOf(task.sowId) === 'awaiting' || stageOf(task.sowId) === null) ? (
                              <FooterButton
                                testId={`task-do-heat-check-${task.id}`}
                                onClick={() => doHeatCheck(task)}
                                disabled={heatNotYet}
                                icon={<ClipboardCheck className="size-3.5" />}
                              >
                                {t('doHeatCheckButton')}
                              </FooterButton>
                            ) : (
                              <FooterButton
                                testId={`task-mark-done-${task.id}`}
                                onClick={() => toggleCompletion(task)}
                                disabled={busyId === task.id}
                                icon={<CheckCircle2 className="size-3.5" />}
                              >
                                {t('markDone')}
                              </FooterButton>
                            )
                          }
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
      </div>

      {showCreate && (
        <CreateTaskModal
          sows={sows}
          caretakers={caretakers}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          sows={sows}
          caretakers={caretakers}
          onClose={() => setEditingTask(null)}
          onUpdated={handleUpdated}
        />
      )}

      {weaningFor && (() => {
        const breeding = breedings.find((b) => b.id === weaningFor.breedingId)
        if (!breeding?.farrowingDate) return null
        return (
          <LitterEndWindow
            breeding={breeding}
            sowTag={sows.find((s) => s.id === weaningFor.sowId)?.tagId ?? breeding.sowNumber}
            busy={false}
            onClose={() => setWeaningFor(null)}
            onSave={saveWeaning}
          />
        )
      })()}
      {recordingDone && (
        <RecordDoneModal
          record={recordingDone}
          busy={busyId === recordingDone.id}
          onClose={() => setRecordingDone(null)}
          onSave={(d) => void recordDone(d)}
        />
      )}
      {deletingId && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteThisTaskTitle')}
          message={t('deleteTaskWarning')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busyId === deletingId}
          onCancel={() => setDeletingId(null)}
          onConfirm={handleDelete}
        />
      )}
      {editingPlan && (
        <AddEditVaxRecordModal
          mode="edit"
          record={editingPlan}
          cycleAnchor={planRefDate(editingPlan, breedings) ?? undefined}
          owner={{
            sowLabel: sows.find((s) => s.id === editingPlan.sowId)?.tagId ?? '—',
            caretakers,
          }}
          onClose={() => setEditingPlan(null)}
          onSaved={(updated) => {
            setPlans((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
            setEditingPlan(null)
            // Given to her caretaker: it leaves my list.
            void loadWork()
            flash(`#work-plan-${updated.id}`, t('flashUpdated'))
          }}
        />
      )}

      {editingHeat && (
        <HeatWorkEditModal
          work={editingHeat}
          caretakers={caretakers}
          onClose={() => setEditingHeat(null)}
          onGiven={() => void loadWork()}
        />
      )}

      {deletingPlan && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteRecordConfirmTitle')}
          message={t('deleteRecordConfirmMessage')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          confirmTestId="work-delete-confirm"
          busy={busyId === deletingPlan.id}
          onCancel={() => setDeletingPlan(null)}
          onConfirm={() => void deletePlan()}
        />
      )}

      {recordingHeatFor && (
        <HeatCheckModal
          open
          onClose={() => setRecordingHeatFor(null)}
          sowNumber={recordingHeatFor.sowNumber}
          breedingDate={recordingHeatFor.breedingDate}
          checks={attemptChecks(checks, recordingHeatFor.id, recordingHeatFor.breedingDate)}
          saving={savingHeat}
          onSave={(input) => void handleRecordHeat(input)}
        />
      )}
    </div>
  )
}
