import { useState } from 'react'
import { Bell, BellOff, ClipboardCheck, Trash2, User, UserPlus } from 'lucide-react'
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
import { daysBetweenDates } from '../../lib/gestation'

/** The status line's colour, inside the amber box. */
const TONE = {
  neutral: 'text-amber-800',
  due: 'text-amber-800',
  missed: 'text-amber-800',
  good: 'text-emerald-700',
  bad: 'text-red-700',
}

/** The timeline runs from breeding (Day 0) to the decision day. */
const TIMELINE_DAYS = 46

interface PregnancyCheckPanelProps {
  breeding: Breeding
  /** Every check on the farm (or this breeding) — this attempt's are picked here. */
  checks: PregnancyCheck[]
  onRecord: (input: PregnancyCheckInput) => Promise<boolean>
  onDelete: (id: string) => void
  /** The Owner's "Heat check reminders" setting (undefined = on, the default). */
  remindersOn?: boolean
  /** "Give to caretaker" — a Heat Check task for her caretaker. Nobody
   *  chosen = the Owner checks her (it's on their Tasks page). */
  onAssign?: () => void
  /** She has an active caretaker — else no "Give to caretaker" button. */
  hasCaretaker?: boolean
  /** Her caretaker's name — the button says "Give to Kurtaker". */
  caretakerName?: string | null
  /** Her open Heat Check task (one per sow) — shown instead of Assign. */
  openTask?: OpenHeatTask | null
  /** "Change" on her open task's line — reassign it (caretaker / yourself)
   *  or move its date, without making a second task. */
  onChangeTask?: () => void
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
  hasCaretaker = true,
  caretakerName = null,
  openTask,
  onChangeTask,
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
  // Her task's due date has passed: say how late (red), no past reminder.
  const lateDays = openTask && openTask.dueDate < today ? daysBetweenDates(openTask.dueDate, today) : 0
  // The next reminder: her task's (before its time), else the heat check one.
  const reminder = openTask
    ? lateDays > 0
      ? null
      : t('heatTaskReminderLine', {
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
  const givenToCaretaker = Boolean(openTask?.assignedTo)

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
    <div data-testid={`pregnancy-check-${breeding.id}`} className="mt-3">
      {/* One big number — her day — in an amber box, the same look as the
          Sows & Boars card: what to do now, her two heat check windows on a
          line (done ✓ green, heat seen red, open now amber) and each one's result. */}
      <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3">
        <div className="flex items-end justify-between gap-3">
          <p className="text-2xl font-bold text-amber-800">{t('heatCheckDayLine', { day: status.day })}</p>
          <p className="flex-shrink-0 text-xs font-medium text-neutral-600">
            {t('sowCardBredOn', { date: short(breeding.breedingDate) })}
          </p>
        </div>
        <p
          data-testid="pregnancy-check-status"
          data-phase={status.phase}
          className={`mt-0.5 text-sm font-medium ${TONE[display.tone]}`}
        >
          {t(display.key, {
            date: short(status.phase === 'before-first' ? status.windows.first.from : status.windows.second.from),
          })}
        </p>
        <div data-testid="heat-timeline" className="relative mt-3 h-4">
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-amber-100" />
          {rows.map(({ round, status: s }) => {
            const from = round === 1 ? 18 : 38
            const to = round === 1 ? 24 : 45
            const fill =
              s.kind === 'done'
                ? s.bad
                  ? 'bg-red-500'
                  : 'bg-emerald-500'
                : s.kind === 'due'
                  ? 'bg-amber-500'
                  : s.kind === 'missed'
                    ? 'border border-red-300 bg-white'
                    : 'border border-amber-300 bg-white'
            return (
              <div
                key={round}
                className={`absolute top-1/2 h-3 -translate-y-1/2 rounded-full ${fill}`}
                style={{ left: `${(from / TIMELINE_DAYS) * 100}%`, width: `${((to - from + 1) / TIMELINE_DAYS) * 100}%` }}
              />
            )
          })}
          <div
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-700 shadow"
            style={{ left: `${(Math.min(status.day, TIMELINE_DAYS) / TIMELINE_DAYS) * 100}%` }}
          />
        </div>
        <div className="mt-2 space-y-1">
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
      </div>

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
      </div>
      {onAssign && !decided ? (
        // Owner: who checks her — you, unless you give it to her caretaker.
        // White = yours; green = given to her caretaker.
        <div
          data-testid="heat-who"
          data-given={givenToCaretaker ? 'caretaker' : 'me'}
          className={`mt-2 rounded-xl border px-3 py-2 ${
            givenToCaretaker ? 'border-emerald-300 bg-emerald-50' : 'border-neutral-200 bg-white'
          }`}
        >
          <p className={`text-xs font-semibold ${givenToCaretaker ? 'text-emerald-800' : 'text-neutral-600'}`}>
            {t('heatWhoTitle')}
          </p>
          <div className="mt-1 flex items-center gap-2">
            {givenToCaretaker && <User aria-hidden="true" className="size-4 flex-shrink-0 text-emerald-700" />}
            <p
              data-testid="heat-open-task"
              data-late={lateDays > 0 ? 'yes' : undefined}
              className={`min-w-0 flex-1 text-sm font-semibold ${
                lateDays > 0 ? 'text-red-700' : givenToCaretaker ? 'text-emerald-800' : 'text-neutral-900'
              }`}
            >
              {openTask
                ? t(lateDays > 1 ? 'heatWhoLate' : lateDays === 1 ? 'heatWhoLateOne' : 'heatWhoLine', {
                    name: openTask.assignedTo ? openTask.assigneeName || '—' : t('heatTaskYou'),
                    date: short(openTask.dueDate),
                    n: lateDays,
                  })
                : t('heatWhoNobody')}
              {!openTask && !hasCaretaker && (
                <span data-testid="heat-no-caretaker" className="font-normal text-neutral-500">
                  {' · '}
                  {t('heatNoCaretakerNote')}
                </span>
              )}
            </p>
            {openTask ? (
              onChangeTask && (
                <button
                  type="button"
                  data-testid="change-heat-task"
                  onClick={onChangeTask}
                  className="flex-shrink-0 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60"
                >
                  {t('changeLink')}
                </button>
              )
            ) : (
              hasCaretaker && (
              <button
                type="button"
                onClick={onAssign}
                data-testid="assign-heat-check"
                className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                <UserPlus className="size-3.5" />
                {caretakerName ? t('farrowingGiveTo', { name: caretakerName }) : t('heatWhoChoose')}
              </button>
              )
            )}
          </div>
          {/* Always one note line — so every card's box is the same height. */}
          <p
            data-testid="heat-who-note"
            className={`mt-0.5 text-[11px] ${givenToCaretaker ? 'text-emerald-700' : 'text-neutral-500'}`}
          >
            {givenToCaretaker ? t('heatGivenNote', { name: openTask?.assigneeName || '—' }) : t('heatMineNote')}
          </p>
        </div>
      ) : (
        openTask &&
        !decided && (
          <p data-testid="heat-open-task" className="mt-1.5 text-[11px] font-medium text-neutral-600">
            {t('heatTaskLine', {
              name: openTask.assignedTo ? openTask.assigneeName || '—' : t('heatTaskYou'),
              date: short(openTask.dueDate),
            })}
          </p>
        )
      )}
      {block && block.key !== 'recordAvailableFrom' && (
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
          taskLine={openTask ? t('heatSheetTaskLine', { date: short(openTask.dueDate) }) : null}
        />
      )}
    </div>
  )
}
