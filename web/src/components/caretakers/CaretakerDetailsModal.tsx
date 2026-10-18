import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Clock,
  Edit,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  UserPlus,
  UserX,
  X,
} from 'lucide-react'
import { CaretakerAvatar, CaretakerStats, CaretakerStatusPill, ProgressRing } from './CaretakerSummary'
import { summarizeTasks } from '../../lib/caretakerTasks'
import { toast } from 'sonner'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EditTaskModal } from '../tasks/EditTaskModal'
import { FooterButton, KindChip, SowTag, StatusPill, type CardStatus } from '../tasks/TaskCardParts'
import { VaxPlanTaskChip } from '../tasks/VaxPlanTaskPicker'
import { HealthIcon } from '../icons/HealthIcon'
import { caretakerApi } from '../../lib/api/caretakers'
import { taskApi } from '../../lib/api/tasks'
import { formatDate, formatLongDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import { sortByCompletedDesc, taskStatus } from '../../lib/taskCategories'
import { isHealthAssessmentTask } from '../../lib/healthAssessmentTasks'
import { isHeatCheckTask } from '../../lib/heatCheckTasks'
import { canBeAssessed } from '../../lib/taskSowEligibility'
import { sowListGroupOf } from '../../lib/vaccinationTimeline'
import { SOW_LIST_GROUPS } from '../../lib/sowListGroups'
import { useSowStages } from '../../hooks/useSowStages'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  /** All the farm's sows (their sows, and each task's sow). */
  sows: Sow[]
  /** Their tasks, open and done. */
  tasks: Task[]
  breedings: Breeding[]
  /** A notification's task — scrolled to and outlined for a moment. */
  focusTaskId?: string | null
  onClose: () => void
  onManageSows: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onRemove: () => void
  onTaskChanged: (task: Task) => void
  onTaskDeleted: (taskId: string) => void
  onCaretakerChanged: (caretaker: Caretaker) => void
}

/** The right column: open tasks, or the done ones. */
type WorkTab = 'open' | 'history'

/** Sows shown before "Show all". */
const SOWS_SHOWN = 3
/** Done tasks shown before "Show older". */
const HISTORY_SHOWN = 5

/** Undo (blue) / Delete (red) in the history — small text buttons, coloured
 *  by what they do. */
const HISTORY_BUTTON =
  'flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60'
const UNDO_LOOK = 'border-blue-100 bg-blue-50 text-blue-700 hover:border-blue-200 hover:bg-blue-100'
const DELETE_LOOK = 'border-red-100 bg-red-50 text-red-600 hover:border-red-200 hover:bg-red-100 hover:text-red-700'

/** Edit / Delete on an open task — same size; Delete red. */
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
      className="flex w-full items-center justify-center gap-1 border-t border-neutral-100 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50/60"
    >
      {expanded ? t('showLess') : collapsedLabel}
      {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
    </button>
  )
}

/** A translated line with one word picked out: the {name} (or {you}) slot
 *  in green, the rest muted. */
function Highlighted({ text, slot, value, testId }: { text: string; slot: string; value: string; testId?: string }) {
  const [before, after = ''] = text.split(`{${slot}}`)
  return (
    <p data-testid={testId} className="mt-0.5 truncate text-xs text-neutral-500">
      {before}
      <span className="font-medium text-emerald-700">{value}</span>
      {after}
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
 * Caretaker Details — a wide popup over the Caretaker page. On top, the
 * profile band (as on their card: status, ring of tasks done, the numbers;
 * Remove at the right). Below, two columns: about them (assigned sows with
 * their stages, the permission switches) and their work (Open tasks |
 * History, with Give My Task and New Task). Stacks on small screens.
 */
export function CaretakerDetailsModal({
  caretaker,
  sows,
  tasks,
  breedings,
  focusTaskId,
  onClose,
  onManageSows,
  onAssignTask,
  onCreateTask,
  onRemove,
  onTaskChanged,
  onTaskDeleted,
  onCaretakerChanged,
}: Props) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const stageOf = useSowStages(breedings)
  const today = getTodayString()
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)
  const [savingPermission, setSavingPermission] = useState(false)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  const [allSows, setAllSows] = useState(false)
  const [allHistory, setAllHistory] = useState(false)
  const [workTab, setWorkTab] = useState<WorkTab>('open')

  const theirSows = sows.filter((s) => !s.archived && s.assignedTo === caretaker.id)
  const openTasks = tasks
    .filter((tk) => !tk.completed)
    .sort((a, b) => `${a.dueDate} ${a.dueTime ?? ''}`.localeCompare(`${b.dueDate} ${b.dueTime ?? ''}`))
  const doneTasks = sortByCompletedDesc(tasks.filter((tk) => tk.completed))
  const sum = summarizeTasks(tasks)
  const shownSows = allSows ? theirSows : theirSows.slice(0, SOWS_SHOWN)
  const shownHistory = allHistory ? doneTasks : doneTasks.slice(0, HISTORY_SHOWN)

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
    const index = doneTasks.findIndex((tk) => tk.id === focusTaskId)
    if (!tasks.some((tk) => tk.id === focusTaskId)) {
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

  async function togglePermission(kind: 'care' | 'pregnancy') {
    const next = kind === 'care' ? !caretaker.canManageCare : !caretaker.canDecidePregnancy
    setSavingPermission(true)
    try {
      const updated =
        kind === 'care'
          ? await caretakerApi.setCarePermission(caretaker.id, next)
          : await caretakerApi.setPregnancyPermission(caretaker.id, next)
      onCaretakerChanged(updated)
      toast.success(
        kind === 'care'
          ? t(next ? 'carePlanningOnToast' : 'carePlanningOffToast', { name: caretaker.name })
          : t(next ? 'decidePregnancyOnToast' : 'decidePregnancyOffToast', { name: caretaker.name }),
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t(kind === 'care' ? 'carePlanningSaveError' : 'decidePregnancySaveError'),
      )
    } finally {
      setSavingPermission(false)
    }
  }

  // "Do health assessment" / "Do heat check": that page, carrying the task.
  function openAssessment(task: Task) {
    navigate('/sow-condition', { state: { sowId: task.sowId, assessTaskId: task.id } })
  }
  function openHeatCheck(task: Task) {
    navigate('/gestation', {
      state: {
        view: 'awaiting',
        heatTask: { id: task.id, sowId: task.sowId, title: task.title, dueDate: task.dueDate, dueTime: task.dueTime },
      },
    })
  }

  // "Completed by Kurtaker on October 8, 2026" / "Completed by you on …" —
  // the person in green (filled in by Highlighted), the date muted.
  function doneLine(task: Task) {
    const date = task.completedAt ? formatLongDate(new Date(task.completedAt)) : ''
    if (task.completedByRole === 'owner') {
      return { text: date ? t('ctCompletedByYouOn', { date }) : t('ctCompletedByYou'), slot: 'you', value: t('ctYouWord') }
    }
    const name = task.completedByName ?? caretaker.name
    return { text: date ? t('completedByNameOnDate', { date }) : t('completedByNameLabel'), slot: 'name', value: name }
  }

  const permissions = [
    {
      kind: 'care' as const,
      on: caretaker.canManageCare === true,
      label: t('carePlanningLabel'),
      help: t(caretaker.canManageCare ? 'carePlanningOnHelp' : 'carePlanningOffHelp'),
    },
    {
      kind: 'pregnancy' as const,
      on: caretaker.canDecidePregnancy === true,
      label: t('decidePregnancyLabel'),
      help: t(caretaker.canDecidePregnancy ? 'decidePregnancyOnHelp' : 'decidePregnancyOffHelp'),
    },
  ]

  /** One open task — the Tasks page's pieces, compact. */
  function renderOpenTask(task: Task) {
    const sow = task.sowId ? sows.find((s) => s.id === task.sowId) : null
    const late = taskStatus(task) === 'overdue'
    const status: CardStatus = late ? 'overdue' : task.dueDate === today ? 'due-today' : 'upcoming'
    const assess = needsAssessment(task)
    const heat = !assess && isHeatCheckTask(task) && Boolean(task.sowId)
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
            disabled={busyTaskId === task.id}
            className="mt-0.5 flex-shrink-0 disabled:opacity-50"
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
              <KindChip category={task.category} />
              {task.vaccinationRecord && <VaxPlanTaskChip plan={task.vaccinationRecord} />}
              {sow && <SowTag label={sow.tagId} truncate />}
            </div>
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
              {assess ? (
                <FooterButton testId={`do-assessment-${task.id}`} onClick={() => openAssessment(task)} icon={<HealthIcon className="size-3.5" />}>
                  {t('doAssessmentButton')}
                </FooterButton>
              ) : heat ? (
                <FooterButton testId={`do-heat-check-${task.id}`} onClick={() => openHeatCheck(task)} icon={<ClipboardCheck className="size-3.5" />}>
                  {t('doHeatCheckButton')}
                </FooterButton>
              ) : (
                <FooterButton
                  testId={`caretaker-mark-done-${task.id}`}
                  onClick={() => void handleMarkDone(task)}
                  disabled={busyTaskId === task.id}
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

  /** One done task — green check, who did it in green, Undo / Delete. */
  function renderDoneTask(task: Task) {
    return (
      <li
        key={task.id}
        id={`caretaker-task-${task.id}`}
        className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
          highlightedTaskId === task.id ? 'bg-emerald-50' : 'hover:bg-neutral-50/70'
        }`}
      >
        <span className="flex size-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
          <Check className="size-4 text-emerald-600" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-neutral-700 line-through decoration-neutral-400">{task.title}</p>
          <Highlighted testId={`history-by-${task.id}`} {...doneLine(task)} />
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          {task.completedByRole === 'owner' && (
            <button
              type="button"
              data-testid={`history-undo-${task.id}`}
              onClick={() => void handleReopen(task)}
              disabled={busyTaskId === task.id}
              title={t('restoreTaskTitle')}
              className={`${HISTORY_BUTTON} ${UNDO_LOOK}`}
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
            className={`${HISTORY_BUTTON} ${DELETE_LOOK}`}
          >
            <Trash2 className="size-3" />
            {t('delete')}
          </button>
        </div>
      </li>
    )
  }

  const tabs: { key: WorkTab; label: string; count: number }[] = [
    { key: 'open', label: t('ctStatOpenTasks'), count: openTasks.length },
    { key: 'history', label: t('taskHistoryLabel'), count: doneTasks.length },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="caretaker-details-title"
        data-testid="caretaker-details"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Title bar — stays put while the content scrolls */}
        <div className="flex flex-shrink-0 items-center gap-3 border-b border-neutral-200 px-6 py-3.5">
          <button
            type="button"
            data-testid="caretaker-details-back"
            onClick={onClose}
            aria-label={t('back')}
            className="rounded-full p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h2 id="caretaker-details-title" className="flex-1 text-lg font-semibold text-neutral-900">
            {t('caretakerDetailsTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <div
          className="flex-1 overflow-y-auto [scrollbar-gutter:stable] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1.5"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
        >
          {/* Profile band — as on their card */}
          <div className="border-b border-emerald-100/70 bg-gradient-to-r from-emerald-50/80 via-emerald-50/30 to-white px-6 py-5">
            <div className="flex items-start gap-4">
              <CaretakerAvatar name={caretaker.name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="truncate text-xl font-semibold text-neutral-900">{caretaker.name}</h3>
                  <CaretakerStatusPill testId="details-status" overdue={sum.overdue} dueToday={sum.dueToday} />
                </div>
                <p className="truncate text-sm text-neutral-500">
                  {caretaker.email}
                  {caretaker.joinedAt && ` · ${t('joinedLabel', { date: formatDate(caretaker.joinedAt) })}`}
                </p>
              </div>
              <button
                type="button"
                data-testid="details-remove"
                onClick={onRemove}
                title={t('removeCaretakerTitle')}
                className="flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2.5 text-xs font-medium text-red-600 transition-colors hover:border-red-100 hover:bg-red-50 hover:text-red-700"
              >
                <UserX className="size-4" />
                <span className="hidden sm:inline">{t('ctRemoveCaretaker')}</span>
              </button>
            </div>
            <div className="mt-4 flex items-center gap-5 rounded-xl border border-emerald-100/70 bg-white/80 px-4 py-3">
              <ProgressRing done={sum.done} total={sum.total} size={64} />
              <div className="min-w-0 flex-1">
                <CaretakerStats
                  sows={theirSows.length}
                  open={openTasks.length}
                  done={doneTasks.length}
                  overdue={sum.overdue}
                  dueToday={sum.dueToday}
                />
                <p className="mt-2 text-xs text-neutral-500">{t('ctTasksDoneOf', { done: sum.done, total: sum.total })}</p>
              </div>
            </div>
          </div>

          {/* About them (left) · their work (right) */}
          <div className="grid grid-cols-1 gap-6 px-6 py-5 md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <aside className="min-w-0 space-y-5">
              {/* Assigned sows */}
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <SectionTitle count={theirSows.length}>{t('assignedSowsLabel')}</SectionTitle>
                  <button
                    type="button"
                    data-testid="details-manage-sows"
                    onClick={onManageSows}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                  >
                    <UserPlus className="size-3.5" />
                    {t('assignSowButton')}
                  </button>
                </div>
                {theirSows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-neutral-200 py-4 text-center text-sm text-neutral-400">
                    {t('noSowsAssignedYet')}
                  </p>
                ) : (
                  <div data-testid="details-sows" className="overflow-hidden rounded-xl border border-neutral-200/70">
                    <ul className="divide-y divide-neutral-100">
                      {shownSows.map((sow) => {
                        const group = SOW_LIST_GROUPS.find((g) => g.group === sowListGroupOf(sow, breedings, today))
                        return (
                          <li key={sow.id} className="flex items-center justify-between gap-3 px-3 py-2">
                            <SowTag label={sow.tagId} truncate />
                            {group && (
                              <span className={`flex flex-shrink-0 items-center gap-1.5 text-xs font-medium ${group.text}`}>
                                <span className={`size-2 rounded-full ${group.dot}`} />
                                {t(group.label)}
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    {theirSows.length > SOWS_SHOWN && (
                      <ListToggle
                        testId="details-sows-toggle"
                        expanded={allSows}
                        collapsedLabel={`${t('showAllSows')} (${theirSows.length})`}
                        onToggle={() => setAllSows((v) => !v)}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* Permissions */}
              <section>
                <div className="mb-2 flex items-center gap-1.5">
                  <SectionTitle>{t('ctTabPermissions')}</SectionTitle>
                  <Shield className="size-3.5 text-neutral-400" />
                </div>
                <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/70">
                  {permissions.map((p) => (
                    <li key={p.kind} className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-neutral-800">{p.label}</div>
                        <div className="mt-0.5 text-xs leading-snug text-neutral-500">{p.help}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={p.on}
                        aria-label={p.label}
                        data-testid={`details-${p.kind}-switch`}
                        disabled={savingPermission}
                        onClick={() => void togglePermission(p.kind)}
                        className={`relative mt-0.5 inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                          p.on ? 'bg-emerald-600' : 'bg-neutral-300'
                        }`}
                      >
                        <span
                          className={`inline-block size-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
                            p.on ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>

            {/* Their work: Open tasks | History */}
            <section className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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
                  <button
                    type="button"
                    onClick={onAssignTask}
                    title={t('ctGiveTaskHint', { name: caretaker.name })}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
                  >
                    <ArrowRightLeft className="size-3.5" />
                    {t('assignTask')}
                  </button>
                  <button
                    type="button"
                    onClick={onCreateTask}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
                  >
                    <Plus className="size-3.5" />
                    {t('newTaskButton')}
                  </button>
                </div>
              </div>

              {workTab === 'open' ? (
                openTasks.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-neutral-200 py-8 text-center text-sm text-neutral-400">
                    {t('noActiveTasks')}
                  </p>
                ) : (
                  <ul className="space-y-2">{openTasks.map(renderOpenTask)}</ul>
                )
              ) : doneTasks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-neutral-200 py-8 text-center text-sm text-neutral-400">
                  {t('noCompletedTasks')}
                </p>
              ) : (
                <div data-testid="details-history" className="overflow-hidden rounded-xl border border-neutral-200/70">
                  <ul className="divide-y divide-neutral-100">{shownHistory.map(renderDoneTask)}</ul>
                  {doneTasks.length > HISTORY_SHOWN && (
                    <ListToggle
                      testId="details-history-toggle"
                      expanded={allHistory}
                      collapsedLabel={t('ctShowOlder', { n: doneTasks.length - HISTORY_SHOWN })}
                      onToggle={() => setAllHistory((v) => !v)}
                    />
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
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
