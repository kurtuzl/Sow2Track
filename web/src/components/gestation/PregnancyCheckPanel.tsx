import { useState } from 'react'
import { Bell, BellOff, ClipboardCheck, Trash2, UserPlus } from 'lucide-react'
import { HeatCheckModal } from './HeatCheckModal'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import {
  attemptChecks,
  checkRowsOf,
  METHOD_KEYS,
  PHASE_DISPLAY,
  recordBlockOf,
  reminderHourLabel,
  reminderLineOf,
  RESULT_KEYS,
  type CheckRowStatus,
  type OpenHeatTask,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'
import type { Breeding } from '../../lib/types'

const TONE = {
  neutral: 'bg-neutral-50 text-neutral-700',
  due: 'bg-blue-50 text-blue-800',
  missed: 'bg-amber-50 text-amber-800',
  good: 'bg-emerald-50 text-emerald-800',
  bad: 'bg-red-50 text-red-800',
}

interface PregnancyCheckPanelProps {
  breeding: Breeding
  /** Every check on the farm (or this breeding) — this attempt's are picked here. */
  checks: PregnancyCheck[]
  onRecord: (input: PregnancyCheckInput) => Promise<boolean>
  onDelete: (id: string) => void
  /** The Owner's "Heat check reminders" setting (undefined = on, the default). */
  remindersOn?: boolean
  /** "Assign heat check" — a Heat Check task for the caretaker or yourself. */
  onAssign?: () => void
  /** Her open Heat Check task (one per sow) — shown instead of Assign. */
  openTask?: OpenHeatTask | null
  /** The hour heat check reminders go out (Settings; default 6 AM). */
  reminderHour?: number
}

/** Awaiting Check: the 1st / 2nd heat check (window and result), what to do
 *  next, Record heat check (always shown; disabled with the reason), and the
 *  next reminder. The Owner still decides with Confirm / Unsuccessful. */
export function PregnancyCheckPanel({
  breeding,
  checks,
  onRecord,
  onDelete,
  remindersOn,
  onAssign,
  openTask,
  reminderHour,
}: PregnancyCheckPanelProps) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const mine = attemptChecks(checks, breeding.id, breeding.breedingDate)
  const { status, rows } = checkRowsOf(breeding.breedingDate, mine, today)
  const display = PHASE_DISPLAY[status.phase]
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const range = (w: { from: string; to: string }) => `${short(w.from)} – ${short(w.to)}`
  const block = recordBlockOf(status)
  // The next reminder: her task's (before its time), else the heat check one.
  const reminder = openTask
    ? t('heatTaskReminderLine', {
        time: formatTimeString12h(openTask.dueTime ?? '09:00'),
        date: short(openTask.dueDate),
      })
    : (() => {
        const line = reminderLineOf(status, today)
        return line
          ? t(line.key, { date: line.date ? short(line.date) : '', time: reminderHourLabel(reminderHour ?? 6) })
          : null
      })()
  const decided = status.suggestion !== null

  async function save(input: PregnancyCheckInput) {
    setSaving(true)
    const ok = await onRecord(input)
    setSaving(false)
    if (ok) setOpen(false)
  }

  const rowText = (s: CheckRowStatus) =>
    s.kind === 'done'
      ? t(s.key, { day: s.day })
      : t(
          s.kind === 'upcoming'
            ? 'heatRowUpcoming'
            : s.kind === 'due'
              ? 'heatRowDue'
              : s.kind === 'missed'
                ? 'heatRowMissed'
                : 'heatRowNotNeeded',
        )
  const rowClass = (s: CheckRowStatus) =>
    s.kind === 'done'
      ? s.bad
        ? 'text-red-700'
        : 'text-emerald-700'
      : s.kind === 'due'
        ? 'rounded-full bg-blue-50 px-2 py-0.5 text-blue-700'
        : s.kind === 'missed'
          ? 'text-amber-700'
          : 'text-neutral-400'

  return (
    <div data-testid={`pregnancy-check-${breeding.id}`} className="mt-3 rounded-xl border border-neutral-100 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('pregnancyCheckTitle')}</span>
        <span className="text-xs font-medium text-neutral-500">{t('heatCheckDayLine', { day: status.day })}</span>
      </div>

      <div className="mt-2 space-y-1.5">
        {rows.map(({ round, window, status: s }) => (
          <div
            key={round}
            data-testid={`heat-row-${round}`}
            data-kind={s.kind}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 text-xs"
          >
            <span className="font-medium text-neutral-700">{t(round === 1 ? 'heatRowFirst' : 'heatRowSecond')}</span>
            <span className="whitespace-nowrap text-neutral-500">{range(window)}</span>
            <span className={`whitespace-nowrap text-right font-medium ${rowClass(s)}`}>{rowText(s)}</span>
          </div>
        ))}
      </div>

      <p
        data-testid="pregnancy-check-status"
        data-phase={status.phase}
        className={`mt-2 rounded-lg px-2.5 py-2 text-xs font-medium ${TONE[display.tone]}`}
      >
        {t(display.key, {
          date: short(status.phase === 'before-first' ? status.windows.first.from : status.windows.second.from),
        })}
      </p>

      {mine.length > 0 && (
        <ul className="mt-2 space-y-1" data-testid="pregnancy-check-list">
          {mine.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-xs text-neutral-700">
              <span
                className={`size-1.5 flex-shrink-0 rounded-full ${
                  c.result === 'heat' || c.result === 'not-pregnant' ? 'bg-red-500' : 'bg-emerald-500'
                }`}
              />
              <span className="min-w-0 flex-1">
                {t('heatCheckDayLine', { day: c.day })} · <span className="font-medium">{t(RESULT_KEYS[c.result])}</span> ·{' '}
                {t(METHOD_KEYS[c.method])} · {t('heatCheckByLine', { name: c.checkedByName })}
              </span>
              <button
                type="button"
                onClick={() => onDelete(c.id)}
                aria-label={t('removeHeatCheck')}
                className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {decided && <p className="mt-2 text-[11px] text-neutral-400">{t('heatCheckSuggestionNote')}</p>}

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={block !== null}
          data-testid="record-heat-check"
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white py-2 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-400 disabled:hover:bg-white"
        >
          <ClipboardCheck className="size-4" />
          {t('recordHeatCheck')}
        </button>
        {onAssign && !decided && !openTask && (
          <button
            type="button"
            onClick={onAssign}
            data-testid="assign-heat-check"
            title={t('assignHeatCheck')}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <UserPlus className="size-4" />
            {t('assignShort')}
          </button>
        )}
      </div>
      {openTask && !decided && (
        <p data-testid="heat-open-task" className="mt-1.5 text-[11px] font-medium text-neutral-600">
          {t('heatTaskLine', {
            name: openTask.assignedTo ? openTask.assigneeName || '—' : t('heatTaskYou'),
            date: short(openTask.dueDate),
          })}
        </p>
      )}
      {block && (
        <p data-testid="record-heat-check-reason" className="mt-1 text-center text-[11px] text-neutral-500">
          {t(block.key, { date: block.date ? short(block.date) : '' })}
        </p>
      )}

      {!decided && ((remindersOn === false && !openTask) || reminder) && (
        <p data-testid="heat-reminder-line" className="mt-2 flex items-center gap-1.5 text-[11px] text-neutral-500">
          {remindersOn === false && !openTask ? (
            <>
              <BellOff className="size-3.5" /> {t('heatReminderOff')}
            </>
          ) : (
            <>
              <Bell className="size-3.5" /> {reminder}
            </>
          )}
        </p>
      )}

      {open && (
        <HeatCheckModal
          open
          onClose={() => setOpen(false)}
          sowNumber={breeding.sowNumber}
          breedingDate={breeding.breedingDate}
          saving={saving}
          onSave={(input) => void save(input)}
        />
      )}
    </div>
  )
}
