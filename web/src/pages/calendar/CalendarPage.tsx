import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  Stethoscope,
  Syringe,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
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
import { formatDate, formatReadableDate, formatTimeString12h, getManilaNow, toISODate } from '../../lib/dates'
import {
  CALENDAR_FILTER_TABS,
  calendarCategoryOf,
  CALENDAR_LEGEND,
  categoryConfig,
  tabClasses,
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
  sowLifecycleOf,
  sowStageOf,
  timingLabelOf,
  PIGLET_COLS,
  SOW_COLS,
} from '../../lib/vaccinationTimeline'
import { AddEditVaxRecordModal } from '../../components/sowCondition/vaccination/AddEditVaxRecordModal'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Breeding, Caretaker, Sow, Task, VaccinationRecord } from '../../lib/types'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import { heatWindowEntries, type HeatWindowEntry } from '../../lib/heatCalendar'
import { dayOf as checkDayOf, type PregnancyCheck } from '../../lib/pregnancyCheck'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { AssignHeatCheckModal } from '../../components/gestation/AssignHeatCheckModal'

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
  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [vaccinationRecords, setVaccinationRecords] = useState<VaccinationRecord[]>([])
  const [pregnancyChecks, setPregnancyChecks] = useState<PregnancyCheck[]>([])
  const [assigningHeat, setAssigningHeat] = useState<Breeding | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [currentDate, setCurrentDate] = useState(getManilaNow())
  const [activeFilter, setActiveFilter] = useState<CalendarFilterKey>('all')
  // Everyone's / only mine / only the caretakers' items.
  const [whoFilter, setWhoFilter] = useState<'all' | 'mine' | 'caretakers'>('all')
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(null)
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null)
  const [showAllSidebar, setShowAllSidebar] = useState(false)
  const [showSidebarFilter, setShowSidebarFilter] = useState(false)
  const [showMonthPicker, setShowMonthPicker] = useState(false)
  const [yearWindowStart, setYearWindowStart] = useState(() => getManilaNow().getFullYear() - 2)
  const [editingCalTaskId, setEditingCalTaskId] = useState<string | null>(null)
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)
  const [editingVaxRecordId, setEditingVaxRecordId] = useState<string | null>(null)
  const [deletingVaxId, setDeletingVaxId] = useState<string | null>(null)
  const [busyVaxId, setBusyVaxId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const monthPickerRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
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
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadCalendarData'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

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
      }
    },
    [sows, caretakers, t],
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
      // A before-farrowing plan she never reached (she has farrowed) is
      // "Missed", not a task — keep it off the calendar.
      if (isMissedBeforeFarrowing(record, breedings.find((b) => b.id === record.breedingId))) return null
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
    [sows, breedings, t],
  )

  // A task made for a plan is shown once — as its plan (Vaccine /
  // Medication / Practice, under that tab), not again as a task.
  const calendarTasks = useMemo(() => {
    const shownPlans = new Set(vaccinationRecords.filter((r) => vaxRecordToEvent(r) !== null).map((r) => r.id))
    return tasks.filter((task) => !(task.vaccinationRecordId && shownPlans.has(task.vaccinationRecordId)))
  }, [tasks, vaccinationRecords, vaxRecordToEvent])

  // Heat check windows (Day 18–24 / 38–45) — the same rules as the
  // Gestation card. A sow with an open Heat Check task shows the task instead.
  const heatEvents = useMemo((): CalEvent[] => {
    const today = toISODate(getManilaNow())
    const withTask = new Set(
      tasks.filter((x) => isHeatCheckTask(x) && !x.completed && x.sowId).map((x) => x.sowId as string),
    )
    const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
    return heatWindowEntries(breedings, pregnancyChecks, withTask, today).map((h) => {
      const round = t(h.round === 1 ? 'heatRowFirst' : 'heatRowSecond')
      const range = { round, from: short(h.from), to: short(h.to) }
      const sow = sows.find((x) => x.id === h.sowId)
      const caretaker = caretakers.find((c) => c.id === sow?.assignedTo && c.status === 'active')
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
        assignedToName: h.state === 'done' ? null : (caretaker?.name ?? null),
        completed: h.state === 'done',
        heat: h,
      }
    })
  }, [breedings, pregnancyChecks, tasks, sows, caretakers, language, t])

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
      // Vaccine / Medication / Practice plans are one category here.
      return calendarCategoryOf(event.category) === activeFilter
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
        if (t.dueDate === dateStr) events.push(taskToEvent(t))
      })
      vaccinationRecords.forEach((r) => {
        const event = vaxRecordToEvent(r)
        if (event && event.date === dateStr) events.push(event)
      })
      heatEvents.forEach((e) => {
        if (e.date === dateStr) events.push(e)
      })
      // Completed items sink to the bottom, below anything still open —
      // a stable sort, so same-status events keep their original order.
      return events
        .filter(matchesFilter)
        .sort((a, b) => Number(a.completed ?? false) - Number(b.completed ?? false))
    },
    [breedings, calendarTasks, vaccinationRecords, heatEvents, breedingToEvent, taskToEvent, vaxRecordToEvent, matchesFilter],
  )

  const allEvents = useMemo(() => {
    const events: CalEvent[] = []
    breedings.forEach((b) => {
      if (showsFarrowing(b)) events.push(breedingToEvent(b))
    })
    calendarTasks.forEach((t) => {
      if (!t.completed) events.push(taskToEvent(t))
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
  }, [breedings, calendarTasks, vaccinationRecords, heatEvents, breedingToEvent, taskToEvent, vaxRecordToEvent, matchesFilter])

  const groupedSidebar = useMemo(() => {
    const groups: Record<string, CalEvent[]> = {}
    allEvents.forEach((e) => {
      if (!groups[e.date]) groups[e.date] = []
      groups[e.date].push(e)
    })
    return groups
  }, [allEvents])

  const sortedSidebarDates = Object.keys(groupedSidebar).sort()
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
  const selHeatSow = selHeat ? (sows.find((s) => s.id === selHeat.sowId) ?? null) : null
  const selHeatCaretaker = selHeatSow
    ? (caretakers.find((c) => c.id === selHeatSow.assignedTo && c.status === 'active') ?? null)
    : null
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

  // Mirrors CaretakerDetailModal.tsx's own handleReopenTask/`byOwner` gate —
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
        <div className="mt-1 grid flex-shrink-0 grid-cols-3 gap-x-6 gap-y-1.5">
          {CALENDAR_LEGEND.map((l) => (
            <div key={l.labelKey} className="flex items-center gap-2">
              <div className={`size-2.5 flex-shrink-0 rounded-full ${l.dotClass}`} />
              <span className="text-xs text-neutral-600">{t(l.labelKey)}</span>
            </div>
          ))}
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
              <div className="min-w-0 flex-1 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-3">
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
                </div>

                {caretakers.some((c) => c.status === 'active') && (
                  <div
                    role="radiogroup"
                    aria-label={t('assignTo')}
                    data-testid="cal-who-filter"
                    className="mb-3 inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1"
                  >
                    {(['all', 'mine', 'caretakers'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={whoFilter === key}
                        onClick={() => setWhoFilter(key)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          whoFilter === key ? 'bg-white text-emerald-700 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                        }`}
                      >
                        {t(key === 'all' ? 'calWhoAll' : key === 'mine' ? 'calWhoMine' : 'calWhoCaretakers')}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {CALENDAR_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveFilter(tab.key)}
                      className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${tabClasses(
                        tab.key,
                        activeFilter === tab.key,
                      )}`}
                    >
                      {t(tab.labelKey)}
                    </button>
                  ))}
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
                      className="pb-2.5 text-center text-[11px] font-semibold tracking-wide text-neutral-400"
                    >
                      {t(d)}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7">
                  {cells.map((cell, i) => {
                    const dateStr = toISODate(cell.date)
                    const dayEvents = getEventsForDate(dateStr)
                    const events = dayEvents.filter((ev) => !ev.completed)
                    const doneCount = dayEvents.length - events.length
                    const isToday = dateStr === todayStr
                    const rightBorder = (i + 1) % 7 !== 0
                    const rowIndex = Math.floor(i / 7)
                    const totalRows = Math.ceil(cells.length / 7)
                    const bottomBorder = rowIndex < totalRows - 1

                    const isSelected = selectedDayStr === dateStr

                    return (
                      <div
                        key={dateStr}
                        onClick={cell.isCurrentMonth ? () => setSelectedDayStr(dateStr) : undefined}
                        className={`min-h-[110px] p-2 transition-colors ${rightBorder ? 'border-r' : ''} ${
                          bottomBorder ? 'border-b' : ''
                        } border-neutral-100 ${
                          !cell.isCurrentMonth
                            ? 'bg-neutral-50/50'
                            : isSelected
                              ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-300'
                              : 'cursor-pointer hover:bg-emerald-50/40'
                        }`}
                      >
                        <div className="mb-1.5">
                          <span
                            className={`inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold ${
                              isToday
                                ? 'bg-emerald-500 text-white'
                                : cell.isCurrentMonth
                                  ? 'text-neutral-800'
                                  : 'text-neutral-300'
                            }`}
                          >
                            {cell.date.getDate()}
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          {events.slice(0, 3).map((event) => {
                            const cfg = categoryConfig(event.category)
                            const Icon = cfg.Icon
                            return (
                              <button
                                key={event.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSelectedEvent(event)
                                }}
                                className={`flex w-full items-start gap-1 rounded-lg px-1.5 py-1 text-left ${cfg.bgClass} transition-opacity hover:opacity-80`}
                              >
                                <Icon className={`mt-0.5 size-3 flex-shrink-0 ${cfg.textClass}`} />
                                <div className="min-w-0 flex-1">
                                  <p className={`truncate text-[11px] font-bold leading-tight ${cfg.textClass}`}>
                                    {event.primary}
                                  </p>
                                  <p className={`truncate text-[10px] leading-tight opacity-75 ${cfg.textClass}`}>
                                    {event.secondary}
                                  </p>
                                  {event.assignedToName && (
                                    <p
                                      className={`truncate text-[10px] leading-tight opacity-60 ${cfg.textClass}`}
                                    >
                                      → {event.assignedToName}
                                    </p>
                                  )}
                                </div>
                              </button>
                            )
                          })}
                          {events.length > 3 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedDayStr(dateStr)
                              }}
                              className="px-1.5 text-[10px] text-neutral-400 transition-colors hover:text-emerald-600"
                            >
                              {t('moreCount', { n: events.length - 3 })}
                            </button>
                          )}
                          {doneCount > 0 && (
                            <button
                              type="button"
                              data-testid={`day-done-${dateStr}`}
                              title={t('calendarDoneTitle')}
                              onClick={(e) => {
                                e.stopPropagation()
                                if (cell.isCurrentMonth) setSelectedDayStr(dateStr)
                              }}
                              className="flex items-center gap-1 px-1.5 text-[10px] font-medium text-emerald-600 transition-colors hover:text-emerald-700"
                            >
                              <CheckCircle2 className="size-3" />
                              {t('calendarDoneCount', { n: doneCount })}
                            </button>
                          )}
                        </div>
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
                        <div className="space-y-2 px-4 py-4">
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
                      <div className="space-y-4 px-4 py-4">
                        {visibleSidebarDates.map((dateStr) => {
                          const events = groupedSidebar[dateStr]
                          return (
                            <div key={dateStr}>
                              <p className="mb-2 text-sm font-bold text-neutral-900">
                                {formatSidebarDate(dateStr)}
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

      {assigningHeat && (
        <AssignHeatCheckModal
          breeding={assigningHeat}
          sow={sows.find((x) => x.id === assigningHeat.sowId)}
          checks={pregnancyChecks}
          openTask={null}
          onClose={() => setAssigningHeat(null)}
          onCreated={() => void loadData()}
        />
      )}

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl">
            {(() => {
              const cfg = categoryConfig(selectedEvent.category)
              const Icon = cfg.Icon
              const selTaskStatus = selTask ? taskStatus(selTask) : null
              const taskOverdue = selTaskStatus === 'overdue'
              return (
                <>
                  <div className="flex items-center justify-between border-b border-neutral-100 px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`flex size-10 items-center justify-center rounded-xl ${cfg.bgClass}`}>
                        <Icon className={`size-5 ${cfg.textClass}`} />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-neutral-900">
                          {selectedEvent.type === 'farrowing'
                            ? selectedEvent.tentative
                              ? t('expectedFarrowingIfPregnant')
                              : t('expectedFarrowingTitle')
                            : selectedEvent.type === 'heat'
                              ? t('heatCalTitle')
                            : selectedEvent.type === 'vaccination'
                              ? selVaxRecord?.name ?? t(cfg.labelKey)
                              : t('taskDetailsTitle')}
                        </h3>
                        <p className={`text-xs font-medium ${cfg.textClass}`}>
                          {selectedEvent.type === 'farrowing' ? t('navHome') : t(cfg.labelKey)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(null)}
                      className="rounded-full p-2 transition-colors hover:bg-neutral-100"
                    >
                      <X className="size-5 text-neutral-500" />
                    </button>
                  </div>

                  <div className="space-y-3 px-6 py-5">
                    {selectedEvent.type === 'heat' && selHeat && (
                      <div data-testid="cal-heat-detail" className="space-y-2 rounded-xl border border-neutral-100 bg-neutral-50 p-4">
                        <p className="text-lg font-bold text-neutral-900">{selHeat.sowNumber}</p>
                        <p className="text-sm font-medium text-neutral-800">{selectedEvent.secondary}</p>
                        {selHeat.state !== 'done' && (
                          <p className={`text-sm font-semibold ${selHeat.state === 'missed' ? 'text-red-600' : selHeat.state === 'due' ? 'text-blue-700' : 'text-neutral-500'}`}>
                            {t(selHeat.state === 'missed' ? 'heatRowMissed' : selHeat.state === 'due' ? 'heatRowDue' : 'heatRowUpcoming')}
                          </p>
                        )}
                        {selHeatBreeding && selHeat.state !== 'done' && (
                          <p className="text-sm text-neutral-600">
                            {t('heatCalToday', { day: checkDayOf(selHeatBreeding.breedingDate, todayStr) })}
                          </p>
                        )}
                        {selHeat.state !== 'done' && (
                          <p className="text-sm text-neutral-600">
                            {t('heatCalWho', { name: selHeatCaretaker?.name ?? t('heatTaskYou') })}
                          </p>
                        )}
                        {selHeatCheck && (
                          <p className="text-sm text-neutral-600">{t('heatCalDoneBy', { name: selHeatCheck.checkedByName || '—' })}</p>
                        )}
                      </div>
                    )}

                    {selectedEvent.type === 'farrowing' && selBreeding && selectedEvent.tentative && (
                      <p data-testid="cal-farrowing-tentative" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                        {t('expectedFarrowingIfPregnantNote')}
                      </p>
                    )}

                    {selectedEvent.type === 'farrowing' && selBreeding && (
                      <>
                        <div className="flex items-center gap-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                          <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100">
                            <PiggyBank className="size-6 text-emerald-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-lg font-bold text-neutral-900">{selBreeding.sowNumber}</p>
                            <p className="text-sm text-neutral-600">{selBreeding.breed}</p>
                            {selBreedingSow && (
                              <p className="mt-0.5 text-xs text-neutral-400">{selBreedingSow.status}</p>
                            )}
                          </div>
                          {selBreeding.pregnancyStatus && (
                            <span
                              className={`flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                selBreeding.pregnancyStatus === 'confirmed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : selBreeding.pregnancyStatus === 'unsuccessful'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {selBreeding.pregnancyStatus === 'confirmed'
                                ? t('confirmedStatus')
                                : selBreeding.pregnancyStatus === 'unsuccessful'
                                  ? t('unsuccessful')
                                  : t('pendingStatus')}
                            </span>
                          )}
                        </div>
                        {farrowingDayPlanOf(vaccinationRecords, selBreeding.id).length > 0 && (
                          <div
                            data-testid="calendar-farrowing-day-plan"
                            className="flex items-start gap-2.5 rounded-xl border border-pink-100 bg-pink-50 p-3.5"
                          >
                            <Syringe className="mt-0.5 size-4 flex-shrink-0 text-pink-500" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-pink-900">{t('farrowingDayPlanTitle')}</p>
                              {farrowingDayPlanOf(vaccinationRecords, selBreeding.id).map((r) => (
                                <p key={r.id} className="text-sm text-pink-800">
                                  {r.name} · {t('vaxOnFarrowingDay')}
                                </p>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('expectedFarrowingTitle')}</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {formatDate(selBreeding.expectedFarrowingDate)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('gestationDayLabel')}</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {t('dayXofY', {
                                day: gestationDay(selBreeding.breedingDate),
                                total: selBreeding.gestationDays ?? 114,
                              })}
                            </p>
                          </div>
                          <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs text-neutral-500">
                              <span>{t('gestationProgress')}</span>
                              <span className="font-semibold text-emerald-600">
                                {gestationProgress(
                                  gestationDay(selBreeding.breedingDate),
                                  selBreeding.gestationDays,
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{
                                  width: `${gestationProgress(
                                    gestationDay(selBreeding.breedingDate),
                                    selBreeding.gestationDays,
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        {selBreeding.notes && (
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('notes')}</p>
                            <p className="text-sm italic text-neutral-700">&quot;{selBreeding.notes}&quot;</p>
                          </div>
                        )}

                        {selBreedingSow && (
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1.5 text-xs text-neutral-500">{t('sowConditionLabel')}</p>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-medium text-neutral-700">
                                {selBreedingSow.breed || '—'}
                              </span>
                              <span className="text-neutral-300">·</span>
                              <span className="text-xs font-medium text-neutral-700">
                                {selBreedingSow.weight || '—'} kg
                              </span>
                              <span className="text-neutral-300">·</span>
                              <SowStageChip
                                stage={sowStageOf(
                                  breedings.filter((b) => b.sowId === selBreedingSow.id),
                                  todayStr,
                                )}
                              />
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {selectedEvent.type === 'task' && selTask && (() => {
                      // Information hierarchy: the title (+ its status) is the
                      // focus; then the task's own facts; then its description;
                      // then the people — who created, who owns, who completed
                      // it, each from its own field and never inferred from
                      // one another; then the completion notes. Nothing is
                      // rendered for a field the task doesn't have.
                      const description = selTask.description.trim()
                      const completionNotes = (selTask.completionNotes ?? '').trim()
                      const people: Array<{
                        key: string
                        heading: TranslationKey
                        name: string
                        caretaker: boolean
                        Icon: typeof UserPlus
                        iconClass: string
                      }> = []
                      if (selTask.createdByRole === 'caretaker') {
                        people.push({
                          key: 'created',
                          heading: 'createdByHeading',
                          name: selTask.createdByName ?? t('caretakerRoleWord'),
                          caretaker: true,
                          Icon: UserPlus,
                          iconClass: 'text-blue-600',
                        })
                      }
                      // Skipped when it's the same Caretaker who created it.
                      if (selShowAssignedTo && selAssignedCaretakerName) {
                        people.push({
                          key: 'assigned',
                          heading: 'assignedToHeading',
                          name: selAssignedCaretakerName,
                          caretaker: true,
                          Icon: UserCheck,
                          iconClass: 'text-purple-600',
                        })
                      }
                      if (selTask.completed && selTask.completedByRole) {
                        people.push({
                          key: 'completed',
                          heading: 'completedByHeading',
                          name:
                            selTask.completedByRole === 'owner'
                              ? t('youLabel')
                              : (selTask.completedByName ?? t('caretakerRoleWord')),
                          caretaker: selTask.completedByRole === 'caretaker',
                          Icon: CheckCircle2,
                          iconClass: 'text-emerald-600',
                        })
                      }
                      const statusTone =
                        selTaskStatus === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : selTaskStatus === 'overdue'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-blue-50 text-blue-700'
                      return (
                        <>
                          {/* 1. Title — the main focus — with its status. */}
                          <div className={`rounded-xl p-4 ${cfg.bgClass}`}>
                            <p className="text-base font-bold text-neutral-900">{selTask.title}</p>
                            <span
                              aria-label={t('statusLabel')}
                              className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone}`}
                            >
                              {selTaskStatus === 'completed' ? (
                                <CheckCircle2 className="size-3.5 flex-shrink-0" />
                              ) : selTaskStatus === 'overdue' ? (
                                <AlertCircle className="size-3.5 flex-shrink-0" />
                              ) : (
                                <Clock className="size-3.5 flex-shrink-0" />
                              )}
                              {selTaskStatus === 'completed'
                                ? t('filterCompleted')
                                : selTaskStatus === 'overdue'
                                  ? t('overdueLabel')
                                  : t('taskStatusUpcoming')}
                            </span>
                          </div>

                          {/* 2. Task facts. */}
                          <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('dueDate')}</p>
                              <p
                                className={`text-sm font-semibold ${taskOverdue ? 'text-red-600' : 'text-neutral-900'}`}
                              >
                                {formatDate(selTask.dueDate)}
                                {selTask.dueTime ? ` · ${formatTimeString12h(selTask.dueTime)}` : ''}
                              </p>
                            </div>
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('categoryLabel')}</p>
                              <p className={`text-sm font-semibold capitalize ${cfg.textClass}`}>
                                {t(cfg.labelKey)}
                              </p>
                            </div>
                            {selSow && (
                              <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                                <p className="mb-1 text-xs text-neutral-500">{t('relatedSow')}</p>
                                <p className="text-sm font-semibold text-neutral-900">
                                  {selSow.tagId} · {selSow.breed}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* 3. Description. */}
                          {description && (
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('descriptionLabel')}</p>
                              <p className="whitespace-pre-line text-sm text-neutral-700">{description}</p>
                            </div>
                          )}

                          {/* 4. People — Created By → Assigned To → Completed By. */}
                          {people.length > 0 && (
                            <div className="grid grid-cols-2 gap-3">
                              {people.map((person, i) => (
                                <div
                                  key={person.key}
                                  className={`rounded-xl border border-neutral-100 bg-white p-3.5 ${
                                    people.length % 2 === 1 && i === people.length - 1 ? 'col-span-2' : ''
                                  }`}
                                >
                                  <p className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500">
                                    <person.Icon className={`size-3.5 flex-shrink-0 ${person.iconClass}`} />
                                    {t(person.heading)}
                                  </p>
                                  <p className="text-sm font-semibold text-neutral-900">{person.name}</p>
                                  {person.caretaker && (
                                    <p className="text-xs text-neutral-500">{t('caretakerRoleWord')}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* 5. Completion notes — what the completer wrote. */}
                          {selTask.completed && completionNotes && (
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('completionNotesLabel')}</p>
                              <p className="whitespace-pre-line text-sm text-neutral-700">{completionNotes}</p>
                            </div>
                          )}
                        </>
                      )
                    })()}

                    {selectedEvent.type === 'vaccination' && selVaxRecord && (
                      <>
                        <div className={`rounded-xl p-4 ${cfg.bgClass}`}>
                          <p className="text-base font-bold text-neutral-900">{selVaxRecord.name}</p>
                          {selVaxRecord.task && (
                            <p data-testid="cal-vax-assigned" className="mt-1 text-xs font-medium text-teal-700">
                              {t('vaxRecordAssignedTo', {
                                name: selVaxRecord.task.assigneeName ?? t('caretakerRoleWord'),
                                date: formatDate(selVaxRecord.task.dueDate),
                              })}
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('relatedSow')}</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {selVaxSow
                                ? selVaxRecord.type === 'piglet'
                                  ? `${selVaxSow.tagId} · ${t('vaxPigletViewLabel')}`
                                  : `${selVaxSow.tagId} · ${selVaxSow.breed}`
                                : '—'}
                            </p>
                          </div>

                          {/* Gestation context — same calculation and
                              wording as VaccinationTab's own Gestation
                              Summary panel, including its history branch
                              (an already-farrowed cycle shows actual
                              farrowing/gestation instead of a meaningless
                              today-relative day count). Omitted entirely
                              when the record has no breedingId to resolve
                              (a no-cycle sow record). */}
                          {selVaxBreeding && selVaxRecord.type === 'sow' && selVaxGestation && (
                            selVaxBreeding.completed ? (
                              <>
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxActualFarrowingLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">
                                    {formatDate(selVaxBreeding.farrowingDate)}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxActualGestationLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">
                                    {selVaxBreeding.farrowingDate
                                      ? t('vaxDaysCountLabel', {
                                          n: daysBetween(selVaxBreeding.breedingDate, selVaxBreeding.farrowingDate),
                                        })
                                      : '—'}
                                  </p>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxGestationLabel')}</p>
                                  <p className="text-sm font-semibold text-emerald-700">
                                    {t('vaxGestationValueLabel', {
                                      day: selVaxGestation.gestationDay,
                                      total: selVaxGestation.gestationLength,
                                      week: selVaxGestation.gestationWeek,
                                    })}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxDaysToFarrowingLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">
                                    {selVaxGestation.daysToFarrowing === null
                                      ? '—'
                                      : selVaxGestation.daysToFarrowing > 0
                                        ? t('vaxDaysCountLabel', { n: selVaxGestation.daysToFarrowing })
                                        : selVaxGestation.daysToFarrowing === 0
                                          ? t('vaxTodayExclaim')
                                          : t('vaxDaysOverdueLabel', { n: -selVaxGestation.daysToFarrowing })}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxPhaseLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">
                                    {selVaxGestation.phase === 'before'
                                      ? t('beforeFarrowingPhase')
                                      : selVaxGestation.phase === 'farrowing'
                                        ? t('farrowingPhase')
                                        : selVaxGestation.phase === 'overdue'
                                          ? t('overdueLabel')
                                          : '—'}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxExpFarrowingLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">
                                    {formatDate(selVaxBreeding.expectedFarrowingDate)}
                                  </p>
                                </div>
                              </>
                            )
                          )}

                          {/* Piglet age context — same calculation as
                              VaccinationTab's own Litter Info panel. A
                              piglet record's breeding is always completed
                              by definition (the litter already farrowed),
                              so there's no active/historical branch here. */}
                          {selVaxBreeding && selVaxRecord.type === 'piglet' && selVaxPigletAge && (
                            <>
                              <div className="rounded-xl bg-neutral-50 p-3.5">
                                <p className="mb-1 text-xs text-neutral-500">{t('vaxPigletAgeLabel')}</p>
                                <p className="text-sm font-semibold text-pink-700">
                                  {t('vaxPigletAgeValueLabel', {
                                    day: selVaxPigletAge.ageInDays,
                                    week: selVaxPigletAge.ageInWeeks,
                                  })}
                                </p>
                              </div>
                              <div className="rounded-xl bg-neutral-50 p-3.5">
                                <p className="mb-1 text-xs text-neutral-500">{t('vaxFarrowingDateLabel')}</p>
                                <p className="text-sm font-semibold text-neutral-900">
                                  {formatDate(selVaxBreeding.farrowingDate)}
                                </p>
                              </div>
                            </>
                          )}

                          {/* Timing — the slot this record was created from
                              (SOW_COLS/PIGLET_COLS label), via the existing
                              timingLabelOf helper — never a second/hardcoded
                              label set. Omitted for a true custom record
                              (no timingKey at all). */}
                          {selVaxTimingLabel && (
                            <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('vaxTimingLabel')}</p>
                              <p className="text-sm font-semibold text-neutral-900">{selVaxTimingLabel}</p>
                            </div>
                          )}

                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('scheduledDateLabel')}</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {formatDate(selVaxRecord.scheduledDate)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">{t('statusLabel')}</p>
                            {/* The one shared status (same words as the Vaccination card). */}
                            {(() => {
                              const status = vaxRecordStatus(selVaxRecord, {
                                today: todayStr,
                                completableFrom: selVaxCompletableFrom,
                              })
                              const tone =
                                status.kind === 'done'
                                  ? 'text-emerald-600'
                                  : status.kind === 'overdue'
                                    ? 'text-red-600'
                                    : status.kind === 'today' || status.kind === 'dueSoon'
                                      ? 'text-amber-700'
                                      : 'text-neutral-600'
                              return (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <div
                                    data-testid="calendar-vax-status"
                                    className={`flex items-center gap-1.5 text-sm font-semibold ${tone}`}
                                  >
                                    {status.kind === 'done' ? (
                                      <CheckCircle2 className="size-4 flex-shrink-0" />
                                    ) : (
                                      <Clock className="size-4 flex-shrink-0" />
                                    )}
                                    {vaxStatusLabel(status, t)}
                                  </div>
                                  {status.canDoEarly && (
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                      {t('vaxCanDoEarly')}
                                    </span>
                                  )}
                                </div>
                              )
                            })()}
                          </div>
                          {selVaxRecord.completed && (
                            <>
                              <div className="rounded-xl bg-neutral-50 p-3.5">
                                <p className="mb-1 text-xs text-neutral-500">{t('vaxCompletedDateLabel')}</p>
                                <p className="text-sm font-semibold text-neutral-900">
                                  {formatDate(selVaxRecord.completedDate)}
                                </p>
                              </div>
                              {selVaxRecord.completedBy && (
                                <div className="rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxCompletedByLabel')}</p>
                                  <p className="text-sm font-semibold text-neutral-900">{selVaxRecord.completedBy}</p>
                                </div>
                              )}
                              {selVaxRecord.completionNotes && (
                                <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                                  <p className="mb-1 text-xs text-neutral-500">{t('vaxCompletionNotesLabel')}</p>
                                  <p className="text-sm text-neutral-700">{selVaxRecord.completionNotes}</p>
                                </div>
                              )}
                            </>
                          )}
                          {selVaxRecord.notes && (
                            <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">{t('notes')}</p>
                              <p className="text-sm text-neutral-700">{selVaxRecord.notes}</p>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {selectedEvent.type === 'heat' && selHeat ? (
                    <div className="flex flex-wrap justify-end gap-3 px-6 pb-5">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                      {selHeat.state !== 'done' && selHeatBreeding?.pregnancyStatus === 'pending' && (
                        <>
                          <button
                            type="button"
                            data-testid="cal-heat-assign"
                            onClick={() => {
                              setAssigningHeat(selHeatBreeding)
                              setSelectedEvent(null)
                            }}
                            className="rounded-xl border border-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
                          >
                            {t('assignHeatCheck')}
                          </button>
                          {selHeat.state !== 'upcoming' && (
                            <button
                              type="button"
                              data-testid="cal-heat-record"
                              onClick={() => navigate('/gestation', { state: { view: 'awaiting' } })}
                              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                            >
                              <ClipboardCheck className="size-4" /> {t('recordHeatCheck')}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  ) : selectedEvent.type === 'farrowing' && selBreeding ? (
                    <div className="space-y-2 px-6 pb-5">
                      {/* Farrowing is recorded once she's confirmed pregnant;
                       *  until then her check is on Sow in Gestation. Deleting
                       *  a breeding stays there too. */}
                      {selBreeding.pregnancyStatus === 'confirmed' ? (
                        <button
                          type="button"
                          data-testid="cal-farrowed"
                          onClick={() => {
                            setFarrowingFor(selBreeding)
                            setSelectedEvent(null)
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <PiggyBank className="size-4" />
                          {t('farrowed')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="cal-open-awaiting"
                          onClick={() => navigate('/gestation', { state: { view: 'awaiting' } })}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <ClipboardCheck className="size-4" />
                          {t('recordHeatCheck')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                    </div>
                  ) : selectedEvent.type === 'task' && selTask ? (
                    <div className="flex gap-3 px-6 pb-5">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="flex-1 rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCalTaskId(selTask.id)
                          setSelectedEvent(null)
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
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
                              state: { sowId: selTask.sowId, assessTaskId: selTask.id },
                            })
                          }
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <Stethoscope className="size-4" /> {t('doAssessmentButton')}
                        </button>
                      )}
                      {!selTask.completed && selHeatCheckOpen && (
                        <button
                          type="button"
                          data-testid="cal-do-heat-check"
                          onClick={() => navigate('/gestation', { state: { view: 'awaiting' } })}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <ClipboardCheck className="size-4" /> {t('doHeatCheckButton')}
                        </button>
                      )}
                      {!selTask.completed && !selNeedsAssessment && !selHeatCheckOpen && (
                        <button
                          type="button"
                          onClick={handleMarkTaskDone}
                          disabled={busy}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <CheckCircle2 className="size-4" /> {t('markDone')}
                        </button>
                      )}
                      {selTask.completed && selTask.completedByRole === 'owner' && (
                        <button
                          type="button"
                          onClick={handleUndoTaskCompletion}
                          disabled={busy}
                          className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <RotateCcw className="size-4" /> {t('reopenTaskButton')}
                        </button>
                      )}
                    </div>
                  ) : selectedEvent.type === 'vaccination' && selVaxRecord && !selVaxWritable ? (
                    <div className="space-y-3 px-6 pb-5">
                      <p
                        data-testid="vax-calendar-view-only"
                        className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-blue-800"
                      >
                        {t('vaxViewOnlyNote')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                    </div>
                  ) : selectedEvent.type === 'vaccination' && selVaxRecord ? (
                    <div className="grid grid-cols-2 gap-2 px-6 pb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVaxRecordId(selVaxRecord.id)
                          setSelectedEvent(null)
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        <Edit className="size-4" /> {t('edit')}
                      </button>
                      {selVaxRecord.completed ? (
                        <button
                          type="button"
                          onClick={handleUndoVaxRecord}
                          disabled={busyVaxId === selVaxRecord.id}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 py-2.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <RotateCcw className="size-4" /> {t('undoCompletion')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleCompleteVaxRecord}
                          disabled={busyVaxId === selVaxRecord.id || selVaxNotYetCompletable}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
                        >
                          <CheckCircle2 className="size-4" />{' '}
                          {selVaxNotYetCompletable && selVaxCompletableFrom
                            ? t('vaxCompletableFromLabel', { date: formatDate(selVaxCompletableFrom) })
                            : t('markDone')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingVaxId(selVaxRecord.id)}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
                      >
                        <Trash2 className="size-4" /> {t('delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="flex items-center justify-center rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                    </div>
                  ) : (
                    <div className="px-6 pb-5">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(null)}
                        className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        {t('close')}
                      </button>
                    </div>
                  )}
                </>
              )
            })()}
          </div>
        </div>
      )}

      {editingCalTask && (
        <EditTaskModal
          task={editingCalTask}
          sows={sows}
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">{t('deleteRecordConfirmTitle')}</h3>
                <p className="text-sm leading-relaxed text-neutral-500">{t('deleteRecordConfirmMessage')}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingVaxId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteVaxRecord}
                disabled={busyVaxId === deletingVaxId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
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
    event.type === 'task'
      ? taskStatus({ completed: event.completed ?? false, dueDate: event.date })
      : event.type === 'heat'
        ? event.completed
          ? 'completed'
          : event.heat?.state === 'missed'
            ? 'overdue'
            : null
        : null
  const completed = status === 'completed'
  const overdue = status === 'overdue'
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
        <div className="flex items-center gap-1.5">
          <p
            className={`truncate text-sm font-bold ${
              completed ? 'text-neutral-500 line-through' : 'text-neutral-900'
            }`}
          >
            {event.primary}
          </p>
          {overdue && (
            <span className="flex-shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-600">
              {t(event.type === 'heat' ? 'heatRowMissed' : 'overdueBadge')}
            </span>
          )}
        </div>
        {completed ? (
          <span className="mt-0.5 inline-block rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
            {t('filterCompleted')}
          </span>
        ) : (
          <span
            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.badgeClass}`}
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
