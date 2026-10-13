import { useEffect, useState } from 'react'
import { CalendarClock, CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, formatTimeString12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { RECHECK_PRESET_DAYS, addDaysISO, defaultRecheckDate } from '../../lib/recheck'
import type { AssessmentRecheck, AssessmentRecheckState, HealthAssessment } from '../../lib/types'
import { DateField } from '../ui/DateField'
import { RISK_STYLES } from './riskStyles'

/** What the Follow-up checklist needs: whether "Check her again" applies to
 *  this assessment at all, and whether a recheck is scheduled. */
export interface RecheckStatus {
  available: boolean
  scheduled: boolean
}

interface Props {
  assessment: HealthAssessment
  onStatus?: (status: RecheckStatus) => void
}

// The "Check her again" item of View Assessment's Follow-up checklist.
// Schedule recheck — under Action Taken for a Monitor / Needs Attention
// result: a follow-up Health Assessment task for the sow's caretaker. Shows
// the sow's open Health Assessment task instead, once there is one. Nothing
// at all for Normal results, older assessments or a sow that can't be
// assessed now (the server decides).
export function ScheduleRecheck({ assessment, onStatus }: Props) {
  const { t } = useLanguage()
  const isNormal = assessment.riskLevel === 'low'
  const [state, setState] = useState<AssessmentRecheckState | null>(null)
  const [open, setOpen] = useState(false)
  const [dueDate, setDueDate] = useState('')
  const [dueTime, setDueTime] = useState('08:00')
  // Who does it: the sow's caretaker (default), or the Owner.
  const [assignTo, setAssignTo] = useState<'caretaker' | 'me'>('caretaker')
  const [saving, setSaving] = useState(false)

  // Tell the checklist (after every load / schedule).
  useEffect(() => {
    if (!state) return
    onStatus?.({
      available: Boolean(state.recheck) || state.canSchedule || state.reason === 'noCaretaker',
      scheduled: Boolean(state.recheck),
    })
  }, [state, onStatus])

  useEffect(() => {
    if (isNormal) return
    let cancelled = false
    healthAssessmentApi
      .recheck(assessment.id)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch(() => {
        // Optional — the assessment still shows without it.
      })
    return () => {
      cancelled = true
    }
  }, [assessment.id, isNormal])

  if (isNormal || !state) return null

  if (state.recheck) return <RecheckScheduledLine recheck={state.recheck} />
  if (!state.canSchedule && state.reason !== 'noCaretaker') return null

  function startScheduling() {
    if (!state) return
    setDueDate(defaultRecheckDate(assessment.riskLevel, state.today, state.lastDay))
    setDueTime('08:00')
    // No caretaker on the sow: only the Owner can do it.
    setAssignTo(state.caretakerName && state.reason !== 'noCaretaker' ? 'caretaker' : 'me')
    setOpen(true)
  }

  async function schedule() {
    if (!dueDate || saving) return
    setSaving(true)
    try {
      const recheck = await healthAssessmentApi.scheduleRecheck(assessment.id, {
        assignTo: state?.canAssignToMe ? assignTo : 'caretaker',
        dueDate,
        dueTime,
        title: t('recheckTaskTitle', { sow: assessment.sowNumber }),
        description: t('recheckTaskDescription', {
          date: formatDate(assessment.assessmentDate),
          result: t(RISK_STYLES[assessment.riskLevel].labelKey),
        }),
      })
      setState((prev) => (prev ? { ...prev, recheck, canSchedule: false, reason: 'scheduled' } : prev))
      setOpen(false)
      toast.success(t('recheckScheduledToast'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotScheduleRecheck'))
      // Someone may have scheduled one meanwhile — show what's there now.
      healthAssessmentApi.recheck(assessment.id).then(setState).catch(() => {})
    } finally {
      setSaving(false)
    }
  }

  if (!state.canSchedule) {
    // No caretaker on this sow — nobody to do the recheck yet.
    return (
      <div data-testid="schedule-recheck-blocked" className="space-y-1.5">
        <button
          type="button"
          disabled
          className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-neutral-200 py-2 text-xs font-semibold text-neutral-400"
        >
          <CalendarPlus className="size-3.5" />
          {t('scheduleRecheck')}
        </button>
        <p className="text-xs text-neutral-500">{t('recheckNeedsCaretaker')}</p>
      </div>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        data-testid="schedule-recheck"
        onClick={startScheduling}
        className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
      >
        <CalendarPlus className="size-3.5" />
        {t('scheduleRecheck')}
      </button>
    )
  }

  const presets = RECHECK_PRESET_DAYS.map((n) => ({ n, date: addDaysISO(state.today, n) })).filter(
    (p) => !state.lastDay || p.date <= state.lastDay,
  )

  return (
    <div data-testid="schedule-recheck-form" className="space-y-3 rounded-xl border border-neutral-200 bg-white p-3">
      <div className="text-xs font-semibold text-neutral-700">{t('recheckWhenLabel')}</div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p.n}
            type="button"
            data-testid={`recheck-preset-${p.n}`}
            onClick={() => setDueDate(p.date)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              dueDate === p.date
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-neutral-300 text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            {p.n === 1 ? t('recheckTomorrow') : t('recheckInDays', { n: p.n })}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <DateField
          label={t('recheckDateLabel')}
          value={dueDate}
          onChange={setDueDate}
          minDate={state.today}
          maxDate={state.lastDay ?? undefined}
        />
        <div>
          <label htmlFor="recheck-time" className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('recheckTimeLabel')}
          </label>
          <input
            id="recheck-time"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>
      {state.lastDay && (
        <p className="text-[11px] text-neutral-500">
          {t('recheckUntilWeaning', { date: formatDate(state.lastDay) })}
        </p>
      )}
      {state.canAssignToMe && (
        <fieldset data-testid="recheck-who">
          <legend className="mb-1.5 text-xs font-semibold text-neutral-700">{t('recheckWhoLabel')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-neutral-700">
            {state.caretakerName && state.reason !== 'noCaretaker' && (
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="recheck-who"
                  data-testid="recheck-who-caretaker"
                  checked={assignTo === 'caretaker'}
                  onChange={() => setAssignTo('caretaker')}
                  className="accent-emerald-600"
                />
                {t('recheckWhoCaretaker', { name: state.caretakerName })}
              </label>
            )}
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="recheck-who"
                data-testid="recheck-who-me"
                checked={assignTo === 'me'}
                onChange={() => setAssignTo('me')}
                className="accent-emerald-600"
              />
              {t('recheckWhoMe')}
            </label>
          </div>
          {state.reason === 'noCaretaker' && (
            <p className="mt-1 text-[11px] text-neutral-500">{t('recheckNoCaretakerMeOnly')}</p>
          )}
        </fieldset>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
        >
          {t('cancel')}
        </button>
        <button
          type="button"
          data-testid="confirm-schedule-recheck"
          onClick={schedule}
          disabled={!dueDate || saving}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
        >
          <CalendarPlus className="size-3" />
          {saving ? t('savingEllipsis') : t('recheckScheduleButton')}
        </button>
      </div>
    </div>
  )
}

function RecheckScheduledLine({ recheck }: { recheck: AssessmentRecheck }) {
  const { t } = useLanguage()
  const when = `${formatDate(recheck.dueDate)}, ${formatTimeString12h(recheck.dueTime)}`
  return (
    <div
      data-testid="recheck-scheduled"
      className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-800"
    >
      <CalendarClock className="mt-0.5 size-3.5 flex-shrink-0" />
      <div>
        <div className="font-semibold">{t('recheckScheduledLine', { when })}</div>
        <div className="text-blue-700/80">
          {recheck.assignedTo
            ? recheck.assigneeName && t('recheckAssignedTo', { name: recheck.assigneeName })
            : t('recheckAssignedToYou')}
        </div>
      </div>
    </div>
  )
}
