import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit,
  Filter,
  Lightbulb,
  PiggyBank,
  RotateCcw,
  Trash2,
  UserPlus,
  X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { SowStageChip } from '../../components/sows/SowStageChip'
import { sowApi } from '../../lib/api/sows'
import { breedingApi } from '../../lib/api/breedings'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { formatDate, formatReadableDate, formatTimeString12h, getManilaNow, getTodayString, parseISODate, toISODate } from '../../lib/dates'
import type { BackToCalendar } from '../../lib/backToCalendar'
import {
  CALENDAR_FILTER_TABS,
  workKindOf,
  categoryConfig,
  taskStatus,
  type CalendarFilterKey,
} from '../../lib/taskCategories'
import {
  completableFromOf,
  computeGestationInfo,
  computePigletAgeInfo,
  daysBetween,
  farrowingDayPlanOf,
  vaxRecordStatus,
  vaxStatusLabel,
  isMissedBeforeFarrowing,
  waitsForFarrowingDay,
  sowLifecycleOf,
  sowStageOf,
  timingLabelOf,
  PIGLET_COLS,
  SOW_COLS,
  isLockedPlan,
} from '../../lib/vaccinationTimeline'
import { AddEditVaxRecordModal } from '../../components/sowCondition/vaccination/AddEditVaxRecordModal'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Breeding, Caretaker, Sow, Task, VaccinationRecord } from '../../lib/types'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import { heatTaskOpenUntil, heatTaskWindow, heatWindowEntries, type HeatWindowEntry } from '../../lib/heatCalendar'
import {
  addDays,
  attemptChecks,
  dayOf as checkDayOf,
  heatCheckErrorText,
  sawHeatOf,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { AssignHeatCheckModal } from '../../components/gestation/AssignHeatCheckModal'
import { HeatCheckModal } from '../../components/gestation/HeatCheckModal'
import { CalendarDetail, DetailList, DetailRow, OpenInLink, StatusChip } from '../../components/calendar/CalendarDetail'
import { calBtn } from '../../lib/calendarButtons'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { planWritable } from '../../lib/ownerWork'
import { HealthIcon } from '../../components/icons/HealthIcon'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

const MONTH_PICKER_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const YEAR_WINDOW_SIZE = 5

function pickerButtonClasses(active: boolean): string {
  return active
    ? 'bg-emerald-600 text-white border-emerald-600'
    : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
}

interface CalEvent {
  id: string
  type: 'farrowing' | 'task' | 'vaccination' | 'heat'
  date: string
  primary: string
  secondary: string
  category: string
  sourceId: string
  sowId?: string | null
  /** The assigned caretaker's display name, when the task has one. */
  assignedToName?: string | null
  /** `HH:mm` due time — tasks only, null/omitted when farrowing or no time set. */
  time?: string | null
  /** Tasks and vaccination records only — a completed one still becomes an
   *  event (see getEventsForDate's own comment for why) and needs this to
   *  render its muted "Completed" state instead of Upcoming/Overdue. Always
   *  false for farrowing events, which are never completed-but-shown this
   *  way. */
  completed?: boolean
  /** A heat check window (type 'heat'). */
  heat?: HeatWindowEntry
  /** Expected farrowing of a breeding not yet confirmed (shown faded). */
  tentative?: boolean
  /** A late Heat Check task whose window is still open: its last day (a
   *  short readable date) — shown "Still time until …" in amber, not Overdue. */
  heatOpenUntil?: string | null
}

/** Expected farrowing shows for a breeding that hasn't farrowed — never for
 *  one marked unsuccessful (she won't farrow from it). */
const showsFarrowing = (b: Breeding) => !b.completed && b.pregnancyStatus !== 'unsuccessful'

function buildGrid(year: number, month: number): { date: Date; isCurrentMonth: boolean }[] {
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startDow = firstDay.getDay()
  const daysInMonth = lastDay.getDate()
  const prevLast = new Date(year, month, 0).getDate()
  const cells: { date: Date; isCurrentMonth: boolean }[] = []

  for (let i = startDow - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month - 1, prevLast - i), isCurrentMonth: false })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), isCurrentMonth: true })
  }
  const rem = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7)
  for (let d = 1; d <= rem; d++) {
    cells.push({ date: new Date(year, month + 1, d), isCurrentMonth: false })
  }
  return cells
}

// Figma Make `Calendar` page: a monthly grid + an "Upcoming Events" sidebar,
// both built from live breedings (farrowing-due events) and tasks (due-date
// events) — no separate calendar-events collection.
export function CalendarPage() {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  // Back from a page opened here ("Open in …"): that month, that day open.
  const openDate = (useLocation().state as { openDate?: string } | null)?.openDate ?? null
  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [vaccinationRecords, setVaccinationRecords] = useState<VaccinationRecord[]>([])
  const [pregnancyChecks, setPregnancyChecks] = useState<PregnancyCheck[]>([])
  const [assigningHeat, setAssigningHeat] = useState<Breeding | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [currentDate, setCurrentDate] = useState(() => (openDate ? parseISODate(openDate) : getManilaNow()))
  const [activeFilter, setActiveFilter] = useState<CalendarFilterKey>('all')
  // Everyone's / only mine / only the caretakers' items.
  const [whoFilter, setWhoFilter] = useState<'all' | 'mine' | 'caretakers'>('all')
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(null)
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(openDate)
  const [showAllSidebar, setShowAllSidebar] = useState(false)
  // Done work on the grid only when asked (most days had "n done").
  const [showDone, setShowDone] = useState(false)
  // The counts beside the month: Upcoming Events shows only those.
  const [quick, setQuick] = useState<'overdue' | 'today' | 'week' | null>(null)
  const [showSidebarFilter, setShowSidebarFilter] = useState(false)
  const [showMonthPicker, setShowMonthPicker] = useState(false)
  const [yearWindowStart, setYearWindowStart] = useState(() => getManilaNow().getFullYear() - 2)
  const [editingCalTaskId, setEditingCalTaskId] = useState<string | null>(null)
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)
  const [editingVaxRecordId, setEditingVaxRecordId] = useState<string | null>(null)
  const [deletingVaxId, setDeletingVaxId] = useState<string | null>(null)
  const [busyVaxId, setBusyVaxId] = useState<string | null>(null)
  // "Record heat check" from the calendar: for THIS sow, right here (not
  // the whole Awaiting list).
  const [recordingHeatFor, setRecordingHeatFor] = useState<Breeding | null>(null)
  const [savingHeat, setSavingHeat] = useState(false)
  const [busy, setBusy] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const monthPickerRef = useRef<HTMLDivElement>(null)
  // The calendar fills the screen below it — no scrolling down: its height,
  // and how tall the weeks come out (how many items fit in a day).
  const calCardRef = useRef<HTMLDivElement>(null)
  const calGridRef = useRef<HTMLDivElement>(null)
  const [calCardHeight, setCalCardHeight] = useState<number | null>(null)
  const [gridHeight, setGridHeight] = useState(600)
  useEffect(() => {
    const fit = () => {
      const card = calCardRef.current
      if (card) {
        const top = card.getBoundingClientRect().top + window.scrollY
        // A little room under it; never smaller than a readable month.
        setCalCardHeight(Math.max(window.innerHeight - top - 16, 480))
      }
      if (calGridRef.current) setGridHeight(calGridRef.current.clientHeight || 600)
    }
    fit()
    window.addEventListener('resize', fit)
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    if (watch && calGridRef.current) watch.observe(calGridRef.current)
    return () => {
      window.removeEventListener('resize', fit)
      watch?.disconnect()
    }
  }, [status])

  const loadData = useCallback(async (quiet = false) => {
    try {
      // `taskApi.list()` (`GET /api/tasks`) deliberately excludes every
      // active caretaker-assigned task — that's the Owner Tasks page's own
      // scoping. The Calendar must show those too (assigned tasks stay
      // visible to the Owner, clearly marked), so they're merged in here
      // from `listCaretakerManagement()` (`GET /api/tasks/caretaker-management`).
      // The two lists are exact complements server-side — they never
      // overlap, so no dedup is needed.
      const [sowList, breedingList, ownTasks, caretakerTasks, caretakerList, vaccinationList, checkList] = await Promise.all([
        sowApi.list(),
        breedingApi.list(),
        taskApi.list(),
        taskApi.listCaretakerManagement(),
        caretakerApi.list(),
        vaccinationRecordApi.list(),
        // Heat check windows — the calendar still works without them.
        pregnancyCheckApi.list().catch(() => [] as PregnancyCheck[]),
      ])
      setPregnancyChecks(checkList)
      setSows(sowList)
      setBreedings(breedingList)
      setTasks([...ownTasks, ...caretakerTasks])
      setCaretakers(caretakerList)
      setVaccinationRecords(vaccinationList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadCalendarData'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  // Her heat check already has "No heat": the button says "Saw heat?".
  const recordLabel = (b: Breeding) =>
    sawHeatOf(b.breedingDate, attemptChecks(pregnancyChecks, b.id, b.breedingDate), getTodayString())
      ? t('sawHeatButton')
      : t('recordHeatCheck')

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
      setRecordingHeatFor(null)
      // Her check shows done, and her Heat Check task (if any) is done too.
      void loadData()
    } catch (error) {
      toast.error(heatCheckErrorText(error, t, language))
    } finally {
      setSavingHeat(false)
    }
  }

  /** Her breeding waiting for its pregnancy check (for a heat check task). */
  const pendingBreedingOf = (sowId: string | null | undefined) =>
    breedings.find((b) => b.sowId === sowId && !b.completed && b.pregnancyStatus === 'pending') ?? null

  useEffect(() => {
    if (!showSidebarFilter) return
    function handler(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setShowSidebarFilter(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showSidebarFilter])

  useEffect(() => {
    if (!showMonthPicker) return
    function handler(event: MouseEvent) {
      if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
        setShowMonthPicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showMonthPicker])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const todayStr = useMemo(() => toISODate(getManilaNow()), [])
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const cells = useMemo(() => buildGrid(year, month), [year, month])

  function navigateMonth(dir: 'prev' | 'next') {
    setCurrentDate(new Date(year, month + (dir === 'next' ? 1 : -1), 1))
  }
  function goToToday() {
    setCurrentDate(getManilaNow())
  }
  function selectMonth(pickedMonth: number) {
    setCurrentDate(new Date(year, pickedMonth, 1))
    setShowMonthPicker(false)
  }
  function selectYear(pickedYear: number) {
    setCurrentDate(new Date(pickedYear, month, 1))
    setShowMonthPicker(false)
  }
  function toggleMonthPicker() {
    if (!showMonthPicker) setYearWindowStart(year - 2)
    setShowMonthPicker((v) => !v)
  }
  function shiftYearWindow(dir: 'prev' | 'next') {
    setYearWindowStart((s) => s + (dir === 'next' ? YEAR_WINDOW_SIZE : -YEAR_WINDOW_SIZE))
  }

  const pickerYears = useMemo(
    () => Array.from({ length: YEAR_WINDOW_SIZE }, (_, i) => yearWindowStart + i),
    [yearWindowStart],
  )

  const breedingToEvent = useCallback(
    (b: Breeding): CalEvent => {
      // A Farrowing Day plan rides along with the expected-farrowing event
      // ("on farrowing day") until she farrows and it gets the actual date.
      const plan = farrowingDayPlanOf(vaccinationRecords, b.id)
      // Not confirmed yet: the date counts only if she is pregnant.
      const tentative = (b.pregnancyStatus ?? 'pending') === 'pending'
      const title = tentative ? t('expectedFarrowingIfPregnant') : t('expectedFarrowingTitle')
      return {
        tentative,
        id: `f-${b.id}`,
        type: 'farrowing',
        date: b.expectedFarrowingDate,
        primary: b.sowNumber,
        secondary:
          plan.length > 0
            ? `${title} · ${plan.map((r) => r.name).join(', ')}`
            : title,
        category: 'expected-farrowing',
        sourceId: b.id,
      }
    },
    [t, vaccinationRecords],
  )

  const taskToEvent = useCallback(
    (task: Task): CalEvent => {
      const relatedSow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
      const assignee = task.assignedTo ? caretakers.find((c) => c.id === task.assignedTo) : null
      return {
        id: `t-${task.id}`,
        type: 'task',
        date: task.dueDate,
        primary: relatedSow ? relatedSow.tagId : task.title,
        secondary: relatedSow ? task.title : t(categoryConfig(task.category).labelKey),
        category: task.category || 'general',
        sourceId: task.id,
        sowId: task.sowId,
        assignedToName: assignee?.name ?? null,
        time: task.dueTime || null,
        completed: task.completed,
        heatOpenUntil: (() => {
          const until = isHeatCheckTask(task)
            ? heatTaskOpenUntil(task, breedings, pregnancyChecks, toISODate(getManilaNow()))
            : null
          return until ? formatReadableDate(until, language).replace(/,? \d{4}$/, '') : null
        })(),
      }
    },
    [sows, caretakers, t, breedings, pregnancyChecks, language],
  )

  // Only an actual saved vaccination_records row ever reaches this — a
  // Recommended Schedule suggestion is never written to the database until
  // the user applies it (see VaccinationTab.tsx), so there is nothing to
  // exclude here beyond the two checks below. The event's date is always
  // `scheduledDate`, never `completedDate`, even once completed — an
  // ad-hoc/completed-without-a-schedule record has no `scheduledDate` at
  // all and so has no date to place it on, and is excluded entirely.
  const vaxRecordToEvent = useCallback(
    (record: VaccinationRecord): CalEvent | null => {
      if (!record.scheduledDate) return null
      // Not needed any more (pregnancy lost, sow died…): history only.
      if (!record.completed && record.notNeededReason) return null
      // A before-farrowing plan she never reached (she has farrowed) is
      // "Missed", not a task — keep it off the calendar.
      if (isMissedBeforeFarrowing(record, breedings.find((b) => b.id === record.breedingId))) return null
      // Open care that can't be done any more (its cycle ended) is history —
      // on Vaccination & Care, not the calendar (same as Tasks).
      const cycle = breedings.find((b) => b.id === record.breedingId)
      if (!record.completed && cycle?.completed && !planWritable(record, breedings, todayStr)) return null
      // Dated from her actual farrowing day — no fixed day until she farrows.
      if (waitsForFarrowingDay(record, cycle)) return null
      const relatedSow = sows.find((s) => s.id === record.sowId) ?? null
      const sowLabel = relatedSow?.tagId ?? record.sowId
      return {
        id: `v-${record.id}`,
        type: 'vaccination',
        date: record.scheduledDate,
        primary: record.type === 'piglet' ? `${sowLabel} · ${t('vaxPigletViewLabel')}` : sowLabel,
        secondary: record.name,
        category: record.category,
        sourceId: record.id,
        sowId: record.sowId,
        completed: record.completed,
        // Handed to a caretaker as a task: one entry, the plan, says so.
        assignedToName: record.task?.assigneeName ?? null,
      }
    },
    [sows, breedings, t, todayStr],
  )

  // A task made for a plan is shown once — as its plan (Vaccine /
  // Medication / Practice, under that tab), not again as a task.
  const calendarTasks = useMemo(() => {
    const shownPlans = new Set(vaccinationRecords.filter((r) => vaxRecordToEvent(r) !== null).map((r) => r.id))
    return tasks.filter((task) => !(task.vaccinationRecordId && shownPlans.has(task.vaccinationRecordId)))
  }, [tasks, vaccinationRecords, vaxRecordToEvent])

  // Heat check windows (Day 18–24 / 38–45) — the same rules as the
  // Gestation card. A check with an open Heat Check task is that task, drawn
  // over the same days (any day in the window does it); her other check
  // still shows as usual.
  const heatEvents = useMemo((): CalEvent[] => {
    const today = toISODate(getManilaNow())
    const openHeatTasks = tasks.filter((x) => isHeatCheckTask(x) && !x.completed && x.sowId)
    const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
    return heatWindowEntries(breedings, pregnancyChecks, new Set(), today).map((h) => {
      const round = t(h.round === 1 ? 'heatRowFirst' : 'heatRowSecond')
      const range = { round, from: short(h.from), to: short(h.to) }
      const task =
        h.state === 'upcoming' || h.state === 'due'
          ? openHeatTasks.find(
              (x) => x.sowId === h.sowId && heatTaskWindow(x, breedings, pregnancyChecks, today)?.round === h.round,
            )
          : undefined
      // Its task: opens as the task (Edit / Do heat check), drawn as the window.
      if (task) return { ...taskToEvent(task), id: h.id, date: h.date, secondary: t('heatCalWindow', range), heat: h }
      return {
        id: h.id,
        type: 'heat' as const,
        date: h.date,
        primary: h.sowNumber,
        secondary:
          h.state === 'done' && h.doneKey
            ? `${round} · ${t(h.doneKey, { day: h.doneDay ?? 0 })}`
            : t(h.state === 'missed' ? 'heatCalMissed' : 'heatCalWindow', range),
        category: 'heat-check',
        sourceId: h.breedingId,
        sowId: h.sowId,
        // Nobody has this check yet (a Heat Check task would replace it).
        assignedToName: null,
        completed: h.state === 'done',
        heat: h,
      }
    })
  }, [breedings, pregnancyChecks, tasks, language, t, taskToEvent])

  // Heat Check tasks drawn as their window above — not again on their due day.
  const heatBarTaskIds = useMemo(
    () => new Set(heatEvents.filter((e) => e.type === 'task').map((e) => e.sourceId)),
    [heatEvents],
  )

  // "expected-farrowing" shows only breeding events; any task-category (or
  // vaccination-category) tab shows only matching events; "all" shows
  // everything.
  const matchesFilter = useCallback(
    (event: CalEvent) => {
      // A caretaker's item names them (`assignedToName`); the rest are yours.
      if (whoFilter === 'mine' && event.assignedToName) return false
      if (whoFilter === 'caretakers' && !event.assignedToName) return false
      if (activeFilter === 'all') return true
      if (activeFilter === 'expected-farrowing') return event.type === 'farrowing'
      if (event.type === 'farrowing') return false
      // Vaccine / Medication / Practice plans are one kind here (Care), and
      // General, Cleaning and the old kinds are Farm tasks.
      return workKindOf(event.category) === activeFilter
    },
    [activeFilter, whoFilter],
  )

  // Tasks and vaccination records are NOT filtered by completed here
  // (unlike breedings, and unlike allEvents below) — a completed one must
  // stay visible in the Selected Day panel, just rendered muted (see
  // CalendarEventCard), not vanish the moment it's done.
  const getEventsForDate = useCallback(
    (dateStr: string): CalEvent[] => {
      const events: CalEvent[] = []
      breedings.forEach((b) => {
        if (showsFarrowing(b) && b.expectedFarrowingDate === dateStr) events.push(breedingToEvent(b))
      })
      calendarTasks.forEach((t) => {
        if (t.dueDate === dateStr && !heatBarTaskIds.has(t.id)) events.push(taskToEvent(t))
      })
      vaccinationRecords.forEach((r) => {
        const event = vaxRecordToEvent(r)
        if (event && event.date === dateStr) events.push(event)
      })
      heatEvents.forEach((e) => {
        const open = e.heat && (e.heat.state === 'upcoming' || e.heat.state === 'due')
        if (open ? dateStr >= e.heat!.from && dateStr <= e.heat!.to : e.date === dateStr) events.push(e)
      })
      // Completed items sink to the bottom, below anything still open —
      // a stable sort, so same-status events keep their original order.
      return events
        .filter(matchesFilter)
        .sort((a, b) => Number(a.completed ?? false) - Number(b.completed ?? false))
    },
    [breedings, calendarTasks, vaccinationRecords, heatEvents, heatBarTaskIds, breedingToEvent, taskToEvent, vaxRecordToEvent, matchesFilter],
  )

  const allEvents = useMemo(() => {
    const events: CalEvent[] = []
    breedings.forEach((b) => {
      if (showsFarrowing(b)) events.push(breedingToEvent(b))
    })
    calendarTasks.forEach((t) => {
      if (!t.completed && !heatBarTaskIds.has(t.id)) events.push(taskToEvent(t))
    })
    // Completed vaccination records are excluded here too, matching the
    // task convention — they stay visible on their own day (above), just
    // not in the Upcoming/All Events list once resolved.
    vaccinationRecords.forEach((r) => {
      if (r.completed) return
      const event = vaxRecordToEvent(r)
      if (event) events.push(event)
    })
    // Open heat check windows (not the recorded ones).
    heatEvents.forEach((e) => {
      if (!e.completed) events.push(e)
    })
    return events.filter(matchesFilter).sort((a, b) => a.date.localeCompare(b.date))
  }, [breedings, calendarTasks, vaccinationRecords, heatEvents, heatBarTaskIds, breedingToEvent, taskToEvent, vaxRecordToEvent, matchesFilter])

  // Open heat check windows as bars over their days — per week row of the
  // grid, in a fixed order so each bar keeps its line across the week.
  const weekBars = useMemo(() => {
    const open = heatEvents.filter(
      (e) => e.heat && (e.heat.state === 'upcoming' || e.heat.state === 'due') && matchesFilter(e),
    )
    const rows: CalEvent[][] = []
    for (let r = 0; r * 7 < cells.length; r++) {
      const start = toISODate(cells[r * 7].date)
      const end = toISODate(cells[Math.min(r * 7 + 6, cells.length - 1)].date)
      rows.push(
        open
          .filter((e) => e.heat!.from <= end && e.heat!.to >= start)
          .sort((a, b) => a.heat!.from.localeCompare(b.heat!.from) || a.primary.localeCompare(b.primary)),
      )
    }
    return rows
  }, [heatEvents, cells, matchesFilter])

  // Upcoming Events: everything past its day in one Overdue group first
  // (an open heat check window isn't overdue — it's today's), then by day.
  const weekEnd = addDays(todayStr, 7)
  const sidebarKeyOf = useCallback(
    (e: CalEvent): string => {
      if (e.date >= todayStr) return e.date
      const stillOpen = Boolean(e.heat && e.heat.to >= todayStr) || Boolean(e.heatOpenUntil)
      return stillOpen ? todayStr : 'overdue'
    },
    [todayStr],
  )
  const quickCounts = useMemo(() => {
    const counts = { overdue: 0, today: 0, week: 0 }
    for (const e of allEvents) {
      const key = sidebarKeyOf(e)
      if (key === 'overdue') counts.overdue++
      else if (key === todayStr) counts.today++
      else if (key <= weekEnd) counts.week++
    }
    return counts
  }, [allEvents, sidebarKeyOf, todayStr, weekEnd])
  const groupedSidebar = useMemo(() => {
    const groups: Record<string, CalEvent[]> = {}
    allEvents.forEach((e) => {
      const key = sidebarKeyOf(e)
      if (quick === 'overdue' && key !== 'overdue') return
      if (quick === 'today' && key !== todayStr) return
      if (quick === 'week' && (key === 'overdue' || key <= todayStr || key > weekEnd)) return
      ;(groups[key] ??= []).push(e)
    })
    return groups
  }, [allEvents, sidebarKeyOf, quick, todayStr, weekEnd])

  const sortedSidebarDates = Object.keys(groupedSidebar).sort((a, b) =>
    a === 'overdue' ? -1 : b === 'overdue' ? 1 : a.localeCompare(b),
  )
  const visibleSidebarDates = showAllSidebar ? sortedSidebarDates : sortedSidebarDates.slice(0, 5)

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })

  const formatSidebarDate = (dateStr: string) =>
    new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })

  const selBreeding =
    selectedEvent?.type === 'farrowing'
      ? (breedings.find((b) => b.id === selectedEvent.sourceId) ?? null)
      : null
  const selHeat = selectedEvent?.type === 'heat' ? (selectedEvent.heat ?? null) : null
  const selHeatBreeding = selHeat ? (breedings.find((b) => b.id === selHeat.breedingId) ?? null) : null
  const selHeatCheck = selHeat?.state === 'done'
    ? (pregnancyChecks
        .filter((c) => c.breedingId === selHeat.breedingId && c.day === selHeat.doneDay)
        .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
        .pop() ?? null)
    : null
  const selTask =
    selectedEvent?.type === 'task' ? (tasks.find((t) => t.id === selectedEvent.sourceId) ?? null) : null
  const selSow = selTask?.sowId ? (sows.find((s) => s.id === selTask.sowId) ?? null) : null
  const selBreedingSow = selBreeding ? (sows.find((s) => s.id === selBreeding.sowId) ?? null) : null
  const selVaxRecord =
    selectedEvent?.type === 'vaccination'
      ? (vaccinationRecords.find((r) => r.id === selectedEvent.sourceId) ?? null)
      : null
  const selVaxSow = selVaxRecord ? (sows.find((s) => s.id === selVaxRecord.sowId) ?? null) : null
  // The record's own cycle/litter — already loaded for the Farrowing events,
  // so no new fetch. Omitted entirely (no gestation/timing section at all)
  // for a no-cycle sow record, which has no breedingId to resolve.
  const selVaxBreeding = selVaxRecord?.breedingId
    ? (breedings.find((b) => b.id === selVaxRecord.breedingId) ?? null)
    : null
  // Same calculation VaccinationTab's own Gestation Summary panel uses —
  // `isHistory` (2nd arg) is what makes it switch from "today-relative day/
  // week/phase" to the completed-cycle shape (daysToFarrowing: null,
  // phase: 'completed'), so a past cycle is never shown as if still active.
  const selVaxGestation =
    selVaxBreeding && selVaxRecord?.type === 'sow'
      ? computeGestationInfo(selVaxBreeding, selVaxBreeding.completed, todayStr)
      : null
  // Same lifecycle rules as the Vaccination tab and the server: only the
  // sow's current gestation / lactation cycle can be changed; Mark Done waits
  // for the record's timing window to open.
  const vaxRefDateOf = (record: VaccinationRecord | null) => {
    const b = record?.breedingId ? breedings.find((x) => x.id === record.breedingId) : null
    return b ? (b.completed && b.farrowingDate ? b.farrowingDate : b.expectedFarrowingDate) : null
  }
  const selVaxLifecycle = selVaxRecord
    ? sowLifecycleOf(breedings.filter((b) => b.sowId === selVaxRecord.sowId), todayStr)
    : null
  const selVaxWritable =
    !!selVaxRecord &&
    !!selVaxLifecycle &&
    (selVaxLifecycle.status === 'lactating' ||
      (selVaxLifecycle.status === 'gestation' && selVaxRecord.type === 'sow')) &&
    selVaxLifecycle.breeding?.id === selVaxRecord.breedingId
  const selVaxCompletableFrom = selVaxRecord ? completableFromOf(selVaxRecord, vaxRefDateOf(selVaxRecord)) : null
  const selVaxNotYetCompletable = !!selVaxCompletableFrom && selVaxCompletableFrom > todayStr
  const selVaxPigletAge =
    selVaxBreeding?.farrowingDate && selVaxRecord?.type === 'piglet'
      ? computePigletAgeInfo(selVaxBreeding.farrowingDate, todayStr)
      : null
  const selVaxTimingLabel =
    selVaxRecord?.timingKey
      ? timingLabelOf(selVaxRecord.type === 'piglet' ? PIGLET_COLS : SOW_COLS, selVaxRecord.timingKey)
      : null
  const editingVaxRecord = editingVaxRecordId
    ? (vaccinationRecords.find((r) => r.id === editingVaxRecordId) ?? null)
    : null
  const editingCalTask = editingCalTaskId ? (tasks.find((t) => t.id === editingCalTaskId) ?? null) : null
  // Resolved for the Task Details modal — when set, the Owner is viewing a
  // task assigned to a Caretaker, so an "Assigned To" block is shown and the
  // Owner never mistakes it for their own task. The Owner can still Mark Done
  // (same as Caretaker → View Details): the assignment is kept server-side
  // and the Owner is recorded separately as the completer ("Completed By"),
  // and the Caretaker is notified (taskCompletedByOwner).
  const selAssignedCaretakerName = selTask?.assignedTo
    ? (caretakers.find((c) => c.id === selTask.assignedTo)?.name ?? null)
    : null
  // A Caretaker's own task that is still assigned to them shows only
  // "Created By" — "Assigned To" would just repeat the same person. Shown
  // again once the assignee differs (e.g. the Owner reassigned it). Same
  // name comparison TasksPage uses for its badges.
  const selShowAssignedTo =
    Boolean(selAssignedCaretakerName) &&
    !(selTask?.createdByRole === 'caretaker' && selTask.createdByName === selAssignedCaretakerName)

  // A Health Assessment task is done by assessing its sow — any active sow
  // can be assessed, at any stage (the server allows ticking it only once
  // she's archived).
  const selNeedsAssessment = Boolean(selTask && isHealthAssessmentTask(selTask))
  // A Heat Check task is done by recording the check — while her pregnancy
  // check is still open; once decided it can be closed.
  const selHeatCheckOpen = Boolean(
    selTask &&
      isHeatCheckTask(selTask) &&
      breedings.some(
        (b) => b.sowId === selTask.sowId && !b.completed && b.pregnancyStatus === 'pending',
      ),
  )

  async function handleMarkTaskDone() {
    if (!selTask) return
    setBusy(true)
    try {
      const updated = await taskApi.complete(selTask.id)
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      toast.success(t('taskMarkedDone'))
      setSelectedEvent(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskCalendar'))
    } finally {
      setBusy(false)
    }
  }

  // Mirrors Caretaker Details' own Undo (`completedByRole === 'owner'`) gate —
  // the backend's canReopenTask only allows the person who completed a task
  // to undo it. On this Owner-only app, completedByRole === 'owner' is
  // exactly that (the farm has exactly one owner), so this button is only
  // ever rendered when the call is guaranteed to succeed, never for a task a
  // Caretaker completed (their own My Tasks screen is the only place that
  // can undo those). Reuses taskApi.reopen() — same endpoint TasksPage.tsx
  // uses — updates the same row in place, no new task created.
  async function handleUndoTaskCompletion() {
    if (!selTask) return
    setBusy(true)
    try {
      const updated = await taskApi.reopen(selTask.id)
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      toast.success(t('taskMarkedIncomplete'))
      setSelectedEvent(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskCalendar'))
    } finally {
      setBusy(false)
    }
  }

  function handleTaskUpdated(updated: Task) {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
    setEditingCalTaskId(null)
  }

  function handleFarrowingSaved(updated: Breeding) {
    setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
    setFarrowingFor(null)
    setSelectedEvent(null)
    // The farrowing dated this cycle's farrowing-day / after-farrowing plan
    // (and may have ticked some off) — refresh so they land on real dates.
    void vaccinationRecordApi
      .list()
      .then(setVaccinationRecords)
      .catch(() => {})
  }

  // Mark Done / Undo update local state only (no full reload), same pattern
  // as handleMarkTaskDone/handleUndoTaskCompletion above — and deliberately
  // do NOT close the detail modal (unlike those two): the modal stays open
  // and re-renders from the updated record, showing the new Completed/
  // Planned state in place. `.complete()` is called with no extra details,
  // so the backend applies its own existing defaults (completedBy = the
  // authenticated caller, completedDate = today) — the exact same
  // unrestricted one-click behavior VaxRecordCard's own Mark Done button
  // already has.
  async function handleCompleteVaxRecord() {
    if (!selVaxRecord) return
    setBusyVaxId(selVaxRecord.id)
    try {
      const updated = await vaccinationRecordApi.complete(selVaxRecord.id)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t('recordMarkedDone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyVaxId(null)
    }
  }

  async function handleUndoVaxRecord() {
    if (!selVaxRecord) return
    setBusyVaxId(selVaxRecord.id)
    try {
      const updated = await vaccinationRecordApi.undo(selVaxRecord.id)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t('recordUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyVaxId(null)
    }
  }

  function handleVaxRecordSaved(updated: VaccinationRecord) {
    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    setEditingVaxRecordId(null)
  }

  async function handleDeleteVaxRecord() {
    if (!deletingVaxId) return
    const id = deletingVaxId
    setBusyVaxId(id)
    try {
      await vaccinationRecordApi.remove(id)
      setVaccinationRecords((prev) => prev.filter((r) => r.id !== id))
      toast.success(t('recordDeleted'))
      setDeletingVaxId(null)
      setSelectedEvent(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteRecordGeneric'))
    } finally {
      setBusyVaxId(null)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="flex items-start justify-between gap-6 px-8 py-5">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">{t('calendarPageTitle')}</h1>
          <p className="mt-0.5 text-sm text-neutral-500">{t('calendarSubtitle')}</p>
        </div>
      </div>

      <div className="px-8 pb-8">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingCalendar')}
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
            <div className="flex items-stretch gap-4">
              {/* Calendar card */}
              <div
                ref={calCardRef}
                style={calCardHeight ? { height: calCardHeight } : undefined}
                className="flex min-w-0 flex-1 flex-col rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={goToToday}
                      className="rounded-lg border border-emerald-500 px-4 py-1.5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                    >
                      {t('today')}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateMonth('prev')}
                      className="rounded-lg p-1.5 transition-colors hover:bg-neutral-100"
                    >
                      <ChevronLeft className="size-4 text-neutral-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateMonth('next')}
                      className="rounded-lg p-1.5 transition-colors hover:bg-neutral-100"
                    >
                      <ChevronRight className="size-4 text-neutral-600" />
                    </button>
                  </div>
                  <div ref={monthPickerRef} className="relative flex flex-1 justify-center">
                    <button
                      type="button"
                      onClick={toggleMonthPicker}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-lg font-semibold transition-colors ${
                        showMonthPicker
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'text-neutral-900 hover:bg-neutral-100'
                      }`}
                    >
                      {monthName}
                      <ChevronDown className="size-4 text-neutral-500" />
                    </button>

                    {showMonthPicker && (
                      <div className="absolute left-1/2 top-full z-20 mt-2 w-72 -translate-x-1/2 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg">
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                          Month
                        </p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {MONTH_PICKER_LABELS.map((label, i) => (
                            <button
                              key={label}
                              type="button"
                              onClick={() => selectMonth(i)}
                              className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${pickerButtonClasses(
                                i === month,
                              )}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <p className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                          Year
                        </p>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => shiftYearWindow('prev')}
                            aria-label="Previous years"
                            className="flex-shrink-0 rounded-lg p-1 text-neutral-500 transition-colors hover:bg-neutral-100"
                          >
                            <ChevronLeft className="size-4" />
                          </button>
                          <div className="flex flex-1 gap-1">
                            {pickerYears.map((y) => (
                              <button
                                key={y}
                                type="button"
                                onClick={() => selectYear(y)}
                                className={`flex-1 rounded-lg border px-1 py-1.5 text-xs font-semibold transition-colors ${pickerButtonClasses(
                                  y === year,
                                )}`}
                              >
                                {y}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => shiftYearWindow('next')}
                            aria-label="Next years"
                            className="flex-shrink-0 rounded-lg p-1 text-neutral-500 transition-colors hover:bg-neutral-100"
                          >
                            <ChevronRight className="size-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Overdue · Due today · Next 7 days — tap: Upcoming Events
                      shows only those (tap again: all). */}
                  <div data-testid="cal-quick" className="flex flex-shrink-0 flex-wrap justify-end gap-1.5">
                    {(
                      [
                        ['overdue', 'calQuickOverdue', quickCounts.overdue, 'border-red-200 bg-red-50 text-red-700'],
                        ['today', 'calQuickToday', quickCounts.today, 'border-amber-200 bg-amber-50 text-amber-800'],
                        ['week', 'calQuickWeek', quickCounts.week, 'border-emerald-200 bg-emerald-50 text-emerald-800'],
                      ] as const
                    ).map(([key, labelKey, n, cls]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={quick === key}
                        data-testid={`cal-quick-${key}`}
                        onClick={() => {
                          setSelectedDayStr(null)
                          setQuick((q) => (q === key ? null : key))
                        }}
                        className={`whitespace-nowrap rounded-full border px-3 py-1 text-[13px] font-semibold transition-shadow ${cls} ${quick === key ? 'ring-2 ring-current ring-offset-1' : ''}`}
                      >
                        {t(labelKey, { n })}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filters — one row: who (a small grey switch), then the kind
                    of work (coloured chips — the calendar's colour legend too),
                    then Show done. */}
                <div data-testid="cal-filters" className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-2">
                  {caretakers.some((c) => c.status === 'active') && (
                    <>
                      <div
                        role="radiogroup"
                        aria-label={t('calShowWorkFor')}
                        data-testid="cal-who-filter"
                        className="inline-flex flex-shrink-0 gap-0.5 rounded-lg bg-neutral-100 p-0.5"
                      >
                        {(['all', 'mine', 'caretakers'] as const).map((key) => (
                          <button
                            key={key}
                            type="button"
                            role="radio"
                            aria-checked={whoFilter === key}
                            onClick={() => setWhoFilter(key)}
                            className={`whitespace-nowrap rounded-md px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                              whoFilter === key ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                            }`}
                          >
                            {t(key === 'all' ? 'calWhoAll' : key === 'mine' ? 'calWhoMine' : 'calWhoCaretakers')}
                          </button>
                        ))}
                      </div>
                      <span aria-hidden="true" className="h-5 w-px flex-shrink-0 bg-neutral-200" />
                    </>
                  )}
                  <div data-testid="cal-kind-filter" aria-label={t('calFilterKind')} className="flex flex-wrap items-center gap-1.5">
                    {CALENDAR_FILTER_TABS.map((tab) => {
                      const active = activeFilter === tab.key
                      const cfg = tab.key === 'all' ? null : categoryConfig(tab.key)
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setActiveFilter(tab.key)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                            !active
                              ? 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                              : cfg
                                ? `${cfg.badgeClass} font-semibold`
                                : 'border-emerald-600 bg-emerald-600 font-semibold text-white'
                          }`}
                        >
                          {cfg && <span aria-hidden="true" className={`size-2 rounded-full ${cfg.dotClass}`} />}
                          {t(tab.labelKey)}
                        </button>
                      )
                    })}
                  </div>
                  <label className="ml-auto flex flex-shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-neutral-600">
                    <input
                      type="checkbox"
                      data-testid="cal-show-done"
                      checked={showDone}
                      onChange={(e) => setShowDone(e.target.checked)}
                      className="size-3.5 accent-emerald-600"
                    />
                    {t('calShowDone')}
                  </label>
                </div>

                <div className="mb-0.5 grid grid-cols-7 border-b border-neutral-100">
                  {(
                    [
                      'dayAbbrSun',
                      'dayAbbrMon',
                      'dayAbbrTue',
                      'dayAbbrWed',
                      'dayAbbrThu',
                      'dayAbbrFri',
                      'dayAbbrSat',
                    ] as const
                  ).map((d) => (
                    <div
                      key={d}
                      className="pb-1.5 text-center text-[11px] font-semibold tracking-wide text-neutral-400"
                    >
                      {t(d)}
                    </div>
                  ))}
                </div>

                <div ref={calGridRef} data-testid="cal-grid" className="flex min-h-0 flex-1 flex-col">
                  {Array.from({ length: Math.ceil(cells.length / 7) }, (_, rowIndex) => {
                    const week = cells.slice(rowIndex * 7, rowIndex * 7 + 7)
                    const days = week.map((cell) => toISODate(cell.date))
                    const bars = weekBars[rowIndex] ?? []
                    const lastRow = rowIndex === Math.ceil(cells.length / 7) - 1
                    // Each bar's days in this week; bars that don't overlap share a line.
                    const laneEnds: number[] = []
                    const placed = bars.flatMap((bar) => {
                      const h = bar.heat!
                      const first = days.findIndex((d) => d >= h.from)
                      let last = -1
                      days.forEach((d, i) => {
                        if (d <= h.to) last = i
                      })
                      if (first < 0 || last < first) return []
                      let lane = laneEnds.findIndex((end) => end < first)
                      if (lane < 0) lane = laneEnds.push(last) - 1
                      else laneEnds[lane] = last
                      return [{ bar, h, first, last, lane }]
                    })
                    // The weeks share the calendar's height equally: one line of heat
                    // check bars at most (the others count in that day's "+N more").
                    const lanes = Math.min(laneEnds.length, 1)
                    const shown = placed.filter((p) => p.lane === 0)
                    const hiddenOn = (i: number) =>
                      placed.filter((p) => p.lane > 0 && p.first <= i && i <= p.last).length
                    const itemsRow = lanes + 2
                    const weekHeight = gridHeight / Math.ceil(cells.length / 7)
                    const roomFor = Math.max(Math.floor((weekHeight - 30 - lanes * 22) / 37), 0)
                    const shortDay = (iso: string) =>
                      new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    return (
                      <div
                        key={days[0]}
                        className={`grid min-h-0 flex-1 grid-cols-7 overflow-hidden ${lastRow ? '' : 'border-b'} border-neutral-100`}
                        style={{ gridTemplateRows: `auto${' auto'.repeat(lanes)} 1fr` }}
                      >
                        {/* Each day's box (behind its number, bars and items). */}
                        {week.map((cell, i) => {
                          const isSelected = selectedDayStr === days[i]
                          return (
                            <div
                              key={`box-${days[i]}`}
                              onClick={cell.isCurrentMonth ? () => setSelectedDayStr(days[i]) : undefined}
                              style={{ gridColumn: i + 1, gridRow: `1 / ${itemsRow + 1}` }}
                              className={`${i < 6 ? 'border-r' : ''} border-neutral-100 transition-colors ${
                                !cell.isCurrentMonth
                                  ? 'bg-neutral-50/50'
                                  : isSelected
                                    ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-300'
                                    : 'cursor-pointer hover:bg-emerald-50/40'
                              }`}
                            />
                          )
                        })}
                        {week.map((cell, i) => {
                          const doneCount = showDone ? getEventsForDate(days[i]).filter((ev) => ev.completed).length : 0
                          return (
                            <div
                              key={`num-${days[i]}`}
                              style={{ gridColumn: i + 1, gridRow: 1 }}
                              className="pointer-events-none flex items-center justify-between px-1.5 pt-1"
                            >
                              <span
                                className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                                  days[i] === todayStr
                                    ? 'bg-emerald-500 text-white'
                                    : cell.isCurrentMonth
                                      ? 'text-neutral-800'
                                      : 'text-neutral-300'
                                }`}
                              >
                                {cell.date.getDate()}
                              </span>
                              {doneCount > 0 && (
                                <button
                                  type="button"
                                  data-testid={`day-done-${days[i]}`}
                                  title={t('calendarDoneTitle')}
                                  onClick={() => {
                                    if (cell.isCurrentMonth) setSelectedDayStr(days[i])
                                  }}
                                  className="pointer-events-auto flex items-center gap-0.5 text-[11px] font-medium text-emerald-600 transition-colors hover:text-emerald-700"
                                >
                                  <CheckCircle2 className="size-3" />
                                  {t('calendarDoneCount', { n: doneCount })}
                                </button>
                              )}
                            </div>
                          )
                        })}
                        {/* Open heat check windows: one piece across their days. */}
                        {shown.map(({ bar, h, first, last, lane }) => {
                          const endsHere = h.to <= days[6]
                          // Short pieces: just her name (the full words on hover).
                          const span = last - first + 1
                          return (
                            <div
                              key={bar.id}
                              style={{ gridColumn: `${first + 1} / ${last + 2}`, gridRow: lane + 2 }}
                              className="px-1 pb-0.5"
                            >
                              <button
                                type="button"
                                data-testid={`heat-bar-${h.breedingId}-${h.round}-${days[first]}`}
                                title={`${bar.primary} · ${bar.secondary}`}
                                onClick={() => setSelectedEvent(bar)}
                                className={`flex h-5 w-full items-center gap-2 rounded-md px-2 text-left text-[11px] font-semibold transition-opacity hover:opacity-80 ${
                                  h.state === 'due' ? 'bg-amber-100 text-amber-800' : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                <span className="truncate">
                                  {span >= 3
                                    ? `${bar.primary} · ${t(h.round === 1 ? 'heatRowFirst' : 'heatRowSecond')} · ${shortDay(h.from)} – ${shortDay(h.to)}`
                                    : bar.primary}
                                </span>
                                {endsHere && span >= 3 && (
                                  <span className="ml-auto flex-shrink-0 opacity-80">{t('heatBarLastDay')} ›</span>
                                )}
                              </button>
                            </div>
                          )
                        })}
                        {/* Her items: two short lines each — as many as fit in the week's
                            height, the rest under "+N more". */}
                        {week.map((cell, i) => {
                          const events = getEventsForDate(days[i]).filter(
                            (ev) => !ev.completed && !(ev.heat && ev.heat.state !== 'missed'),
                          )
                          // All of them if they fit; else as many as fit with "+N more" under.
                          const max =
                            events.length + hiddenOn(i) <= roomFor
                              ? events.length
                              : Math.max(Math.floor((weekHeight - 30 - lanes * 22 - 18) / 37), 0)
                          const more = Math.max(events.length - max, 0) + hiddenOn(i)
                          const pigletWord = ` · ${t('vaxPigletViewLabel')}`
                          return (
                            <div
                              key={`items-${days[i]}`}
                              style={{ gridColumn: i + 1, gridRow: itemsRow }}
                              className="pointer-events-none space-y-0.5 px-1.5 pb-1.5"
                            >
                              {events.slice(0, max).map((event) => {
                                const cfg = categoryConfig(event.category)
                                const Icon = cfg.Icon
                                const piglets = event.primary.endsWith(pigletWord)
                                const name = piglets ? event.primary.slice(0, -pigletWord.length) : event.primary
                                const who = event.assignedToName ? ` → ${event.assignedToName}` : ''
                                return (
                                  <button
                                    key={event.id}
                                    type="button"
                                    title={`${event.primary} · ${event.secondary}${who}`}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSelectedEvent(event)
                                    }}
                                    className={`pointer-events-auto flex w-full items-start gap-1 rounded-md border px-1.5 py-1 text-left ${cfg.bgClass} ${cfg.borderClass} transition-opacity hover:opacity-80`}
                                  >
                                    <Icon className={`mt-0.5 size-3.5 flex-shrink-0 ${cfg.textClass}`} />
                                    <span className={`min-w-0 flex-1 ${cfg.textClass}`}>
                                      <b className="block truncate text-xs leading-tight">{name}</b>
                                      <span className="block truncate text-[11px] leading-tight opacity-80">
                                        {piglets ? '🐷 ' : ''}
                                        {event.secondary}
                                        {who}
                                      </span>
                                    </span>
                                  </button>
                                )
                              })}
                              {more > 0 && cell.isCurrentMonth && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedDayStr(days[i])
                                  }}
                                  className="pointer-events-auto px-1 text-xs font-medium text-neutral-500 transition-colors hover:text-emerald-600"
                                >
                                  {t('moreCount', { n: more })}
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Upcoming Events sidebar — always exactly the calendar card's
                  height (the list scrolls inside it). */}
              <div className="relative w-72 flex-shrink-0">
                <div
                  data-testid="upcoming-panel"
                  className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
                >
                  {selectedDayStr ? (
                    <div className="flex flex-shrink-0 items-start justify-between gap-2 border-b border-neutral-100 px-5 py-4">
                      <div className="min-w-0">
                        <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-600">
                          {t('selectedDayLabel')}
                        </p>
                        <h3 className="truncate text-sm font-bold leading-snug text-neutral-900">
                          {new Date(`${selectedDayStr}T00:00:00`).toLocaleDateString('en-US', {
                            weekday: 'long',
                            month: 'long',
                            day: 'numeric',
                          })}
                        </h3>
                        <p className="mt-0.5 text-xs text-neutral-400">
                          {getEventsForDate(selectedDayStr).length === 0
                            ? t('noEventsForDayLabel')
                            : t('dayEventsCountLabel', { n: getEventsForDate(selectedDayStr).length })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedDayStr(null)}
                        className="mt-0.5 flex-shrink-0 rounded-full p-1.5 transition-colors hover:bg-neutral-100"
                        title={t('backToAllEventsTitle')}
                      >
                        <X className="size-4 text-neutral-400" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-shrink-0 items-center justify-between border-b border-neutral-100 px-5 py-4">
                      <h3 className="text-base font-semibold text-neutral-900">{t('upcomingEvents')}</h3>
                      <div ref={filterRef} className="relative">
                        <button
                          type="button"
                          onClick={() => setShowSidebarFilter((v) => !v)}
                          className={`rounded-lg p-1.5 transition-colors ${
                            showSidebarFilter
                              ? 'bg-emerald-50 text-emerald-600'
                              : 'text-neutral-400 hover:bg-neutral-100'
                          }`}
                          title={t('filterEventsTitle')}
                        >
                          <Filter className="size-4" />
                        </button>

                        {showSidebarFilter && (
                          <div className="absolute right-0 top-full z-20 mt-1 w-52 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg">
                            {CALENDAR_FILTER_TABS.map((tab) => {
                              const isActive = activeFilter === tab.key
                              return (
                                <button
                                  key={tab.key}
                                  type="button"
                                  onClick={() => {
                                    setActiveFilter(tab.key)
                                    setShowSidebarFilter(false)
                                  }}
                                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                                    isActive
                                      ? 'bg-emerald-50 font-semibold text-emerald-700'
                                      : 'text-neutral-700 hover:bg-neutral-50'
                                  }`}
                                >
                                  {t(tab.labelKey)}
                                  {isActive && (
                                    <span className="size-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* A fresh scroll box per view (all events / each selected day):
                      switching never carries over the previous list's scroll
                      position or content. */}
                  <div
                    key={selectedDayStr ?? 'all-events'}
                    data-testid="upcoming-panel-body"
                    className="min-h-0 flex-1 overflow-y-auto"
                  >
                    {selectedDayStr ? (
                      getEventsForDate(selectedDayStr).length === 0 ? (
                        <div className="flex h-32 flex-col items-center justify-center px-6 text-center">
                          <p className="text-sm font-medium text-neutral-500">{t('noEventsForDayFull')}</p>
                          <p className="mt-1 text-xs text-neutral-400">{t('tryChangingFilter')}</p>
                        </div>
                      ) : (
                        <div className="anim-list space-y-2 px-4 py-4">
                          {getEventsForDate(selectedDayStr).map((event) => (
                            <CalendarEventCard
                              key={event.id}
                              event={event}
                              onClick={() => setSelectedEvent(event)}
                              t={t}
                            />
                          ))}
                        </div>
                      )
                    ) : sortedSidebarDates.length === 0 ? (
                      <div className="flex h-40 flex-col items-center justify-center px-6 text-center">
                        <p className="text-sm font-medium text-neutral-500">{t('noEventsToShow')}</p>
                        <p className="mt-1 text-xs text-neutral-400">{t('tryChangingFilter')}</p>
                      </div>
                    ) : (
                      <div className="anim-list space-y-4 px-4 py-4">
                        {visibleSidebarDates.map((dateStr) => {
                          const events = groupedSidebar[dateStr]
                          return (
                            <div key={dateStr}>
                              <p
                                className={`mb-2 text-sm font-bold ${dateStr === 'overdue' ? 'text-red-700' : 'text-neutral-900'}`}
                              >
                                {dateStr === 'overdue'
                                  ? t('calOverdueGroup', { n: events.length })
                                  : dateStr === todayStr
                                    ? `${t('calTodayGroup')} · ${formatSidebarDate(dateStr)}`
                                    : formatSidebarDate(dateStr)}
                              </p>
                              <div className="space-y-2">
                                {events.map((event) => (
                                  <CalendarEventCard
                                    key={event.id}
                                    event={event}
                                    onClick={() => setSelectedEvent(event)}
                                    t={t}
                                  />
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {selectedDayStr ? (
                    <div className="flex-shrink-0 border-t border-neutral-100 px-4 pb-4 pt-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDayStr(null)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-300 py-2.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
                      >
                        <ChevronLeft className="size-4" />
                        {t('allEventsFooterLabel')}
                      </button>
                    </div>
                  ) : (
                    sortedSidebarDates.length > 5 && (
                      <div className="flex-shrink-0 border-t border-neutral-100 px-4 pb-4 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAllSidebar((v) => !v)}
                          className="flex w-full items-center justify-center gap-1 rounded-xl border border-emerald-500 py-2.5 text-sm font-medium text-emerald-600 transition-colors hover:bg-emerald-50"
                        >
                          {showAllSidebar ? t('showLess') : t('viewAllEvents')}
                          {!showAllSidebar && <ChevronRight className="size-4" />}
                        </button>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Lightbulb className="size-4 flex-shrink-0 text-neutral-400" />
              <p className="text-sm text-neutral-400">{t('calendarTip')}</p>
            </div>
          </>
        )}
      </div>

      {recordingHeatFor && (
        <HeatCheckModal
          open
          onClose={() => setRecordingHeatFor(null)}
          sowNumber={recordingHeatFor.sowNumber}
          breedingDate={recordingHeatFor.breedingDate}
          checks={attemptChecks(pregnancyChecks, recordingHeatFor.id, recordingHeatFor.breedingDate)}
          saving={savingHeat}
          onSave={(input) => void handleRecordHeat(input)}
        />
      )}

      {assigningHeat && (
        <AssignHeatCheckModal
          breeding={assigningHeat}
          sow={sows.find((x) => x.id === assigningHeat.sowId)}
          checks={pregnancyChecks}
          // Her open Heat Check tasks (one per heat check) — those can't be given again.
          openTasks={tasks
            .filter((x) => isHeatCheckTask(x) && !x.completed && x.sowId === assigningHeat.sowId)
            .map((x) => ({
              taskId: x.id,
              sowId: assigningHeat.sowId,
              assignedTo: x.assignedTo ?? null,
              assigneeName: caretakers.find((c) => c.id === x.assignedTo)?.name ?? null,
              dueDate: x.dueDate,
            }))}
          onClose={() => setAssigningHeat(null)}
          onCreated={() => void loadData()}
        />
      )}

      {selectedEvent && (() => {
        const cfg = categoryConfig(selectedEvent.category)
        const close = () => setSelectedEvent(null)
        // "Open in …": its own page, just that sow (or task), with "← Back to Calendar".
        const backToCalendar: BackToCalendar = { date: selectedEvent.date }
        const openIn = (pageKey: TranslationKey, path: string, state: Record<string, unknown>, testId: string) => (
          <OpenInLink
            testId={testId}
            label={t('calOpenIn', { page: t(pageKey) })}
            onClick={() => navigate(path, { state: { ...state, backToCalendar } })}
          />
        )
        const closeBtn = (
          <button type="button" onClick={close} className={calBtn.secondary}>
            {t('close')}
          </button>
        )
        const shell = {
          icon: cfg.Icon,
          iconClass: cfg.textClass,
          iconBg: cfg.bgClass,
          subtitleClass: cfg.textClass,
          onClose: close,
        }

        // ── Heat check window ─────────────────────────────────────────────
        if (selectedEvent.type === 'heat' && selHeat) {
          const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
          const open = selHeat.state !== 'done' && selHeatBreeding?.pregnancyStatus === 'pending'
          return (
            <CalendarDetail
              {...shell}
              title={selHeat.sowNumber}
              subtitle={`${t(cfg.labelKey)} · ${t(selHeat.round === 1 ? 'heatRowFirst' : 'heatRowSecond')}`}
              when={selHeat.state === 'done' ? formatDate(selectedEvent.date) : `${short(selHeat.from)} – ${short(selHeat.to)}`}
              status={
                selHeat.state === 'done' ? (
                  <StatusChip tone="done" icon={CheckCircle2}>{t('filterCompleted')}</StatusChip>
                ) : selHeat.state === 'missed' ? (
                  <StatusChip tone="overdue" icon={AlertCircle}>{t('heatRowMissed')}</StatusChip>
                ) : selHeat.state === 'due' ? (
                  <StatusChip tone="info" icon={Clock}>{t('heatRowDue')}</StatusChip>
                ) : (
                  <StatusChip tone="planned" icon={Clock}>{t('heatRowUpcoming')}</StatusChip>
                )
              }
              footer={
                <>
                  {closeBtn}
                  {/* You check her unless you give it to a caretaker. */}
                  {open &&
                    caretakers.some((c) => c.status === 'active') && (
                    <button
                      type="button"
                      data-testid="cal-heat-assign"
                      onClick={() => {
                        setAssigningHeat(selHeatBreeding)
                        close()
                      }}
                      className={calBtn.secondary}
                    >
                      <UserPlus className="size-4" /> {t('assignHeatCheck')}
                    </button>
                  )}
                  {open && selHeat.state !== 'upcoming' && (
                    <button
                      type="button"
                      data-testid="cal-heat-record"
                      onClick={() => {
                        setRecordingHeatFor(selHeatBreeding)
                        close()
                      }}
                      className={calBtn.primary}
                    >
                      <ClipboardCheck className="size-4" /> {recordLabel(selHeatBreeding)}
                    </button>
                  )}
                </>
              }
              footerNote={open && selHeat.state === 'upcoming' ? t('heatCalRecordFrom', { date: short(selHeat.from) }) : undefined}
            >
              <DetailList testId="cal-heat-detail">
                <DetailRow label={t('calRowCheck')}>{selectedEvent.secondary}</DetailRow>
                {selHeatBreeding && selHeat.state !== 'done' && (
                  <DetailRow label={t('calRowToday')}>
                    {t('heatCheckDayLine', { day: checkDayOf(selHeatBreeding.breedingDate, todayStr) })}
                  </DetailRow>
                )}
                {selHeat.state !== 'done' && <DetailRow label={t('calRowWho')}>{t('heatWhoNobody')}</DetailRow>}
                {selHeatCheck && (
                  <DetailRow label={t('calRowRecordedBy')}>{selHeatCheck.checkedByName || '—'}</DetailRow>
                )}
              </DetailList>
              {openIn('navHome', '/gestation', { focusSowId: selHeat.sowId }, 'cal-open-in-gestation')}
            </CalendarDetail>
          )
        }

        // ── Expected farrowing ────────────────────────────────────────────
        if (selectedEvent.type === 'farrowing' && selBreeding) {
          const day = gestationDay(selBreeding.breedingDate)
          const progress = gestationProgress(day, selBreeding.gestationDays)
          const pastDue = !selectedEvent.tentative && selBreeding.expectedFarrowingDate < todayStr
          const plan = farrowingDayPlanOf(vaccinationRecords, selBreeding.id)
          return (
            <CalendarDetail
              {...shell}
              title={selBreeding.sowNumber}
              subtitle={selectedEvent.tentative ? t('expectedFarrowingIfPregnant') : t('expectedFarrowingTitle')}
              when={formatDate(selBreeding.expectedFarrowingDate)}
              status={
                pastDue ? (
                  <StatusChip tone="overdue" icon={AlertCircle}>{t('farrowingPastDueBadge')}</StatusChip>
                ) : selBreeding.pregnancyStatus === 'confirmed' ? (
                  <StatusChip tone="done">{t('confirmedStatus')}</StatusChip>
                ) : selBreeding.pregnancyStatus === 'unsuccessful' ? (
                  <StatusChip tone="overdue">{t('unsuccessful')}</StatusChip>
                ) : (
                  <StatusChip tone="soon">{t('pendingStatus')}</StatusChip>
                )
              }
              footer={
                <>
                  {closeBtn}
                  {selBreeding.pregnancyStatus === 'confirmed' ? (
                    <button
                      type="button"
                      data-testid="cal-farrowed"
                      onClick={() => {
                        setFarrowingFor(selBreeding)
                        close()
                      }}
                      className={calBtn.primary}
                    >
                      <PiggyBank className="size-4" /> {t('farrowed')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="cal-open-awaiting"
                      onClick={() => {
                        setRecordingHeatFor(selBreeding)
                        close()
                      }}
                      className={calBtn.primary}
                    >
                      <ClipboardCheck className="size-4" /> {recordLabel(selBreeding)}
                    </button>
                  )}
                </>
              }
            >
              {selectedEvent.tentative && (
                <p data-testid="cal-farrowing-tentative" className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                  {t('expectedFarrowingIfPregnantNote')}
                </p>
              )}
              <DetailList>
                <DetailRow label={t('relatedSow')}>
                  {[selBreeding.sowNumber, selBreeding.breed, selBreedingSow?.weight ? `${selBreedingSow.weight} kg` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </DetailRow>
                <DetailRow label={t('gestationDayLabel')}>
                  <span>
                    {t('dayXofY', { day, total: selBreeding.gestationDays ?? 114 })} · {progress}%
                  </span>
                  <span className="mt-1.5 block h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                    <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                  </span>
                </DetailRow>
                {selBreedingSow && (
                  <DetailRow label={t('sowConditionLabel')}>
                    <SowStageChip
                      stage={sowStageOf(
                        breedings.filter((b) => b.sowId === selBreedingSow.id),
                        todayStr,
                      )}
                    />
                  </DetailRow>
                )}
                {plan.length > 0 && (
                  <DetailRow label={t('farrowingDayPlanTitle')} testId="calendar-farrowing-day-plan" valueClass="font-semibold text-pink-800">
                    {plan.map((r) => (
                      <span key={r.id} className="block">
                        {r.name} · {t('vaxOnFarrowingDay')}
                      </span>
                    ))}
                  </DetailRow>
                )}
                {selBreeding.notes && (
                  <DetailRow label={t('notes')} valueClass="text-neutral-700">
                    {selBreeding.notes}
                  </DetailRow>
                )}
              </DetailList>
              {openIn('navHome', '/gestation', { focusSowId: selBreeding.sowId }, 'cal-open-in-gestation')}
            </CalendarDetail>
          )
        }

        // ── Task ──────────────────────────────────────────────────────────
        if (selectedEvent.type === 'task' && selTask) {
          const rawTaskStatus = taskStatus(selTask)
          // A late heat check task with her window still open isn't overdue yet.
          const selHeatOpenUntil =
            rawTaskStatus === 'overdue' && isHeatCheckTask(selTask)
              ? heatTaskOpenUntil(selTask, breedings, pregnancyChecks, toISODate(getManilaNow()))
              : null
          const selTaskStatus = selHeatOpenUntil ? 'upcoming' : rawTaskStatus
          const description = selTask.description.trim()
          const completionNotes = (selTask.completionNotes ?? '').trim()
          const person = (name: string, caretaker: boolean) => (
            <>
              <span>{name}</span>
              {caretaker && <span className="font-normal text-neutral-500"> · {t('caretakerRoleWord')}</span>}
            </>
          )
          return (
            <CalendarDetail
              {...shell}
              title={selSow ? selSow.tagId : selTask.title}
              subtitle={
                selSow ? (
                  <>
                    <span>{t(cfg.labelKey)}</span> · <span>{selTask.title}</span>
                  </>
                ) : (
                  t(cfg.labelKey)
                )
              }
              when={
                selectedEvent.heat
                  ? `${formatReadableDate(selectedEvent.heat.from, language).replace(/,? \d{4}$/, '')} – ${formatReadableDate(selectedEvent.heat.to, language).replace(/,? \d{4}$/, '')}`
                  : `${formatDate(selTask.dueDate)}${selTask.dueTime ? ` · ${formatTimeString12h(selTask.dueTime)}` : ''}`
              }
              status={
                <StatusChip
                  label={t('statusLabel')}
                  tone={
                    selTaskStatus === 'completed'
                      ? 'done'
                      : selTaskStatus === 'overdue'
                        ? 'overdue'
                        : selHeatOpenUntil
                          ? 'soon'
                          : 'planned'
                  }
                  icon={selTaskStatus === 'completed' ? CheckCircle2 : selTaskStatus === 'overdue' ? AlertCircle : Clock}
                >
                  {selTaskStatus === 'completed'
                    ? t('filterCompleted')
                    : selTaskStatus === 'overdue'
                      ? t('overdueLabel')
                      : selHeatOpenUntil
                        ? t('heatStillTimeUntil', {
                            date: formatReadableDate(selHeatOpenUntil, language).replace(/,? \d{4}$/, ''),
                          })
                        : t('taskStatusUpcoming')}
                </StatusChip>
              }
              footer={
                <>
                  {closeBtn}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCalTaskId(selTask.id)
                      close()
                    }}
                    className={calBtn.secondary}
                  >
                    <Edit className="size-4" /> {t('edit')}
                  </button>
                  {!selTask.completed && selNeedsAssessment && (
                    // Completed only by doing the sow's assessment.
                    <button
                      type="button"
                      data-testid="cal-do-assessment"
                      onClick={() =>
                        navigate('/sow-condition', {
                          state: { sowId: selTask.sowId, assessTaskId: selTask.id, backToCalendar },
                        })
                      }
                      className={calBtn.primary}
                    >
                      <HealthIcon className="size-4" /> {t('doAssessmentButton')}
                    </button>
                  )}
                  {!selTask.completed && selHeatCheckOpen && (
                    <button
                      type="button"
                      data-testid="cal-do-heat-check"
                      onClick={() => {
                        setRecordingHeatFor(pendingBreedingOf(selTask.sowId))
                        close()
                      }}
                      className={calBtn.primary}
                    >
                      <ClipboardCheck className="size-4" /> {t('doHeatCheckButton')}
                    </button>
                  )}
                  {!selTask.completed && !selNeedsAssessment && !selHeatCheckOpen && (
                    <button type="button" onClick={handleMarkTaskDone} disabled={busy} className={calBtn.primary}>
                      <CheckCircle2 className="size-4" /> {t('markDone')}
                    </button>
                  )}
                  {selTask.completed && selTask.completedByRole === 'owner' && (
                    <button type="button" onClick={handleUndoTaskCompletion} disabled={busy} className={calBtn.undo}>
                      <RotateCcw className="size-4" /> {t('reopenTaskButton')}
                    </button>
                  )}
                </>
              }
            >
              <DetailList>
                {selSow && (
                  <DetailRow label={t('relatedSow')}>
                    {selSow.tagId} · {selSow.breed}
                  </DetailRow>
                )}
                {/* A heat check task: any day in its window; the time is only the reminder. */}
                {selectedEvent.heat && (
                  <>
                    <DetailRow label={t('calRowCheck')}>{selectedEvent.secondary}</DetailRow>
                    {selTask.dueTime && (
                      <DetailRow label={t('calRowReminder')} testId="cal-task-reminder">
                        {formatDate(selTask.dueDate)}, {formatTimeString12h(selTask.dueTime)}
                      </DetailRow>
                    )}
                  </>
                )}
                {description && (
                  <DetailRow label={t('descriptionLabel')} valueClass="whitespace-pre-line text-neutral-700">
                    {description}
                  </DetailRow>
                )}
                {/* People — Created By → Assigned To → Completed By. */}
                {selTask.createdByRole === 'caretaker' && (
                  <DetailRow label={t('createdByHeading')}>
                    {person(selTask.createdByName ?? t('caretakerRoleWord'), true)}
                  </DetailRow>
                )}
                {selShowAssignedTo && selAssignedCaretakerName && (
                  <DetailRow label={t('assignedToHeading')}>{person(selAssignedCaretakerName, true)}</DetailRow>
                )}
                {selTask.completed && selTask.completedByRole && (
                  <DetailRow label={t('completedByHeading')}>
                    {selTask.completedByRole === 'owner'
                      ? t('youLabel')
                      : person(selTask.completedByName ?? t('caretakerRoleWord'), true)}
                  </DetailRow>
                )}
                {selTask.completed && completionNotes && (
                  <DetailRow label={t('completionNotesLabel')} valueClass="whitespace-pre-line text-neutral-700">
                    {completionNotes}
                  </DetailRow>
                )}
              </DetailList>
              {/* A caretaker's task lives in their details (Tasks lists only yours). */}
              {selTask.assignedTo
                ? openIn('navCaretaker', `/caretaker?caretakerId=${encodeURIComponent(selTask.assignedTo)}&taskId=${encodeURIComponent(selTask.id)}`, {}, 'cal-open-in-caretaker')
                : openIn('navTasks', '/tasks', { highlightId: selTask.id }, 'cal-open-in-tasks')}
            </CalendarDetail>
          )
        }

        // ── Vaccine / medication / practice ───────────────────────────────
        if (selectedEvent.type === 'vaccination' && selVaxRecord) {
          const status = vaxRecordStatus(selVaxRecord, { today: todayStr, completableFrom: selVaxCompletableFrom })
          const daysToFarrowing = (n: number | null) =>
            n === null
              ? '—'
              : n > 0
                ? t('vaxDaysCountLabel', { n })
                : n === 0
                  ? t('vaxTodayExclaim')
                  : t('vaxDaysOverdueLabel', { n: -n })
          const phase = (p: string) =>
            p === 'before'
              ? t('beforeFarrowingPhase')
              : p === 'farrowing'
                ? t('farrowingPhase')
                : p === 'overdue'
                  ? t('overdueLabel')
                  : '—'
          return (
            <CalendarDetail
              {...shell}
              title={selVaxSow ? selVaxSow.tagId : selVaxRecord.name}
              subtitle={
                <>
                  <span>{t(cfg.labelKey)}</span> · <span>{selVaxRecord.name}</span>
                </>
              }
              when={formatDate(selVaxRecord.scheduledDate)}
              status={
                <span className="flex flex-wrap items-center gap-1.5">
                  <StatusChip
                    testId="calendar-vax-status"
                    tone={
                      status.kind === 'done'
                        ? 'done'
                        : status.kind === 'overdue'
                          ? 'overdue'
                          : status.kind === 'today' || status.kind === 'dueSoon'
                            ? 'soon'
                            : 'planned'
                    }
                    icon={status.kind === 'done' ? CheckCircle2 : Clock}
                  >
                    {vaxStatusLabel(status, t)}
                  </StatusChip>
                  {status.canDoEarly && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {selVaxCompletableFrom
                        ? t('vaxCanDoEarlySince', { date: formatDate(selVaxCompletableFrom) })
                        : t('vaxCanDoEarly')}
                    </span>
                  )}
                </span>
              }
              footerLeft={
                selVaxWritable && !isLockedPlan(selVaxRecord) ? (
                  <button type="button" onClick={() => setDeletingVaxId(selVaxRecord.id)} className={calBtn.danger}>
                    <Trash2 className="size-4" /> {t('delete')}
                  </button>
                ) : undefined
              }
              footer={
                <>
                  {closeBtn}
                  {selVaxWritable && !isLockedPlan(selVaxRecord) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVaxRecordId(selVaxRecord.id)
                        close()
                      }}
                      className={calBtn.secondary}
                    >
                      <Edit className="size-4" /> {t('edit')}
                    </button>
                  )}
                  {selVaxWritable &&
                    (selVaxRecord.completed ? (
                      <button
                        type="button"
                        onClick={handleUndoVaxRecord}
                        disabled={busyVaxId === selVaxRecord.id}
                        className={calBtn.undo}
                      >
                        <RotateCcw className="size-4" /> {t('undoCompletion')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCompleteVaxRecord}
                        disabled={busyVaxId === selVaxRecord.id || selVaxNotYetCompletable}
                        className={calBtn.primary}
                      >
                        <CheckCircle2 className="size-4" /> {t('markDone')}
                      </button>
                    ))}
                </>
              }
              footerNote={
                selVaxWritable && !selVaxRecord.completed && selVaxNotYetCompletable && selVaxCompletableFrom ? (
                  <span data-testid="cal-vax-completable-from">
                    {t('vaxCompletableFromLabel', { date: formatDate(selVaxCompletableFrom) })}
                  </span>
                ) : undefined
              }
            >
              {!selVaxWritable && (
                <p
                  data-testid="vax-calendar-view-only"
                  className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5 text-sm text-blue-800"
                >
                  {t('vaxViewOnlyNote')}
                </p>
              )}
              <DetailList>
                <DetailRow label={t('relatedSow')}>
                  {selVaxSow
                    ? selVaxRecord.type === 'piglet'
                      ? `${selVaxSow.tagId} · ${t('vaxPigletViewLabel')}`
                      : `${selVaxSow.tagId} · ${selVaxSow.breed}`
                    : '—'}
                </DetailRow>
                {selVaxRecord.task && (
                  <DetailRow label={t('calRowWho')} testId="cal-vax-assigned">
                    {t('vaxRecordAssignedTo', {
                      name: selVaxRecord.task.assigneeName ?? t('caretakerRoleWord'),
                      date: formatDate(selVaxRecord.task.dueDate),
                    })}
                  </DetailRow>
                )}

                {/* Where she is: an ongoing pregnancy (day + phase, and her
                    expected farrowing), or a past cycle (actual farrowing). */}
                {selVaxBreeding && selVaxRecord.type === 'sow' && selVaxGestation && (
                  selVaxBreeding.completed ? (
                    <>
                      <DetailRow label={t('vaxActualFarrowingLabel')}>{formatDate(selVaxBreeding.farrowingDate)}</DetailRow>
                      <DetailRow label={t('vaxActualGestationLabel')}>
                        {selVaxBreeding.farrowingDate
                          ? t('vaxDaysCountLabel', {
                              n: daysBetween(selVaxBreeding.breedingDate, selVaxBreeding.farrowingDate),
                            })
                          : '—'}
                      </DetailRow>
                    </>
                  ) : (
                    <>
                      <DetailRow label={t('vaxGestationLabel')} testId="cal-vax-stage">
                        <span className="text-emerald-700">
                          {t('vaxGestationValueLabel', {
                            day: selVaxGestation.gestationDay,
                            total: selVaxGestation.gestationLength,
                            week: selVaxGestation.gestationWeek,
                          })}
                        </span>
                        {' · '}
                        <span>{phase(selVaxGestation.phase)}</span>
                      </DetailRow>
                      <DetailRow label={t('vaxExpFarrowingLabel')} testId="cal-vax-farrowing">
                        <span>{formatDate(selVaxBreeding.expectedFarrowingDate)}</span>
                        {' · '}
                        <span className="font-normal text-neutral-600">{daysToFarrowing(selVaxGestation.daysToFarrowing)}</span>
                      </DetailRow>
                    </>
                  )
                )}

                {selVaxBreeding && selVaxRecord.type === 'piglet' && selVaxPigletAge && (
                  <>
                    <DetailRow label={t('vaxPigletAgeLabel')} valueClass="font-semibold text-pink-700">
                      {t('vaxPigletAgeValueLabel', { day: selVaxPigletAge.ageInDays, week: selVaxPigletAge.ageInWeeks })}
                    </DetailRow>
                    <DetailRow label={t('vaxFarrowingDateLabel')}>{formatDate(selVaxBreeding.farrowingDate)}</DetailRow>
                  </>
                )}

                {selVaxTimingLabel && <DetailRow label={t('vaxTimingLabel')}>{selVaxTimingLabel}</DetailRow>}

                {selVaxRecord.completed && (
                  <>
                    <DetailRow label={t('vaxCompletedDateLabel')}>{formatDate(selVaxRecord.completedDate)}</DetailRow>
                    {selVaxRecord.completedBy && (
                      <DetailRow label={t('vaxCompletedByLabel')}>{selVaxRecord.completedBy}</DetailRow>
                    )}
                    {selVaxRecord.completionNotes && (
                      <DetailRow label={t('vaxCompletionNotesLabel')} valueClass="text-neutral-700">
                        {selVaxRecord.completionNotes}
                      </DetailRow>
                    )}
                  </>
                )}
                {selVaxRecord.notes && (
                  <DetailRow label={t('notes')} valueClass="text-neutral-700">
                    {selVaxRecord.notes}
                  </DetailRow>
                )}
              </DetailList>
              {openIn('navCare', '/care', { vaxSowId: selVaxRecord.sowId, highlightRecordId: selVaxRecord.id }, 'cal-open-in-care')}
            </CalendarDetail>
          )
        }

        return (
          <CalendarDetail
            {...shell}
            title={selectedEvent.primary}
            subtitle={t(cfg.labelKey)}
            when={formatDate(selectedEvent.date)}
            footer={closeBtn}
          />
        )
      })()}

      {editingCalTask && (
        <EditTaskModal
          task={editingCalTask}
          sows={sows}
          // So "who" can be her caretaker, not only you.
          caretakers={caretakers}
          onClose={() => setEditingCalTaskId(null)}
          onUpdated={handleTaskUpdated}
        />
      )}

      {farrowingFor && (
        <FarrowingResultModal
          breeding={farrowingFor}
          lockDateToToday
          farrowingDayPlan={farrowingDayPlanOf(vaccinationRecords, farrowingFor.id)}
          onClose={() => setFarrowingFor(null)}
          onSaved={handleFarrowingSaved}
          onUndone={handleFarrowingSaved}
        />
      )}

      {editingVaxRecord && (
        <AddEditVaxRecordModal
          mode="edit"
          record={editingVaxRecord}
          cycleAnchor={vaxRefDateOf(editingVaxRecord) ?? undefined}
          onClose={() => setEditingVaxRecordId(null)}
          onSaved={handleVaxRecordSaved}
        />
      )}

      {/* Delete confirmation — same pattern as the breeding-delete overlay
          above, reusing VaccinationTab's own existing delete-confirm copy. */}
      {deletingVaxId && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteRecordConfirmTitle')}
          message={t('deleteRecordConfirmMessage')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busyVaxId === deletingVaxId}
          onCancel={() => setDeletingVaxId(null)}
          onConfirm={handleDeleteVaxRecord}
        />
      )}

    </div>
  )
}

interface CalendarEventCardProps {
  event: CalEvent
  onClick: () => void
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
}

// A single "All Events" row — deliberately built as a real card (white
// background, border, shadow, hover elevation, trailing chevron) rather than
// a flat colored strip, so it reads unambiguously as a clickable list item,
// not a static info box. Shared by both the "selected day" list and the
// grouped "Upcoming Events" list — the two previously had separately
// duplicated, harder-to-recognize-as-clickable markup.
function CalendarEventCard({ event, onClick, t }: CalendarEventCardProps) {
  const cfg = categoryConfig(event.category)
  // Farrowing events are never completed-but-shown this way (getEventsForDate
  // excludes a completed breeding outright), so `status` is only meaningful
  // for tasks — the shared taskStatus() keeps this in lockstep with the Tasks
  // page and the task-details modal below.
  const status =
    event.type === 'task' || event.type === 'vaccination'
      ? // A late vaccine / care plan is overdue like a late task.
        taskStatus({ completed: event.completed ?? false, dueDate: event.date, dueTime: event.type === 'task' ? event.time : null })
      : event.type === 'heat'
        ? event.completed
          ? 'completed'
          : event.heat?.state === 'missed'
            ? 'overdue'
            : null
        : // Confirmed pregnant, past her expected date, not farrowed yet.
          event.type === 'farrowing' && !event.tentative && event.date < toISODate(getManilaNow())
          ? 'overdue'
          : null
  const completed = status === 'completed'
  // A late heat check task with her window still open isn't overdue yet.
  const stillTime = status === 'overdue' && event.type === 'task' && Boolean(event.heatOpenUntil)
  const overdue = status === 'overdue' && !stillTime
  const Icon = completed ? CheckCircle2 : cfg.Icon

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-center gap-3 rounded-xl border p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 ${
        completed || event.tentative
          ? 'border-neutral-200 bg-neutral-50 opacity-70 hover:border-neutral-300'
          : overdue
            ? 'border-red-200 bg-red-50 hover:border-red-300'
            : 'border-neutral-200 bg-white hover:border-emerald-300'
      }`}
    >
      <div
        className={`flex size-10 flex-shrink-0 items-center justify-center rounded-xl ${
          completed ? 'bg-neutral-200' : cfg.bgClass
        }`}
      >
        <Icon className={`size-5 ${completed ? 'text-neutral-500' : cfg.textClass}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <p
            className={`line-clamp-2 break-words text-sm font-bold ${
              completed ? 'text-neutral-500 line-through' : 'text-neutral-900'
            }`}
          >
            {event.primary}
          </p>
          {overdue && (
            <span className="flex-shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-600">
              {t(
                event.type === 'heat'
                  ? 'heatRowMissed'
                  : event.type === 'farrowing'
                    ? 'farrowingPastDueBadge'
                    : 'overdueBadge',
              )}
            </span>
          )}
          {stillTime && (
            <span
              data-testid="cal-heat-still-time"
              className="flex-shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700"
            >
              {t('heatStillTimeUntil', { date: event.heatOpenUntil ?? '' })}
            </span>
          )}
        </div>
        {completed ? (
          <span className="mt-0.5 inline-block rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
            {t('filterCompleted')}
          </span>
        ) : (
          <span
            className={`mt-0.5 inline-block max-w-full break-words rounded-lg border px-2 py-0.5 text-[11px] font-semibold leading-snug ${cfg.badgeClass}`}
          >
            {event.secondary}
          </span>
        )}
        <div className="mt-1 flex min-w-0 items-center gap-1 text-xs text-neutral-400">
          <span className="flex-shrink-0">{event.time ? formatTimeString12h(event.time) : t('allDayLabel')}</span>
          {event.assignedToName && (
            <>
              <span className="flex-shrink-0">·</span>
              <span className="truncate">{t('assignedToLine', { name: event.assignedToName })}</span>
            </>
          )}
        </div>
      </div>
      <ChevronRight
        className={`size-4 flex-shrink-0 text-neutral-300 transition-colors ${
          overdue ? 'group-hover:text-red-500' : completed ? '' : 'group-hover:text-emerald-500'
        }`}
      />
    </button>
  )
}
