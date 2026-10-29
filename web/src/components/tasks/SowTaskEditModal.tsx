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
import { HEAT_CHECK_CATEGORY, heatRoundOfDue, heatTaskTitle } from '../../lib/heatCheckTasks'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { attemptChecks, checkStatusOf, dayOf } from '../../lib/pregnancyCheck'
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
  const today = getTodayString()
  const tag = sow?.tagId ?? ''
  // A heat check's automatic name says which one: "1st heat check - Bella"
  // (by the day it's due). Her breeding date comes with her windows below.
  const [bredOn, setBredOn] = useState<string | null>(null)
  // Her two heat checks: each window, whether it can still be picked (not
  // passed, not done), and who already has a task for it (another task).
  const [heatRounds, setHeatRounds] = useState<
    { round: 1 | 2; from: string; to: string; closed: boolean; takenBy: string | null }[] | null
  >(null)
  const [description, setDescription] = useState(task.description)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const autoName = heat
    ? heatTaskTitle(t, tag, bredOn ? heatRoundOfDue(bredOn, dueDate) : 1)
    : t('healthAssessmentTaskDefaultTitle', { sow: tag })
  // An automatic name (the old "Heat check - Bella", or "1st / 2nd …") stays
  // automatic — it follows the date; a name typed by hand is kept.
  const automatic =
    heat &&
    [t('heatCheckTaskDefaultTitle', { sow: tag }), heatTaskTitle(t, tag, 1), heatTaskTitle(t, tag, 2)].includes(task.title)
  const [title, setTitle] = useState(automatic ? '' : task.title)
  const [dueTime, setDueTime] = useState(task.dueTime || '06:00')
  // A changed date / time: not today at a time that has already passed.
  const pastTime =
    (dueDate !== task.dueDate || dueTime !== (task.dueTime || '06:00')) && isPastTimeToday(dueDate, dueTime)
  const [assignedTo, setAssignedTo] = useState(task.assignedTo ?? '')
  const [saving, setSaving] = useState(false)
  // Saved with no date: red under it.
  const [dateError, setDateError] = useState('')
  const [herDay, setHerDay] = useState<number | null>(null)
  const round = bredOn ? heatRoundOfDue(bredOn, dueDate) : 1
  // The window of the heat check picked — the hint and the warning.
  const picked = heatRounds?.find((r) => r.round === round) ?? null
  const checkWindow = picked && herDay !== null ? { from: picked.from, to: picked.to, day: herDay } : null
  // The other heat check, while it's still open (not passed, not done, no
  // task): "Also give …" makes its task on Save, for the same person.
  const otherRound = heatRounds?.find((r) => r.round !== round && !r.closed && r.takenBy === null) ?? null
  const [alsoOther, setAlsoOther] = useState(false)

  // Heat Check: her check window, for the hint and the warning.
  useEffect(() => {
    if (!heat || !task.sowId) return
    let alive = true
    Promise.all([breedingApi.list(), pregnancyCheckApi.overview()])
      .then(([breedings, { checks, openTasks }]) => {
        const b = breedings.find((x) => x.sowId === task.sowId && !x.completed && x.pregnancyStatus === 'pending')
        if (!alive || !b) return
        setBredOn(b.breedingDate)
        setHerDay(dayOf(b.breedingDate, today))
        const status = checkStatusOf(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
        const ended = ['heat-seen', 'scan-pregnant', 'no-return'].includes(status.phase)
        setHeatRounds(
          ([1, 2] as const).map((r) => {
            const w = r === 1 ? status.windows.first : status.windows.second
            const done = r === 1 ? !['before-first', 'first-due'].includes(status.phase) : ended
            const other = openTasks.find(
              (o) =>
                o.sowId === task.sowId &&
                o.taskId !== task.id &&
                (o.round ?? heatRoundOfDue(b.breedingDate, o.dueDate)) === r,
            )
            return {
              round: r,
              from: w.from,
              to: w.to,
              closed: done || w.to < today,
              // '' = the Owner's own task.
              takenBy: other ? (other.assignedTo ? other.assigneeName || '—' : '') : null,
            }
          }),
        )
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [heat, task.sowId, task.id, today])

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
      if (alsoOther && otherRound && assignedTo && task.sowId) {
        await taskApi.create({
          title: heatTaskTitle(t, tag, otherRound.round),
          description: '',
          category: HEAT_CHECK_CATEGORY,
          dueDate: otherRound.from > today ? otherRound.from : today,
          dueTime,
          assignedTo: assignedTo || null,
          sowId: task.sowId,
          action: 'heat_check',
        })
      }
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

        {heat && heatRounds && (
          <fieldset data-testid="sow-task-round">
            <legend className="mb-1.5 text-sm font-medium text-neutral-700">{t('editHeatWhich')}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {heatRounds.map((r) => {
                const on = r.round === round
                const can = on || (!r.closed && r.takenBy === null)
                return (
                  <label
                    key={r.round}
                    data-testid={`sow-task-round-${r.round}`}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                      on
                        ? 'border-emerald-500 bg-emerald-50'
                        : can
                          ? 'cursor-pointer border-neutral-200 hover:bg-neutral-50'
                          : 'border-neutral-100 bg-neutral-50 text-neutral-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="heat-round"
                      className="size-4 accent-emerald-600"
                      checked={on}
                      disabled={!can}
                      onChange={() => {
                        setDueDate(r.from > today ? r.from : today)
                        setDateError('')
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={`block font-medium ${can ? 'text-neutral-900' : ''}`}>
                        {t(r.round === 2 ? 'heatRowSecond' : 'heatRowFirst')}
                      </span>
                      <span className="block text-xs text-neutral-500">
                        {r.takenBy !== null && !on
                          ? t('assignHeatHasTask', { name: r.takenBy || t('heatTaskYou') })
                          : r.closed && !on
                            ? t('assignHeatPassed')
                            : `${short(r.from)} – ${short(r.to)}`}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            {otherRound && assignedTo && (
              <label data-testid="sow-task-also" className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-600"
                  checked={alsoOther}
                  onChange={(e) => setAlsoOther(e.target.checked)}
                />
                <span>
                  {t('editHeatAlsoTo', {
                    name: options.find((c) => c.id === assignedTo)?.name ?? '—',
                    round: t(otherRound.round === 2 ? 'heatRowSecond' : 'heatRowFirst'),
                  })}
                  <span className="text-neutral-500">
                    {' '}
                    ({short(otherRound.from)} – {short(otherRound.to)})
                  </span>
                </span>
              </label>
            )}
          </fieldset>
        )}

        <div data-testid="sow-task-who">
          {/* A heat check: you check her by default — only caretakers to
              give it to, and "Take it back". */}
          <WhoPicker caretakers={options} value={assignedTo} onChange={setAssignedTo} allowMe={!heat} />
          {heat &&
            (assignedTo ? (
              <button
                type="button"
                data-testid="sow-task-take-back"
                onClick={() => {
                  setAssignedTo('')
                  setAlsoOther(false)
                }}
                className="mt-2 text-sm font-medium text-emerald-700 hover:underline"
              >
                {t('heatTakeBackLink')}
              </button>
            ) : (
              <p data-testid="sow-task-you-default" className="mt-2 text-xs text-neutral-500">
                {t('heatYouCheckDefault')}
              </p>
            ))}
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
