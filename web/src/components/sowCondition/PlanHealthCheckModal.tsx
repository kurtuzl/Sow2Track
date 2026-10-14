import { useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import { addDaysISO, RECHECK_PRESET_DAYS } from '../../lib/recheck'
import { taskApi } from '../../lib/api/tasks'
import { HEALTH_MONITORING_CATEGORY } from '../../lib/healthAssessmentTasks'
import type { Caretaker, RiskLevel, Sow, Task } from '../../lib/types'

interface Props {
  sow: Sow
  /** Her active caretaker, if any. */
  caretaker: Caretaker | null
  /** Her open Health Assessment task — "Change" edits it. */
  task: Task | null
  /** Her latest result: Needs Attention → tomorrow, Monitor → in 3 days. */
  riskLevel?: RiskLevel | null
  onClose: () => void
  onSaved: () => void
}

/** "Plan check" / "Change" on a Health card: when, and who checks her — her
 *  caretaker or Me. One Health Assessment task (assessing her completes it):
 *  mine shows on my Tasks page, the caretaker's on theirs. */
export function PlanHealthCheckModal({ sow, caretaker, task, riskLevel, onClose, onSaved }: Props) {
  const { t } = useLanguage()
  const today = getTodayString()
  const defaultDays = riskLevel === 'high' ? 1 : riskLevel === 'medium' ? 3 : 0
  const [dueDate, setDueDate] = useState(task?.dueDate && task.dueDate >= today ? task.dueDate : addDaysISO(today, defaultDays))
  const [dueTime, setDueTime] = useState(task?.dueTime || '08:00')
  const [who, setWho] = useState<'caretaker' | 'me'>(
    task ? (task.assignedTo && caretaker ? 'caretaker' : 'me') : caretaker ? 'caretaker' : 'me',
  )
  const [saving, setSaving] = useState(false)
  const choice = caretaker ? who : 'me'

  async function save() {
    setSaving(true)
    const assignedTo = choice === 'caretaker' && caretaker ? caretaker.id : null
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
  const option = (value: 'caretaker' | 'me', label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setWho(value)}
      aria-pressed={choice === value}
      data-testid={`plan-check-${value}`}
      className={`flex flex-1 items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-medium ${
        choice === value ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'
      }`}
    >
      {label}
    </button>
  )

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
                onClick={() => setDueDate(p.date)}
                className={pill(dueDate === p.date)}
              >
                {p.n === 0 ? t('planCheckToday') : p.n === 1 ? t('recheckTomorrow') : t('recheckInDays', { n: p.n })}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DateField label={t('recheckDateLabel')} required value={dueDate} onChange={setDueDate} minDate={today} />
            <div>
              <label htmlFor="plan-check-time" className="mb-1.5 block text-sm font-medium text-neutral-700">
                {t('recheckTimeLabel')}
              </label>
              <input
                id="plan-check-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-neutral-800">{t('planCheckWhoLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {caretaker && option('caretaker', caretaker.name)}
            {option('me', t('recheckWhoMe'))}
          </div>
          {!caretaker && <p className="mt-2 text-xs text-neutral-500">{t('recheckNoCaretakerMeOnly')}</p>}
        </div>
        <ModalFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={saving || !dueDate || !dueTime}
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
