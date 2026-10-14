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

/** "Assign heat check": a Heat Check task for the sow's caretaker, or the
 *  Owner's own — due on the next window's first day. Recording the check
 *  completes it. */
export function AssignHeatCheckModal({ breeding, sow, checks, openTask, onClose, onCreated, heatHour }: AssignHeatCheckModalProps) {
  const { t } = useLanguage()
  const today = getTodayString()
  const status = checkStatusOf(breeding.breedingDate, attemptChecks(checks, breeding.id, breeding.breedingDate), today)
  const nextWindow = ['before-first', 'first-due'].includes(status.phase) ? status.windows.first : status.windows.second
  const [caretakers, setCaretakers] = useState<Caretaker[] | null>(null)
  const [who, setWho] = useState<'caretaker' | 'me'>('caretaker')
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

  const caretaker = caretakers?.find((c) => c.id === sow?.assignedTo && c.status === 'active') ?? null
  const choice = caretaker ? who : 'me'

  async function create() {
    setSaving(true)
    try {
      await taskApi.create({
        title: t('heatCheckTaskDefaultTitle', { sow: breeding.sowNumber }),
        description: '',
        category: HEAT_CHECK_CATEGORY,
        dueDate,
        // The farm's Heat Check Time (Settings).
        dueTime: heatCheckTimeOf(heatHour),
        assignedTo: choice === 'caretaker' && caretaker ? caretaker.id : null,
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

  const option = (value: 'caretaker' | 'me', label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setWho(value)}
      aria-pressed={choice === value}
      data-testid={`assign-heat-${value}`}
      className={`flex flex-1 items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium ${
        choice === value ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Modal open onClose={onClose} title={t('assignHeatCheck')} description={breeding.sowNumber}>
      <div className="space-y-5 p-6" data-testid="assign-heat-check-form">
        <div>
          <p className="mb-2 text-sm font-semibold text-neutral-800">{t('recheckWhoLabel')}</p>
          {caretakers === null ? (
            <p className="text-sm text-neutral-400">…</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {caretaker && option('caretaker', caretaker.name)}
                {option('me', t('recheckWhoMe'))}
              </div>
              {!caretaker && <p className="mt-2 text-xs text-neutral-500">{t('heatCheckNoCaretaker')}</p>}
            </>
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
        />
        <p className="text-xs text-neutral-500">{t('heatCheckTaskHelp')}</p>
        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={saving || caretakers === null || !dueDate || Boolean(openTask)}
              loading={saving}
              onClick={() => void create()}
              data-testid="create-heat-check-task"
            >
              {t('createHeatCheckTask')}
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
