import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  HandHelping,
  Clock,
  Edit,
  Plus,
  RotateCcw,
  KeyRound,
  Phone,
  Lock,
  StickyNote,
  Shield,
  Trash2,
  UserX,
  X,
} from 'lucide-react'
import { CaretakerAvatar, CtButton } from './CaretakerSummary'
import { TaskStatTiles, type StatKey } from '../tasks/TaskStatTiles'
import { isVaccinationRecordTask } from '../../lib/vaccinationRecordTasks'
import { type BackToCaretaker } from '../../lib/backToCaretaker'
import { toast } from 'sonner'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EditTaskModal } from '../tasks/EditTaskModal'
import { FooterButton, FooterLink, KindChip, SowTag, StatusPill, type CardStatus } from '../tasks/TaskCardParts'
import { HealthIcon } from '../icons/HealthIcon'
import { taskApi } from '../../lib/api/tasks'
import { formatDate, formatLongDate, formatTime12h, formatTimeString12h, getTodayString } from '../../lib/dates'
import { sortByCompletedDesc, taskStatus } from '../../lib/taskCategories'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import { canBeAssessed } from '../../lib/taskSowEligibility'
import { completableFromOf } from '../../lib/vaccinationTimeline'
import { useSowStages } from '../../hooks/useSowStages'
import { useLanguage } from '../../hooks/useLanguage'
import { AuthContext } from '../../context/auth-context'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { PlanWork } from '../../lib/ownerWork'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { OwnerWorkCard } from '../tasks/OwnerWorkCard'
import type { Breeding, Caretaker, Sow, Task, VaccinationRecord } from '../../lib/types'
import { ScrollHint } from '../ui/ScrollHint'

interface Props {
  /** Opened from a tile on their card: that list. */
  initialView?: StatKey
  caretaker: Caretaker
  /** All the farm's sows (their sows, and each task's sow). */
  sows: Sow[]
  /** Their tasks, open and done. */
  tasks: Task[]
  /** Their pen cleaning / pen move for the sows they farrow — their work
   *  without a task, listed and counted with their tasks (as on their phone). */
  penWork?: PlanWork[]
  onPlanChanged?: (record: VaccinationRecord) => void
  breedings: Breeding[]
  /** A notification's task — scrolled to and outlined for a moment. */
  focusTaskId?: string | null
  onClose: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onRemove: () => void
  onTaskChanged: (task: Task) => void
  onTaskDeleted: (taskId: string) => void
}

/** A To do / Completed row: one of their tasks, or a pen job of a sow they farrow. */
type TodoItem = { kind: 'task'; date: string; task: Task } | { kind: 'pen'; date: string; work: PlanWork }
type DoneItem = { kind: 'task'; task: Task } | { kind: 'pen'; work: PlanWork }

/** The right column: open tasks, or the done ones. */
type WorkTab = 'open' | 'history'


/** To do, narrowed like the Tasks page. */
type TodoFilter = 'all' | 'due-today' | 'overdue' | 'upcoming'

/** Done tasks shown before "Show older". */
const HISTORY_SHOWN = 5

/** Delete in the history — a small red text button, always visible. */
const DELETE_BUTTON =
  'flex h-7 items-center gap-1 rounded-lg border border-red-100 bg-white px-2 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-60'

/** Undo in the history — a small blue label (it only shows on tasks the
 *  Owner finished). */
const UNDO_BUTTON =
  'flex h-7 items-center gap-1 rounded-lg border border-blue-100 bg-blue-50 px-2 text-xs font-medium text-blue-700 transition-colors hover:border-blue-200 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60'

/** Edit / Delete icons — same size everywhere; Delete red. */
const ICON_BUTTON = 'flex size-7 items-center justify-center rounded-lg transition-colors'

/** "Show all (7)" ▾ / "Show less" ▴ — the same control under both lists,
 *  inside the list, above a soft border. */
function ListToggle({ expanded, collapsedLabel, onToggle, testId }: {
  expanded: boolean
  collapsedLabel: string
  onToggle: () => void
  testId: string
}) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      data-testid={testId}
      aria-expanded={expanded}
      onClick={onToggle}
      className="flex w-full items-center justify-center gap-1 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50/60"
    >
      {expanded ? t('showLess') : collapsedLabel}
      {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
    </button>
  )
}

/** A translated line with the person picked out on a soft background:
 *  the caretaker's name in green, "you" (the Owner) in blue. */
function Highlighted({
  text,
  slot,
  value,
  time,
  testId,
}: {
  text: string
  slot: string
  value: string
  /** When it was done ("3:57 PM") — the day is the group heading. */
  time?: string
  testId?: string
}) {
  const [before, after = ''] = text.split(`{${slot}}`)
  const look = slot === 'you' ? 'bg-blue-50 text-blue-700 ring-blue-100' : 'bg-emerald-50 text-emerald-700 ring-emerald-100'
  return (
    <p data-testid={testId} className="mt-1 flex min-w-0 items-center text-xs text-neutral-500">
      <span className="whitespace-pre">{before}</span>
      <span data-testid={testId && `${testId}-who`} className={`truncate rounded-md px-1.5 py-0.5 font-medium ring-1 ring-inset ${look}`}>
        {value}
      </span>
      {after && <span className="whitespace-pre">{after}</span>}
      {time && (
        <span data-testid={testId && `${testId}-time`} className="ml-1.5 flex flex-shrink-0 items-center gap-1 text-neutral-400">
          <span aria-hidden="true">·</span>
          <Clock className="size-3" aria-hidden="true" />
          {time}
        </span>
      )}
    </p>
  )
}

/** A section title — plain text with its count. */
function SectionTitle({ children, count }: { children: string; count?: number }) {
  return (
    <h4 className="text-sm font-semibold text-neutral-900">
      {children}
      {count !== undefined && <span className="ml-1 font-normal text-neutral-400">({count})</span>}
    </h4>
  )
}

/**
 * Caretaker Details — a wide popup over the Caretaker page. The top bar is
 * who it is (name, status, email; Remove at the right) and stays in view.
 * Then their workload in one slim row (as on their card), and two columns:
 * about them (assigned sows with their stages, the permission switches) and
 * their work (Open tasks | History by day, with Give My Task and New Task).
 * Stacks on small screens.
 */
export function CaretakerDetailsModal({
  initialView,
  caretaker,
  sows,
  tasks,
  breedings,
  focusTaskId,
  onClose,
  onAssignTask,
  onCreateTask,
  onRemove,
  onTaskChanged,
  onTaskDeleted,
  penWork = [],
  onPlanChanged,
}: Props) {
  const { t } = useLanguage()
  // Optional: only where someone is signed in (the details also open in tests).
  const sendReset = useContext(AuthContext)?.sendReset
  const navigate = useNavigate()
  const stageOf = useSowStages(breedings)
  // "Send reset link": once a minute at most.
  const [resetCooldown, setResetCooldown] = useState(false)
  async function sendResetLink() {
    const email = caretaker.loginEmail
    if (!email || !sendReset || resetCooldown) return
    setResetCooldown(true)
    window.setTimeout(() => setResetCooldown(false), 60_000)
    try {
      await sendReset(email)
      toast.success(t('ctResetLinkSent', { email }))
    } catch (error) {
      setResetCooldown(false)
      toast.error(error instanceof Error ? error.message : t('genericError'))
    }
  }
  const today = getTodayString()
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  const [todoFilter, setTodoFilter] = useState<TodoFilter>(
    initialView && initialView !== 'completed' ? initialView : 'all',
  )
  const [allHistory, setAllHistory] = useState(false)
  const [workTab, setWorkTab] = useState<WorkTab>(initialView === 'completed' ? 'history' : 'open')
  const openTasks = tasks
    .filter((tk) => !tk.completed)
    .sort((a, b) => `${a.dueDate} ${a.dueTime ?? ''}`.localeCompare(`${b.dueDate} ${b.dueTime ?? ''}`))
  const doneTasks = sortByCompletedDesc(tasks.filter((tk) => tk.completed))
  // Their pen jobs (no task — theirs because they farrow her) count with
  // their tasks, as on their phone.
  const penOpen = penWork
    .filter((w) => w.state === 'overdue' || w.state === 'due-today' || w.state === 'upcoming')
    .sort((a, b) => a.date.localeCompare(b.date))
  const penDone = penWork.filter((w) => w.state === 'completed')
  const openCount = openTasks.length + penOpen.length
  const doneCount = doneTasks.length + penDone.length
  // Completed: their done tasks and pen jobs, newest first.
  const doneDay = (it: DoneItem) =>
    it.kind === 'task' ? (it.task.completedAt ?? '').slice(0, 10) : (it.work.record.completedDate ?? '')
  const doneItems: DoneItem[] = [
    ...doneTasks.map((task): DoneItem => ({ kind: 'task', task })),
    ...penDone.map((work): DoneItem => ({ kind: 'pen', work })),
  ].sort((a, b) => doneDay(b).localeCompare(doneDay(a)))
  const shownHistory = allHistory ? doneItems : doneItems.slice(0, HISTORY_SHOWN)
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null)

  // Escape closes; the page behind doesn't scroll.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !editingTask && !deletingTaskId) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose, editingTask, deletingTaskId])

  // A notification's task: shown (older history opened if needed), scrolled
  // to and outlined for a moment.
  useEffect(() => {
    if (!focusTaskId) return
    const index = doneItems.findIndex((it) => (it.kind === 'task' ? it.task.id : it.work.id) === focusTaskId)
    if (!tasks.some((tk) => tk.id === focusTaskId) && !penWork.some((w) => w.id === focusTaskId)) {
      toast.error(t('taskNoLongerAvailable'))
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (index >= 0) setWorkTab('history')
    if (index >= HISTORY_SHOWN) setAllHistory(true)
    setHighlightedTaskId(focusTaskId)
    const frame = requestAnimationFrame(() =>
      document.getElementById(`caretaker-task-${focusTaskId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    )
    const timeout = setTimeout(() => setHighlightedTaskId(null), 2500)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTaskId])

  // A Health Assessment task is done by assessing its sow.
  function needsAssessment(task: Task) {
    if (!isHealthAssessmentTask(task)) return false
    const sow = sows.find((sw) => sw.id === task.sowId)
    return sow ? canBeAssessed(sow, stageOf(sow.id)) : true
  }

  async function handleMarkDone(task: Task) {
    setBusyTaskId(task.id)
    try {
      onTaskChanged(await taskApi.complete(task.id))
      toast.success(t('taskMarkedDoneMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTask'))
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleReopen(task: Task) {
    setBusyTaskId(task.id)
    try {
      onTaskChanged(await taskApi.reopen(task.id))
      toast.success(t('taskMarkedIncomplete'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTask'))
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleDelete() {
    if (!deletingTaskId) return
    const taskId = deletingTaskId
    setBusyTaskId(taskId)
    try {
      await taskApi.remove(taskId)
      onTaskDeleted(taskId)
      toast.success(t('taskDeletedMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteTask'))
    } finally {
      setBusyTaskId(null)
      setDeletingTaskId(null)
    }
  }

  // "Do health assessment" / "Do heat check": that page, carrying the task.
  // ← on that page comes back here, on this task (outlined).
  const backTo = (task: Task): BackToCaretaker => ({ caretakerId: caretaker.id, name: caretaker.name, taskId: task.id })
  function openAssessment(task: Task) {
    navigate('/sow-condition', { state: { sowId: task.sowId, assessTaskId: task.id, backToCaretaker: backTo(task) } })
  }
  function openHeatCheck(task: Task) {
    navigate('/gestation', {
      state: {
        view: 'awaiting',
        heatTask: { id: task.id, sowId: task.sowId, title: task.title, dueDate: task.dueDate, dueTime: task.dueTime },
        backToCaretaker: backTo(task),
      },
    })
  }
  async function togglePen(work: PlanWork) {
    const record = work.record
    setBusyPlanId(record.id)
    try {
      const updated = record.completed
        ? await vaccinationRecordApi.undo(record.id)
        : await vaccinationRecordApi.complete(record.id)
      onPlanChanged?.(updated)
      toast.success(updated.completed ? t('recordMarkedDone') : t('recordUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyPlanId(null)
    }
  }
  function openPenInCare(work: PlanWork) {
    navigate('/care', {
      state: {
        vaxSowId: work.sow.id,
        highlightRecordId: work.record.id,
        backToCaretaker: { caretakerId: caretaker.id, name: caretaker.name, taskId: work.id },
      },
    })
  }
  /** One pen job — the Tasks page's care card (it stays locked: no edit). */
  function renderPen(work: PlanWork) {
    return (
      <li key={work.id} id={`caretaker-task-${work.id}`} data-testid={`pen-work-${work.record.id}`}>
        <OwnerWorkCard
          work={work}
          busy={busyPlanId === work.record.id}
          highlighted={highlightedTaskId === work.id}
          onTogglePlan={() => void togglePen(work)}
          onEditPlan={() => {}}
          onDeletePlan={() => {}}
          onRecordHeat={() => {}}
          onOpen={() => openPenInCare(work)}
        />
      </li>
    )
  }

  // A vaccine / medication / practice task: her Vaccination & Care, the plan outlined.
  function openInCare(task: Task) {
    navigate('/care', {
      state: { vaxSowId: task.sowId, highlightRecordId: task.vaccinationRecordId ?? undefined, backToCaretaker: backTo(task) },
    })
  }

  // When it was done ("October 12, 2026 · 3:57 PM"); nothing if not recorded.
  function doneTime(task: Task): string | undefined {
    const at = task.completedAt ? new Date(task.completedAt) : null
    return at && !Number.isNaN(at.getTime()) ? `${formatLongDate(at)} · ${formatTime12h(at)}` : undefined
  }

  // "Completed by Kurtaker" / "Completed by you" — the person in green
  // (filled in by Highlighted); the day is the group heading above.
  function doneLine(task: Task) {
    if (task.completedByRole === 'owner') {
      return { text: t('ctCompletedByYou'), slot: 'you', value: t('ctYouWord') }
    }
    return { text: t('completedByNameLabel'), slot: 'name', value: task.completedByName ?? caretaker.name }
  }

  // What a caretaker does (always — the Owner plans and decides).
  const canDo: TranslationKey[] = ['ctCanDoTasks', 'ctCanMarkCare', 'ctCanCheckHealth', 'ctCanRecordHeat', 'ctCanFarrow']

  // Her cycle's reference day (farrowing day, or expected) — what a planned
  // vaccine's "can be done from" counts from, as on the Tasks page.
  function cycleRefDate(sowId: string | null): string | null {
    const latest = breedings
      .filter((b) => b.sowId === sowId)
      .sort((a, b) => b.breedingDate.localeCompare(a.breedingDate))[0]
    if (!latest) return null
    return latest.completed && latest.farrowingDate ? latest.farrowingDate : (latest.expectedFarrowingDate ?? null)
  }

  /** Not yet: the day it can be done, and the line that says so (the Tasks
   *  page's own words) — or null when it can be done now. */
  function notYetOf(task: Task, heat: boolean): { date: string; label: string } | null {
    if (heat) {
      return task.dueDate > today ? { date: task.dueDate, label: t('heatCalRecordFrom', { date: formatDate(task.dueDate) }) } : null
    }
    if (isVaccinationRecordTask(task) && task.vaccinationRecord) {
      const from = completableFromOf(task.vaccinationRecord, cycleRefDate(task.sowId))
      return from && from > today ? { date: from, label: t('vaxCompletableFromLabel', { date: formatDate(from) }) } : null
    }
    return null
  }

  /** One open task — the Tasks page's pieces, compact. */
  function renderOpenTask(task: Task) {
    const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
    const late = taskStatus(task) === 'overdue'
    const status: CardStatus = late ? 'overdue' : task.dueDate === today ? 'due-today' : 'upcoming'
    const assess = needsAssessment(task)
    const heat = !assess && isHeatCheckTask(task) && Boolean(task.sowId)
    const notYet = notYetOf(task, heat)
    return (
      <li
        key={task.id}
        id={`caretaker-task-${task.id}`}
        className={`rounded-xl border bg-white p-3 transition-all duration-700 ${
          highlightedTaskId === task.id
            ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400'
            : late
              ? 'border-red-200'
              : 'border-neutral-200/70 hover:border-neutral-300'
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            aria-label={assess ? t('doAssessmentButton') : t('markDone')}
            onClick={() => (assess ? openAssessment(task) : heat ? openHeatCheck(task) : void handleMarkDone(task))}
            disabled={busyTaskId === task.id || Boolean(notYet)}
            className="mt-0.5 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Circle className="size-5 text-neutral-300 hover:text-emerald-600" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-neutral-900">{task.title}</p>
              <div className="flex flex-shrink-0 items-center gap-1">
                <StatusPill status={status} />
                <button
                  type="button"
                  data-testid={`task-edit-${task.id}`}
                  onClick={() => setEditingTask(task)}
                  title={t('editButton')}
                  aria-label={t('editButton')}
                  className={`${ICON_BUTTON} text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800`}
                >
                  <Edit className="size-3.5" />
                </button>
                <button
                  type="button"
                  data-testid={`task-delete-${task.id}`}
                  onClick={() => setDeletingTaskId(task.id)}
                  title={t('deleteTaskTitle')}
                  aria-label={t('deleteTaskTitle')}
                  className={`${ICON_BUTTON} text-red-500 hover:bg-red-50 hover:text-red-700`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <KindChip category={task.vaccinationRecord?.category ?? task.category} />
              {sow && <SowTag label={sow.tagId} truncate />}
            </div>
            {notYet && (
              <p data-testid={`not-yet-${task.id}`} className="mt-1.5 flex items-center gap-1 text-xs text-neutral-500">
                <Lock className="size-3 flex-shrink-0 text-neutral-400" aria-hidden="true" />
                {notYet.label}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-x-1.5 text-xs ${late ? 'text-red-600' : 'text-neutral-500'}`}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {formatDate(task.dueDate)}
                {task.dueTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <Clock className="size-3.5" aria-hidden="true" />
                    {formatTimeString12h(task.dueTime)}
                  </>
                )}
              </span>
              {!assess && !heat && isVaccinationRecordTask(task) && task.sowId && (
                <FooterLink testId={`open-in-care-${task.id}`} onClick={() => openInCare(task)}>
                  {t('openInVaxCare')}
                </FooterLink>
              )}
              {assess ? (
                <FooterButton testId={`do-assessment-${task.id}`} onClick={() => openAssessment(task)} icon={<HealthIcon className="size-3.5" />}>
                  {t('doAssessmentButton')}
                </FooterButton>
              ) : heat ? (
                <FooterButton
                  testId={`do-heat-check-${task.id}`}
                  onClick={() => openHeatCheck(task)}
                  disabled={Boolean(notYet)}
                  icon={<ClipboardCheck className="size-3.5" />}
                >
                  {t('doHeatCheckButton')}
                </FooterButton>
              ) : (
                <FooterButton
                  testId={`caretaker-mark-done-${task.id}`}
                  onClick={() => void handleMarkDone(task)}
                  disabled={busyTaskId === task.id || Boolean(notYet)}
                  icon={<CheckCircle2 className="size-3.5" />}
                >
                  {t('markDone')}
                </FooterButton>
              )}
            </div>
          </div>
        </div>
      </li>
    )
  }

  /** One done task — the To do card, faded: title, a Completed pill, kind and
   *  sow, who did it (on a soft background) with the day and time; Undo
   *  (blue, tasks you finished) and Delete (red). */
  function renderDoneTask(task: Task) {
    const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
    return (
      <li
        key={task.id}
        id={`caretaker-task-${task.id}`}
        data-testid={`done-card-${task.id}`}
        className={`rounded-xl border p-3 transition-colors ${
          highlightedTaskId === task.id
            ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400'
            : 'border-neutral-200/60 bg-neutral-50/70'
        }`}
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-5 flex-shrink-0 text-emerald-500" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-neutral-500">{task.title}</p>
              <StatusPill status="completed" />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 opacity-75">
              <KindChip category={task.vaccinationRecord?.category ?? task.category} />
              {sow && <SowTag label={sow.tagId} truncate />}
            </div>
            {/* Their note on it ("Task done · Add a note"). */}
            {task.completionNotes && (
              <p
                data-testid={`history-note-${task.id}`}
                className="mt-2 flex items-start gap-1.5 rounded-lg border border-emerald-100 bg-white px-2.5 py-1.5 text-sm text-neutral-700"
              >
                <StickyNote className="mt-0.5 size-3.5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
                <span className="min-w-0 whitespace-pre-line break-words">{task.completionNotes}</span>
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Highlighted testId={`history-by-${task.id}`} time={doneTime(task)} {...doneLine(task)} />
              <div className="flex flex-shrink-0 items-center gap-1.5">
                {task.completedByRole === 'owner' && (
                  <button
                    type="button"
                    data-testid={`history-undo-${task.id}`}
                    onClick={() => void handleReopen(task)}
                    disabled={busyTaskId === task.id}
                    title={t('restoreTaskTitle')}
                    className={UNDO_BUTTON}
                  >
                    <RotateCcw className="size-3" />
                    {t('reopenTaskButton')}
                  </button>
                )}
                <button
                  type="button"
                  data-testid={`history-delete-${task.id}`}
                  onClick={() => setDeletingTaskId(task.id)}
                  disabled={busyTaskId === task.id}
                  title={t('deleteTaskTitle')}
                  className={DELETE_BUTTON}
                >
                  <Trash2 className="size-3" />
                  {t('delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </li>
    )
  }

  // To do, narrowed like the Tasks page: all, due today, overdue, upcoming.
  const todoState = (task: Task): TodoFilter =>
    taskStatus(task) === 'overdue' ? 'overdue' : task.dueDate === today ? 'due-today' : 'upcoming'
  const penState = (w: PlanWork): TodoFilter => (w.state === 'overdue' ? 'overdue' : w.state === 'due-today' ? 'due-today' : 'upcoming')
  const todoItems: TodoItem[] = [
    ...openTasks.map((task): TodoItem => ({ kind: 'task', date: task.dueDate, task })),
    ...penOpen.map((work): TodoItem => ({ kind: 'pen', date: work.date, work })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const todoStateOf = (it: TodoItem) => (it.kind === 'task' ? todoState(it.task) : penState(it.work))
  const shownTodo = todoFilter === 'all' ? todoItems : todoItems.filter((it) => todoStateOf(it) === todoFilter)
  const todoFilters: { key: TodoFilter; label: string; count: number }[] = [
    { key: 'all', label: t('filterAllTasks'), count: todoItems.length },
    { key: 'due-today', label: t('filterDueToday'), count: todoItems.filter((it) => todoStateOf(it) === 'due-today').length },
    { key: 'overdue', label: t('taskStatOverdue'), count: todoItems.filter((it) => todoStateOf(it) === 'overdue').length },
    { key: 'upcoming', label: t('filterUpcoming'), count: todoItems.filter((it) => todoStateOf(it) === 'upcoming').length },
  ]

  const tabs: { key: WorkTab; label: string; count: number }[] = [
    { key: 'open', label: t('ctTabToDo'), count: openCount },
    { key: 'history', label: t('taskStatCompleted'), count: doneCount },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="caretaker-details-title"
        data-testid="caretaker-details"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl anim-pop"
      >
        {/* Top bar — who this is, always in view */}
        <div className="flex flex-shrink-0 items-center gap-3 border-b border-emerald-100/60 bg-gradient-to-r from-emerald-50/80 via-emerald-50/30 to-white px-4 py-3 sm:px-6">
          <button
            type="button"
            data-testid="caretaker-details-back"
            onClick={onClose}
            aria-label={t('back')}
            className="rounded-full p-1.5 text-neutral-500 transition-colors hover:bg-white hover:text-neutral-700"
          >
            <ArrowLeft className="size-5" />
          </button>
          <CaretakerAvatar name={caretaker.name} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h2 id="caretaker-details-title" className="truncate text-lg font-semibold text-neutral-900">
                {caretaker.name}
              </h2>
            </div>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-neutral-500">
              <span className="sr-only">{t('caretakerDetailsTitle')} · </span>
              <span className="truncate">{caretaker.loginEmail || caretaker.email}</span>
              {/* Verified: "Forgot password" reaches them. */}
              {caretaker.emailVerified != null && (
                <span
                  data-testid="details-email-verified"
                  className={`flex flex-shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    caretaker.emailVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {caretaker.emailVerified && <Check className="size-2.5" aria-hidden="true" />}
                  {t(caretaker.emailVerified ? 'ctEmailVerified' : 'ctEmailNotVerified')}
                </span>
              )}
              {caretaker.joinedAt && (
                <span className="flex-shrink-0">· {t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}</span>
              )}
            </p>
            {caretaker.phone && (
              <a
                href={`tel:${caretaker.phone.replace(/[^\d+]/g, '')}`}
                data-testid="details-phone"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
              >
                <Phone className="size-3" aria-hidden="true" />
                {caretaker.phone}
              </a>
            )}
          </div>
          {/* Forgot password: the same reset email they'd get themselves. */}
          {caretaker.loginEmail && sendReset && (
            <CtButton
              data-testid="details-send-reset"
              onClick={() => void sendResetLink()}
              disabled={resetCooldown}
              title={t('ctSendResetLinkTitle')}
            >
              <KeyRound />
              <span className="hidden md:inline">{t('ctSendResetLink')}</span>
            </CtButton>
          )}
          <CtButton variant="danger" data-testid="details-remove" onClick={onRemove} title={t('removeCaretakerTitle')}>
            <UserX />
            <span className="hidden md:inline">{t('ctRemoveCaretaker')}</span>
          </CtButton>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 text-neutral-500 transition-colors hover:bg-white hover:text-neutral-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <ScrollHint className="[scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-track]:bg-transparent" style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}>
          {/* Their workload — the Tasks page's stat cards, as on their card.
              Each opens its list below (tap again: all); the shown one has a ring. */}
          <div className="border-b border-neutral-100 px-6 py-4">
            <TaskStatTiles
              counts={{
                'due-today': todoItems.filter((it) => todoStateOf(it) === 'due-today').length,
                overdue: todoItems.filter((it) => todoStateOf(it) === 'overdue').length,
                upcoming: todoItems.filter((it) => todoStateOf(it) === 'upcoming').length,
                completed: doneItems.length,
              }}
              selected={workTab === 'history' ? 'completed' : todoFilter === 'all' ? null : todoFilter}
              onSelect={(key) => {
                if (key === 'completed') {
                  setWorkTab(workTab === 'history' ? 'open' : 'history')
                  setTodoFilter('all')
                  return
                }
                setWorkTab('open')
                setTodoFilter(workTab === 'open' && todoFilter === key ? 'all' : key)
              }}
              testIdOf={(key) => `details-stat-${key}`}
            />
          </div>

          {/* About them (left) · their work (right) */}
          <div className="grid grid-cols-1 gap-6 px-6 py-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <aside className="grid min-w-0 content-start gap-5 md:grid-cols-2 lg:grid-cols-1">
              {/* What they can do — read-only: they record, you plan and decide */}
              <section data-testid="details-can-do">
                <div className="mb-2 flex h-9 items-center gap-1.5">
                  <SectionTitle>{t('ctCanTitle', { name: caretaker.name })}</SectionTitle>
                  <Shield className="size-3.5 text-neutral-400" />
                </div>
                <div className="overflow-hidden rounded-xl border border-neutral-200/70">
                  <ul className="space-y-2 p-3">
                    {canDo.map((key) => (
                      <li key={key} className="flex items-start gap-2 text-sm text-neutral-700">
                        <CheckCircle2 className="mt-0.5 size-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
                        {t(key)}
                      </li>
                    ))}
                  </ul>
                  <p className="flex items-start gap-2 border-t border-neutral-100 bg-neutral-50/70 px-3 py-2.5 text-xs leading-snug text-neutral-500">
                    <Lock className="mt-0.5 size-3.5 flex-shrink-0 text-neutral-400" aria-hidden="true" />
                    {t('ctOnlyOwner')}
                  </p>
                </div>
              </section>
            </aside>

            {/* Their work: Open tasks | History */}
            <section className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div role="tablist" className="flex rounded-lg bg-neutral-100 p-0.5">
                  {tabs.map((tb) => (
                    <button
                      key={tb.key}
                      type="button"
                      role="tab"
                      aria-selected={workTab === tb.key}
                      data-testid={`details-tab-${tb.key}`}
                      onClick={() => setWorkTab(tb.key)}
                      className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                        workTab === tb.key ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      {tb.label}
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-semibold ${
                          workTab === tb.key ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-200/70 text-neutral-500'
                        }`}
                      >
                        {tb.count}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <CtButton onClick={onAssignTask} title={t('ctGiveTaskHint', { name: caretaker.name })}>
                    <HandHelping />
                    {t('assignTask')}
                  </CtButton>
                  <CtButton variant="primary" onClick={onCreateTask}>
                    <Plus />
                    {t('newTaskButton')}
                  </CtButton>
                </div>
              </div>

              {workTab === 'open' && todoItems.length > 0 && (
                <div data-testid="details-todo-filters" className="mb-3 flex flex-wrap gap-1.5">
                  {todoFilters.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={todoFilter === f.key}
                      data-testid={`todo-filter-${f.key}`}
                      onClick={() => setTodoFilter(f.key)}
                      className={`flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs transition-colors ${
                        todoFilter === f.key
                          ? 'border-emerald-600 bg-emerald-600 font-semibold text-white'
                          : 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      {f.label}
                      <span className={todoFilter === f.key ? 'text-emerald-100' : 'text-neutral-400'}>{f.count}</span>
                    </button>
                  ))}
                </div>
              )}

              {workTab === 'open' ? (
                shownTodo.length === 0 ? (
                  <p key={workTab} className="anim-page rounded-xl border border-dashed border-neutral-200 py-10 text-center text-sm text-neutral-400">
                    {t('noActiveTasks')}
                  </p>
                ) : (
                  <ul key="open" className="anim-page space-y-2">
                    {shownTodo.map((it) => (it.kind === 'task' ? renderOpenTask(it.task) : renderPen(it.work)))}
                  </ul>
                )
              ) : doneItems.length === 0 ? (
                <p key={workTab} className="anim-page rounded-xl border border-dashed border-neutral-200 py-10 text-center text-sm text-neutral-400">
                  {t('noCompletedTasks')}
                </p>
              ) : (
                <div key="history" data-testid="details-history" className="anim-page">
                  <ul className="space-y-2">
                    {shownHistory.map((it) => (it.kind === 'task' ? renderDoneTask(it.task) : renderPen(it.work)))}
                  </ul>
                  {doneItems.length > HISTORY_SHOWN && (
                    <div className="mt-2 overflow-hidden rounded-xl border border-neutral-200/70">
                      <ListToggle
                        testId="details-history-toggle"
                        expanded={allHistory}
                        collapsedLabel={t('ctShowOlder', { n: doneItems.length - HISTORY_SHOWN })}
                        onToggle={() => setAllHistory((v) => !v)}
                      />
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </ScrollHint>
      </div>

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          sows={sows}
          onClose={() => setEditingTask(null)}
          onUpdated={(updated) => {
            onTaskChanged(updated)
            setEditingTask(null)
          }}
        />
      )}
      {deletingTaskId && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteThisTaskTitle')}
          message={t('deleteTaskWarning')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busyTaskId === deletingTaskId}
          onCancel={() => setDeletingTaskId(null)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </div>
  )
}
