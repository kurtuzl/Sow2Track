import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString, isPastTimeToday, nextFullHour } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { HEAT_CHECK_CATEGORY, heatTaskTitle } from '../../lib/heatCheckTasks'
import { dayOf, heatCheckTimeOf } from '../../lib/pregnancyCheck'
import type { HeatWork } from '../../lib/ownerWork'
import type { Caretaker } from '../../lib/types'
import { WhoPicker } from './WhoPicker'

interface Props {
  work: HeatWork
  /** The farm's caretakers — any active one can be given it. */
  caretakers: Caretaker[]
  onClose: () => void
  /** A caretaker now has it (it leaves my list). */
  onGiven: () => void
}

/** ✏️ on my own heat check (Tasks page) — the same layout as Edit Health
 *  Assessment Task: the sow (fixed), who will do it, when. Its window is
 *  fixed by her cycle; "Me" keeps it here, the caretaker you pick gets a
 *  Heat Check task due on the day you pick (recording the check completes it). */
export function HeatWorkEditModal({ work, caretakers, onClose, onGiven }: Props) {
  const { t, language } = useLanguage()
  const { heat, breeding } = work
  const today = getTodayString()
  // '' = Me; else the caretaker picked.
  const [who, setWho] = useState('')
  const active = caretakers.filter((c) => c.status === 'active')
  const caretaker = active.find((c) => c.id === who) ?? null
  const [dueDate, setDueDate] = useState(heat.from > today ? heat.from : today)
  const [dueTime, setDueTime] = useState(() => {
    const time = heatCheckTimeOf(undefined)
    return isPastTimeToday(heat.from > today ? heat.from : today, time) ? nextFullHour() : time
  })
  const [saving, setSaving] = useState(false)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const round = t(heat.round === 1 ? 'heatRowFirst' : 'heatRowSecond')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // "Me": it's already yours — nothing to save.
    if (!caretaker) {
      onClose()
      return
    }
    setSaving(true)
    try {
      await taskApi.create({
        title: heatTaskTitle(t, heat.sowNumber, heat.round),
        description: '',
        category: HEAT_CHECK_CATEGORY,
        dueDate,
        dueTime,
        assignedTo: caretaker.id,
        sowId: heat.sowId,
        action: 'heat_check',
      })
      toast.success(t('heatCheckTaskCreated'))
      onGiven()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editItemTitle', { name: round })}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate data-testid="heat-work-edit">
        <div>
          <p className="mb-1 text-sm font-medium text-neutral-700">{t('taskSowLabel')}</p>
          <p className="text-sm font-semibold text-neutral-900">
            {heat.sowNumber}
            <span className="font-normal text-neutral-500">
              {' · '}
              {t('heatCheckDayLine', { day: dayOf(breeding.breedingDate, today) })}
            </span>
          </p>
        </div>

        <div data-testid="heat-work-who">
          <WhoPicker caretakers={active.map((c) => ({ id: c.id, name: c.name }))} value={who} onChange={setWho} />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>
          <p data-testid="heat-work-window" className="text-sm text-neutral-800">
            {t('workCheckAnyDay', { from: short(heat.from), to: short(heat.to) })}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">{t('heatWindowFixedNote')}</p>
          {caretaker && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-medium text-neutral-600">
                {t('heatDueForCaretaker', { name: caretaker.name })}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DateField
                  value={dueDate}
                  onChange={setDueDate}
                  minDate={today}
                  highlightRange={{ from: heat.from, to: heat.to }}
                />
                <input
                  type="time"
                  aria-label={t('timeLabel')}
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              {isPastTimeToday(dueDate, dueTime) && (
                <p data-testid="task-past-time" role="alert" className="mt-1.5 text-xs text-red-600">
                  {t('pickLaterTime')}
                </p>
              )}
            </div>
          )}
        </div>

        <ModalFooter>
          <Button type="submit" fullWidth size="lg" loading={saving} disabled={!dueDate || (Boolean(caretaker) && isPastTimeToday(dueDate, dueTime))} data-testid="heat-work-save">
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
