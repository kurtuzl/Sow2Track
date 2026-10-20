import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { caretakerApi } from '../../lib/api/caretakers'
import { checkStatusOf, attemptChecks, type OpenHeatTask, type PregnancyCheck, heatCheckTimeOf } from '../../lib/pregnancyCheck'
import { HEAT_CHECK_CATEGORY } from '../../lib/heatCheckTasks'
import type { Breeding, Caretaker, Sow } from '../../lib/types'
import { WhoPicker } from '../tasks/WhoPicker'
import { FieldError } from '../ui/FormNotes'
import { useFormCheck } from '../../hooks/useFormCheck'

interface AssignHeatCheckModalProps {
  breeding: Breeding
  sow: Sow | undefined
  checks: PregnancyCheck[]
  /** Her open Heat Check task — one per sow. */
  openTask?: OpenHeatTask | null
  onClose: () => void
  onCreated?: () => void
  /** The farm's Heat Check Time (hour) — the task's time. */
  heatHour?: number
}

/** "Give to caretaker": a Heat Check task for the caretaker you pick (any
 *  active caretaker of the farm) — due on the next window's first day. Not
 *  given = the Owner checks her (it's already on their Tasks page), so
 *  there's no "Me" here. Recording the check completes it. */
export function AssignHeatCheckModal({ breeding, checks, openTask, onClose, onCreated, heatHour }: AssignHeatCheckModalProps) {
  const { t } = useLanguage()
  const today = getTodayString()
  const status = checkStatusOf(breeding.breedingDate, attemptChecks(checks, breeding.id, breeding.breedingDate), today)
  const nextWindow = ['before-first', 'first-due'].includes(status.phase) ? status.windows.first : status.windows.second
  const [caretakers, setCaretakers] = useState<Caretaker[] | null>(null)
  const [dueDate, setDueDate] = useState(nextWindow.from > today ? nextWindow.from : today)
  const [saving, setSaving] = useState(false)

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
    date: !dueDate && t('pickDate'),
  }

  async function create() {
    if (!check.passes(Object.values(problems)) || !caretaker) return
    setSaving(true)
    try {
      await taskApi.create({
        title: t('heatCheckTaskDefaultTitle', { sow: breeding.sowNumber }),
        description: '',
        category: HEAT_CHECK_CATEGORY,
        dueDate,
        // The farm's Heat Check Time (Settings).
        dueTime: heatCheckTimeOf(heatHour),
        assignedTo: caretaker.id,
        sowId: breeding.sowId,
        action: 'heat_check',
      })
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
        {openTask && (
          <p data-testid="assign-heat-exists" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t('heatCheckTaskExists', {
              name: openTask.assignedTo ? openTask.assigneeName || '—' : t('heatTaskYou'),
              date: openTask.dueDate,
            })}
          </p>
        )}
        <DateField
          label={t('assignHeatCheckDue')}
          required
          value={dueDate}
          onChange={setDueDate}
          minDate={today}
          highlightRange={nextWindow}
          error={check.show(problems.date)}
        />
        <p className="text-xs text-neutral-500">{t('heatCheckTaskHelp')}</p>
        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={saving || active.length === 0 || Boolean(openTask)}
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
