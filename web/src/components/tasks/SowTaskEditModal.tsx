import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { AutoTaskName } from './AutoTaskName'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { breedingApi } from '../../lib/api/breedings'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { attemptChecks, dayOf, nextCheckWindow } from '../../lib/pregnancyCheck'
import type { Caretaker, Sow, Task } from '../../lib/types'

interface SowTaskEditModalProps {
  task: Task
  sows: Sow[]
  caretakers: Caretaker[]
  onClose: () => void
  onUpdated: (task: Task) => void
}

/** Edit a Heat Check / Health Assessment task — only what can change: who
 *  does it, when, a note and its name. The sow and the kind of task stay
 *  (another sow is a new task). */
export function SowTaskEditModal({ task, sows, caretakers, onClose, onUpdated }: SowTaskEditModalProps) {
  const { t, language } = useLanguage()
  const heat = task.action === 'heat_check'
  const sow = sows.find((s) => s.id === task.sowId)
  const caretaker = caretakers.find((c) => c.id === sow?.assignedTo && c.status === 'active') ?? null
  const autoName = t(heat ? 'heatCheckTaskDefaultTitle' : 'healthAssessmentTaskDefaultTitle', { sow: sow?.tagId ?? '' })
  const today = getTodayString()

  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [dueTime, setDueTime] = useState(task.dueTime || '06:00')
  const [assignedTo, setAssignedTo] = useState(task.assignedTo ?? '')
  const [saving, setSaving] = useState(false)
  const [checkWindow, setCheckWindow] = useState<{ from: string; to: string; day: number } | null>(null)

  // Heat Check: her check window, for the hint and the warning.
  useEffect(() => {
    if (!heat || !task.sowId) return
    let alive = true
    Promise.all([breedingApi.list(), pregnancyCheckApi.list()])
      .then(([breedings, checks]) => {
        const b = breedings.find((x) => x.sowId === task.sowId && !x.completed && x.pregnancyStatus === 'pending')
        if (!alive || !b) return
        const w = nextCheckWindow(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
        setCheckWindow({ from: w.from, to: w.to, day: dayOf(b.breedingDate, today) })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [heat, task.sowId, today])

  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const outside = checkWindow !== null && (dueDate < checkWindow.from || dueDate > checkWindow.to)
  // Her caretaker or you — the Owner can do any sow's check or assessment.

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!dueDate) return
    setSaving(true)
    try {
      const updated = await taskApi.update(task.id, {
        title: title.trim() || autoName,
        description: description.trim(),
        dueDate,
        dueTime,
        assignedTo: assignedTo || null,
      })
      toast.success(t('taskUpdatedSuccess'))
      onUpdated(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateTaskGeneric'))
    } finally {
      setSaving(false)
    }
  }

  const who = (value: string, label: string) => (
    <button
      key={value || 'me'}
      type="button"
      onClick={() => setAssignedTo(value)}
      aria-pressed={assignedTo === value}
      data-testid={`edit-who-${value || 'me'}`}
      className={`flex items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium ${
        assignedTo === value ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Modal open onClose={onClose} title={t(heat ? 'editHeatTaskTitle' : 'editHealthTaskTitle')}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate data-testid="sow-task-edit">
        <div>
          <p className="mb-1 text-sm font-medium text-neutral-700">{t('taskSowLabel')}</p>
          <p className="text-sm font-semibold text-neutral-900">
            {sow?.tagId ?? '—'}
            {checkWindow && <span className="font-normal text-neutral-500"> · {t('heatCheckDayLine', { day: checkWindow.day })}</span>}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">{t('taskSowLockedNote')}</p>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700">{t('heatWhoLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {caretaker && who(caretaker.id, t('heatWhoHer', { name: caretaker.name }))}
            {who('', t('taskWhoMe'))}
          </div>
          {!caretaker && <p className="mt-1.5 text-xs text-neutral-500">{t('heatCheckNoCaretaker')}</p>}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              value={dueDate}
              onChange={setDueDate}
              minDate={today}
              highlightRange={checkWindow ? { from: checkWindow.from, to: checkWindow.to } : undefined}
            />
            <input
              type="time"
              aria-label={t('timeLabel')}
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          {checkWindow && (
            <p className="mt-1.5 text-xs text-neutral-500">
              {t('heatWindowShort', { from: short(checkWindow.from), to: short(checkWindow.to) })}
            </p>
          )}
          {outside && checkWindow && (
            <p data-testid="edit-outside-window" className="mt-1 text-xs text-amber-700">
              {t('heatOutsideWindow', { from: short(checkWindow.from), to: short(checkWindow.to) })}
            </p>
          )}
        </div>

        <TextArea
          label={t('noteOptional')}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('notePlaceholder')}
        />

        <AutoTaskName autoName={autoName} value={title} onChange={setTitle} />

        <ModalFooter>
          <Button type="submit" fullWidth size="lg" loading={saving}>
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
