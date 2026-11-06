import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { taskApi } from '../../lib/api/tasks'
import { breedingApi } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { formatDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
import { categoryConfig } from '../../lib/taskCategories'
import { HEAT_CHECK_CATEGORY, heatTaskTitle } from '../../lib/heatCheckTasks'
import { heatCheckTimeOf } from '../../lib/pregnancyCheck'
import { VACCINATION_RECORD_ACTION } from '../../lib/vaccinationRecordTasks'
import { ownerHeatWork, ownerPlanWork, type HeatWork, type PlanWork } from '../../lib/ownerWork'
import { SowStageChip } from '../sows/SowStageChip'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Caretaker, Task, Sow } from '../../lib/types'
import { FieldError, FieldNote } from '../ui/FormNotes'
import { isPenPrep } from '../../lib/vaccinationTimeline'

interface Props {
  /** The farm's sows — to show each item's sow and her stage. */
  sows?: Sow[]
  caretaker: Caretaker
  onClose: () => void
  onAssigned: (tasks: Task[]) => void
}

/** One thing that can be given: my task, my planned care, my heat check. */
type Item =
  | { kind: 'task'; id: string; task: Task }
  | { kind: 'plan'; id: string; work: PlanWork }
  | { kind: 'heat'; id: string; work: HeatWork }

/**
 * Give My Task — hand my work to this caretaker, the same three kinds the
 * Tasks page lists as mine:
 *   - my open tasks no one is doing (PATCH: assigned to them);
 *   - planned care (vaccine / medication / practice) of any sow — a task
 *     for that plan, as "Who will do it?" does;
 *   - heat checks of any sow — a Heat Check task, as the Tasks page's heat
 *     check does.
 * Her pen cleaning / pen move isn't listed: it goes with whoever farrows her
 * (the server refuses it alone) — a note says where to change that.
 * No sow assignment any more: any caretaker can be given any sow's work.
 */
export function AssignTaskModal({ caretaker, sows = [], onClose, onAssigned }: Props) {
  const { t } = useLanguage()
  const stageOf = useSowStages()
  const sowOf = (id: string | null | undefined) => sows.find((s) => s.id === id) ?? null
  const [items, setItems] = useState<Item[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  // Pen cleaning / pen move left out of the list (they go with who farrows her).
  const [penPrepLeftOut, setPenPrepLeftOut] = useState(false)

  useEffect(() => {
    let cancelled = false
    const today = getTodayString()
    Promise.all([
      taskApi.list(),
      // Planned care and heat checks are extra: the list still works without them.
      breedingApi.list().catch(() => []),
      vaccinationRecordApi.list().catch(() => []),
      pregnancyCheckApi.list().catch(() => []),
      taskApi.listCaretakerManagement().catch(() => [] as Task[]),
    ])
      .then(([mine, breedings, plans, checks, caretakerTasks]) => {
        if (cancelled) return
        const open = (w: { state: string }) => w.state !== 'completed' && w.state !== 'ended'
        const planWork = ownerPlanWork(plans, sows, breedings, today).filter((w) => open(w) && w.writable)
        setPenPrepLeftOut(planWork.some((w) => isPenPrep(w.record)))
        setItems([
          ...mine
            .filter((task) => !task.assignedTo && !task.completed)
            .map((task): Item => ({ kind: 'task', id: `task-${task.id}`, task })),
          ...planWork
            .filter((w) => !isPenPrep(w.record))
            .map((work): Item => ({ kind: 'plan', id: work.id, work })),
          ...ownerHeatWork(breedings, checks, [...mine, ...caretakerTasks], today)
            .filter((w) => open(w))
            .map((work): Item => ({ kind: 'heat', id: work.id, work })),
        ])
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function toggle(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  /** Give one item: my task changes hands; plans and heat checks become tasks. */
  function give(item: Item): Promise<Task> {
    if (item.kind === 'task') return taskApi.update(item.task.id, { assignedTo: caretaker.id })
    const today = getTodayString()
    if (item.kind === 'plan') {
      const record = item.work.record
      return taskApi.create({
        title: record.name,
        description: '',
        category: 'vaccination',
        sowId: record.sowId,
        dueDate: record.scheduledDate ?? today,
        dueTime: '09:00',
        assignedTo: caretaker.id,
        action: VACCINATION_RECORD_ACTION,
        vaccinationRecordId: record.id,
      })
    }
    const heat = item.work.heat
    return taskApi.create({
      title: heatTaskTitle(t, heat.sowNumber, heat.round),
      description: '',
      category: HEAT_CHECK_CATEGORY,
      dueDate: heat.from > today ? heat.from : today,
      dueTime: heatCheckTimeOf(undefined),
      assignedTo: caretaker.id,
      sowId: heat.sowId,
      action: 'heat_check',
    })
  }

  // Pressed with nothing picked: say so in red, right above the button.
  const [nonePicked, setNonePicked] = useState(false)

  async function handleAssign() {
    if (selectedIds.length === 0) {
      setNonePicked(true)
      return
    }
    const chosen = items.filter((it) => selectedIds.includes(it.id))
    if (chosen.length === 0) return
    setSubmitting(true)
    try {
      const updated = await Promise.all(chosen.map(give))
      toast.success(
        updated.length > 1 ? t('tasksAssignedSuccessCount', { n: updated.length }) : t('taskAssignedSuccess'),
      )
      onAssigned(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotAssignTask'))
    } finally {
      setSubmitting(false)
    }
  }

  /** What each row shows: title, when and kind, and the sow. */
  function rowOf(item: Item) {
    if (item.kind === 'task') {
      const { task } = item
      return {
        title: task.title,
        when: `${formatDate(task.dueDate)}${task.dueTime ? t('atTime', { time: formatTimeString12h(task.dueTime) }) : ''}`,
        kind: t(categoryConfig(task.category).labelKey),
        sowId: task.sowId,
      }
    }
    if (item.kind === 'plan') {
      return {
        title: item.work.record.name,
        when: formatDate(item.work.date),
        kind: t(categoryConfig('vaccination').labelKey),
        sowId: item.work.sow.id,
      }
    }
    return {
      title: heatTaskTitle(t, item.work.heat.sowNumber, item.work.heat.round),
      when: formatDate(item.work.date),
      kind: t(categoryConfig(HEAT_CHECK_CATEGORY).labelKey),
      sowId: item.work.heat.sowId,
    }
  }

  const groups: { kind: Item['kind']; label: TranslationKey }[] = [
    { kind: 'task', label: 'ctGiveGroupTasks' },
    { kind: 'plan', label: 'ctGiveGroupPlans' },
    { kind: 'heat', label: 'ctGiveGroupHeat' },
  ]

  return (
    <Modal open onClose={onClose} title={t('giveTasksTitle', { name: caretaker.name })} description={caretaker.email}>
      <div className="space-y-4 p-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-8 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingTasks')}
          </div>
        )}

        {status === 'error' && <p className="py-8 text-center text-sm text-neutral-600">{t('couldNotLoadTasks')}</p>}

        {status === 'ready' && (
          <>
            <p className="text-sm text-neutral-500">{t('selectTasksToAssignHint', { name: caretaker.name })}</p>

            {items.length === 0 ? (
              <p className="rounded-xl bg-neutral-50 py-8 text-center text-sm text-neutral-400">
                {t('unassignedTasksEmpty', { name: caretaker.name })}
              </p>
            ) : (
              <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
                {groups.map((g) => {
                  const inGroup = items.filter((it) => it.kind === g.kind)
                  if (inGroup.length === 0) return null
                  return (
                    <section key={g.kind} data-testid={`give-group-${g.kind}`}>
                      <h3 className="mb-2 text-sm font-semibold text-neutral-900">
                        {t(g.label)} <span className="font-normal text-neutral-400">({inGroup.length})</span>
                      </h3>
                      <ul className="space-y-2">
                        {inGroup.map((item) => {
                          const selected = selectedIds.includes(item.id)
                          const row = rowOf(item)
                          const sow = sowOf(row.sowId)
                          const stage = row.sowId ? stageOf(row.sowId) : null
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                data-testid={`give-item-${item.id}`}
                                onClick={() => toggle(item.id)}
                                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                                  selected ? 'border-emerald-500 bg-emerald-50' : 'border-neutral-200 hover:bg-neutral-50'
                                }`}
                              >
                                <div
                                  className={`mt-0.5 flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                                    selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                                  }`}
                                >
                                  {selected && <Check className="size-2.5 text-white" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium text-neutral-900">{row.title}</div>
                                  <div className="text-xs text-neutral-500">
                                    {row.when} · {row.kind}
                                  </div>
                                  {sow && (
                                    <div className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600">
                                      <span className="font-medium">{sow.tagId}</span>
                                      {stage && <SowStageChip stage={stage} size="sm" />}
                                    </div>
                                  )}
                                </div>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  )
                })}
              </div>
            )}

            {penPrepLeftOut && (
              <FieldNote tone="tip" testId="give-pen-prep-note">
                {t('givePenPrepNote')}
              </FieldNote>
            )}

            <FieldError error={nonePicked && selectedIds.length === 0 && t('pickAtLeastOneTask')} testId="give-none-picked" />
            <Button
              type="button"
              fullWidth
              size="lg"
              loading={submitting}
              onClick={() => void handleAssign()}
            >
              {t('assignSelectedButton', { name: caretaker.name, n: selectedIds.length })}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
