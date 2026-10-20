import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { AutoTaskName } from './AutoTaskName'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, getTodayString, isPastTimeToday } from '../../lib/dates'
import { taskApi } from '../../lib/api/tasks'
import { breedingApi } from '../../lib/api/breedings'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { attemptChecks, dayOf, nextCheckWindow } from '../../lib/pregnancyCheck'
import type { Caretaker, Sow, Task } from '../../lib/types'
import { WhoPicker } from './WhoPicker'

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
  // Any active caretaker can do it (no sow assignment any more) — and the
  // current one stays listed even if they're no longer active.
  const options = caretakers
    .filter((c) => c.status === 'active' || c.id === task.assignedTo)
    .map((c) => ({ id: c.id, name: c.name }))
  const autoName = t(heat ? 'heatCheckTaskDefaultTitle' : 'healthAssessmentTaskDefaultTitle', { sow: sow?.tagId ?? '' })
  const today = getTodayString()

  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [dueTime, setDueTime] = useState(task.dueTime || '06:00')
  // A changed date / time: not today at a time that has already passed.
  const pastTime =
    (dueDate !== task.dueDate || dueTime !== (task.dueTime || '06:00')) && isPastTimeToday(dueDate, dueTime)
  const [assignedTo, setAssignedTo] = useState(task.assignedTo ?? '')
  const [saving, setSaving] = useState(false)
  // Saved with no date: red under it.
  const [dateError, setDateError] = useState('')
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

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!dueDate) {
      setDateError(t('pickDate'))
      return
    }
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

        <div data-testid="sow-task-who">
          <WhoPicker caretakers={options} value={assignedTo} onChange={setAssignedTo} />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700">{t('heatWhenLabel')}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              value={dueDate}
              onChange={(d) => {
                setDueDate(d)
                setDateError('')
              }}
              error={dateError || undefined}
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
          {pastTime && (
            <p data-testid="task-past-time" role="alert" className="mt-1.5 text-xs text-red-600">
              {t('pickLaterTime')}
            </p>
          )}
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
          <Button type="submit" fullWidth size="lg" loading={saving} disabled={pastTime}>
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
