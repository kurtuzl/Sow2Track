import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { HEAT_CHECK_CATEGORY } from '../../lib/heatCheckTasks'
import { dayOf, heatCheckTimeOf } from '../../lib/pregnancyCheck'
import type { HeatWork } from '../../lib/ownerWork'
import type { Caretaker } from '../../lib/types'

interface Props {
  work: HeatWork
  /** Her active caretaker, if any. */
  caretaker: Caretaker | null
  onClose: () => void
  /** A caretaker now has it (it leaves my list). */
  onGiven: () => void
}

/** ✏️ on my own heat check (Tasks page) — the same layout as Edit Health
 *  Assessment Task: the sow (fixed), who will do it, when. Its window is
 *  fixed by her cycle; "Me" keeps it here, her caretaker gets a Heat Check
 *  task due on the day you pick (recording the check completes it). */
export function HeatWorkEditModal({ work, caretaker, onClose, onGiven }: Props) {
  const { t, language } = useLanguage()
  const { heat, breeding } = work
  const today = getTodayString()
  const [who, setWho] = useState<'me' | 'caretaker'>('me')
  const [dueDate, setDueDate] = useState(heat.from > today ? heat.from : today)
  const [dueTime, setDueTime] = useState(heatCheckTimeOf(undefined))
  const [saving, setSaving] = useState(false)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const round = t(heat.round === 1 ? 'heatRowFirst' : 'heatRowSecond')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // "Me": it's already yours — nothing to save.
    if (who === 'me' || !caretaker) {
      onClose()
      return
    }
    setSaving(true)
    try {
      await taskApi.create({
        title: t('heatCheckTaskDefaultTitle', { sow: heat.sowNumber }),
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

  const option = (value: 'me' | 'caretaker', label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setWho(value)}
      aria-pressed={who === value}
      data-testid={`heat-work-who-${value}`}
      className={`flex items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium ${
        who === value ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'
      }`}
    >
      {label}
    </button>
  )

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

        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700">{t('heatWhoLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {caretaker && option('caretaker', t('heatWhoHer', { name: caretaker.name }))}
            {option('me', t('taskWhoMe'))}
          </div>
          {!caretaker && <p className="mt-1.5 text-xs text-neutral-500">{t('heatNoCaretakerNote')}</p>}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>
          <p data-testid="heat-work-window" className="text-sm text-neutral-800">
            {t('workCheckAnyDay', { from: short(heat.from), to: short(heat.to) })}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">{t('heatWindowFixedNote')}</p>
          {who === 'caretaker' && caretaker && (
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
            </div>
          )}
        </div>

        <ModalFooter>
          <Button type="submit" fullWidth size="lg" loading={saving} disabled={!dueDate} data-testid="heat-work-save">
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
