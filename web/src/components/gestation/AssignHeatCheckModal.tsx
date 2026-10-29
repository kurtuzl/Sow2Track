import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { checkStatusOf, attemptChecks, type OpenHeatTask, type PregnancyCheck, heatCheckTimeOf } from '../../lib/pregnancyCheck'
import { HEAT_CHECK_CATEGORY, heatRoundOfDue, heatTaskTitle } from '../../lib/heatCheckTasks'
import type { Breeding, Caretaker, Sow } from '../../lib/types'
import { WhoPicker } from '../tasks/WhoPicker'
import { FieldError } from '../ui/FormNotes'
import { useFormCheck } from '../../hooks/useFormCheck'

interface AssignHeatCheckModalProps {
  breeding: Breeding
  sow: Sow | undefined
  checks: PregnancyCheck[]
  /** Her open Heat Check tasks — one per heat check (1st / 2nd). */
  openTasks?: OpenHeatTask[]
  onClose: () => void
  onCreated?: () => void
  /** The farm's Heat Check Time (hour) — the task's time. */
  heatHour?: number
}

/** "Give to caretaker": the caretaker you pick (any active caretaker of the
 *  farm) gets the 1st heat check, the 2nd, or both — one task each ("1st
 *  heat check - Bella"), due on its window's first day. Not given = the
 *  Owner checks her (it's already on their Tasks page), so there's no "Me"
 *  here. Recording that heat check completes its task. */
export function AssignHeatCheckModal({ breeding, checks, openTasks = [], onClose, onCreated, heatHour }: AssignHeatCheckModalProps) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const status = checkStatusOf(breeding.breedingDate, attemptChecks(checks, breeding.id, breeding.breedingDate), today)
  // Each heat check: its window, and whether it can still be given (not
  // passed, not done, not already someone's task).
  const ended = ['heat-seen', 'scan-pregnant', 'no-return'].includes(status.phase)
  const rounds = ([1, 2] as const).map((round) => {
    const window = round === 1 ? status.windows.first : status.windows.second
    const task = openTasks.find((o) => (o.round ?? heatRoundOfDue(breeding.breedingDate, o.dueDate)) === round) ?? null
    const done = round === 1 ? !['before-first', 'first-due'].includes(status.phase) : ended
    const passed = window.to < today
    return { round, window, task, open: !task && !done && !passed, passed: passed || done }
  })
  const [caretakers, setCaretakers] = useState<Caretaker[] | null>(null)
  // Both ticked when both can be given.
  const [picked, setPicked] = useState<Set<1 | 2>>(() => new Set(rounds.filter((r) => r.open).map((r) => r.round)))
  const [saving, setSaving] = useState(false)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')

  useEffect(() => {
    let alive = true
    caretakerApi
      .list()
      .then((list) => alive && setCaretakers(list))
      .catch(() => alive && setCaretakers([]))
    return () => {
      alive = false
    }
  }, [])

  const active = (caretakers ?? []).filter((c) => c.status === 'active')
  // The one picked — the first by default when there's just one.
  const [pickedId, setPickedId] = useState('')
  const caretaker = active.find((c) => c.id === pickedId) ?? (active.length === 1 ? active[0] : null)

  // What needs fixing — red on its field once Save is pressed.
  const check = useFormCheck()
  const problems = {
    who: !caretaker && t('chooseWhoDoesIt'),
    rounds: picked.size === 0 && t('assignHeatPickOne'),
  }

  async function create() {
    if (!check.passes(Object.values(problems)) || !caretaker) return
    setSaving(true)
    try {
      // One task per heat check picked, due on its window's first day.
      for (const r of rounds) {
        if (!r.open || !picked.has(r.round)) continue
        await taskApi.create({
          title: heatTaskTitle(t, breeding.sowNumber, r.round),
          description: '',
          category: HEAT_CHECK_CATEGORY,
          dueDate: r.window.from > today ? r.window.from : today,
          // The farm's Heat Check Time (Settings).
          dueTime: heatCheckTimeOf(heatHour),
          assignedTo: caretaker.id,
          sowId: breeding.sowId,
          action: 'heat_check',
        })
      }
      toast.success(t('heatCheckTaskCreated'))
      onCreated?.()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('assignHeatCheck')} description={breeding.sowNumber}>
      <div className="space-y-5 p-6" data-testid="assign-heat-check-form">
        <div>
          {caretakers === null ? (
            <p className="text-sm text-neutral-400">…</p>
          ) : active.length > 0 ? (
            <div data-testid="assign-heat-caretaker" data-invalid={check.show(problems.who) ? true : undefined}>
              <WhoPicker
                caretakers={active.map((c) => ({ id: c.id, name: c.name }))}
                value={caretaker?.id ?? ''}
                onChange={setPickedId}
                allowMe={false}
              />
              <FieldError error={check.show(problems.who)} />
            </div>
          ) : (
            <p data-testid="assign-heat-no-caretaker" className="text-sm text-neutral-500">
              {t('heatNoCaretakerNote')}
            </p>
          )}
        </div>
        <fieldset data-testid="assign-heat-rounds" data-invalid={check.show(problems.rounds) ? true : undefined}>
          <legend className="mb-2 text-sm font-medium text-neutral-700">{t('assignHeatWhich')}</legend>
          <div className="space-y-2">
            {rounds.map((r) => (
              <label
                key={r.round}
                data-testid={`assign-heat-round-${r.round}`}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                  r.open ? 'cursor-pointer border-neutral-200 hover:bg-neutral-50' : 'border-neutral-100 bg-neutral-50 text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-600"
                  disabled={!r.open}
                  checked={r.open && picked.has(r.round)}
                  onChange={(e) =>
                    setPicked((now) => {
                      const next = new Set(now)
                      if (e.target.checked) next.add(r.round)
                      else next.delete(r.round)
                      return next
                    })
                  }
                />
                <span className="min-w-0 flex-1">
                  <span className={`block font-medium ${r.open ? 'text-neutral-900' : ''}`}>
                    {t(r.round === 2 ? 'heatRowSecond' : 'heatRowFirst')}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {r.task
                      ? t('assignHeatHasTask', { name: r.task.assignedTo ? r.task.assigneeName || '—' : t('heatTaskYou') })
                      : r.passed
                        ? t('assignHeatPassed')
                        : `${short(r.window.from)} – ${short(r.window.to)}`}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <FieldError error={check.show(problems.rounds)} />
        </fieldset>
        <p className="text-xs text-neutral-500">{t('heatCheckTaskHelp')}</p>
        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={saving || active.length === 0 || !rounds.some((r) => r.open)}
              loading={saving}
              onClick={() => void create()}
              data-testid="create-heat-check-task"
            >
              {t('heatWhoChoose')}
            </Button>
            <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
