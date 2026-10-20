import { useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { getNowTimeString, getTodayString, nextFullHour } from '../../lib/dates'
import { addDaysISO, RECHECK_PRESET_DAYS } from '../../lib/recheck'
import { taskApi } from '../../lib/api/tasks'
import { HEALTH_MONITORING_CATEGORY } from '../../lib/healthAssessmentTasks'
import type { Caretaker, RiskLevel, Sow, Task } from '../../lib/types'
import { WhoPicker } from '../tasks/WhoPicker'
import { FieldError } from '../ui/FormNotes'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { useFormCheck } from '../../hooks/useFormCheck'

interface Props {
  sow: Sow
  /** The farm's caretakers — any active one can check her. */
  caretakers: Caretaker[]
  /** Her open Health Assessment task — "Change" edits it. */
  task: Task | null
  /** Her latest result: Needs Attention → tomorrow, Monitor → in 3 days. */
  riskLevel?: RiskLevel | null
  onClose: () => void
  onSaved: () => void
}

/** "Plan check" / "Change" on a Health card: when, and who checks her — Me
 *  or any caretaker. One Health Assessment task (assessing her completes it):
 *  mine shows on my Tasks page, the caretaker's on theirs. */
export function PlanHealthCheckModal({ sow, caretakers, task, riskLevel, onClose, onSaved }: Props) {
  const { t } = useLanguage()
  const today = getTodayString()
  const defaultDays = riskLevel === 'high' ? 1 : riskLevel === 'medium' ? 3 : 0
  const [dueDate, setDueDate] = useState(task?.dueDate && task.dueDate >= today ? task.dueDate : addDaysISO(today, defaultDays))
  const [dueTime, setDueTime] = useState(() => {
    const time = task?.dueTime || '08:00'
    const date = task?.dueDate && task.dueDate >= today ? task.dueDate : addDaysISO(today, defaultDays)
    // Today and that time has passed: the next full hour instead.
    return date === today && time <= getNowTimeString() ? nextFullHour() : time
  })
  // Today, at a time that has already passed: not allowed.
  const pastTime = dueDate === today && dueTime <= getNowTimeString()
  // '' = Me; else the caretaker picked (the task's current one when changing).
  const [who, setWho] = useState(task?.assignedTo ?? '')
  const [saving, setSaving] = useState(false)
  const options = caretakers
    .filter((c) => c.status === 'active' || c.id === task?.assignedTo)
    .map((c) => ({ id: c.id, name: c.name }))

  // What needs fixing — red on its field once Save is pressed (a time
  // already past today is red right away).
  const check = useFormCheck()
  const problems = {
    date: !dueDate && t('pickDate'),
    time: !dueTime && t('pickTime'),
  }

  async function save() {
    if (!check.passes(Object.values(problems))) return
    setSaving(true)
    const assignedTo = who || null
    try {
      if (task) {
        await taskApi.update(task.id, { dueDate, dueTime, assignedTo })
      } else {
        await taskApi.create({
          title: t('healthAssessmentTaskDefaultTitle', { sow: sow.tagId }),
          description: '',
          category: HEALTH_MONITORING_CATEGORY,
          dueDate,
          dueTime,
          assignedTo,
          sowId: sow.id,
          action: 'health_assessment',
        })
      }
      toast.success(t('planCheckSaved'))
      onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSaving(false)
    }
  }

  const presets = [0, ...RECHECK_PRESET_DAYS].map((n) => ({ n, date: addDaysISO(today, n) }))
  const pill = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
      active ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-neutral-300 text-neutral-600 hover:bg-neutral-50'
    }`

  return (
    <Modal open onClose={onClose} title={t('planCheckTitle')} description={sow.tagId}>
      <div className="space-y-5 p-6" data-testid="plan-check-form">
        <div>
          <p className="mb-2 text-sm font-semibold text-neutral-800">{t('recheckWhenLabel')}</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.n}
                type="button"
                data-testid={`plan-check-preset-${p.n}`}
                onClick={() => {
                  setDueDate(p.date)
                  if (p.n === 0 && dueTime <= getNowTimeString()) setDueTime(nextFullHour())
                }}
                className={pill(dueDate === p.date)}
              >
                {p.n === 0 ? t('planCheckToday') : p.n === 1 ? t('recheckTomorrow') : t('recheckInDays', { n: p.n })}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DateField
              label={t('recheckDateLabel')}
              required
              value={dueDate}
              onChange={setDueDate}
              minDate={today}
              error={check.show(problems.date)}
            />
            <div>
              <label htmlFor="plan-check-time" className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}>
                {t('recheckTimeLabel')}
              </label>
              <input
                id="plan-check-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                aria-invalid={pastTime || Boolean(check.show(problems.time))}
                className={`block w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  pastTime || check.show(problems.time) ? 'border-red-400' : 'border-neutral-300'
                }`}
              />
              <FieldError error={check.show(problems.time)} />
              {pastTime && (
                <p data-testid="plan-check-past-time" role="alert" className="mt-1 text-xs text-red-600">
                  {t('pickLaterTime')}
                </p>
              )}
            </div>
          </div>
        </div>
        <div data-testid="plan-check-who">
          <WhoPicker caretakers={options} value={who} onChange={setWho} />
        </div>
        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={saving || pastTime}
              loading={saving}
              onClick={() => void save()}
              data-testid="plan-check-save"
            >
              {t('save')}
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
