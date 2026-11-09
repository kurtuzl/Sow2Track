import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../../context/auth-context'
import { Bell, BellOff, ClipboardCheck, Flame, Trash2 } from 'lucide-react'
import { HeatCheckModal } from './HeatCheckModal'
import { HeatReminderQuick } from './HeatReminderQuick'
import { Modal } from '../ui/Modal'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import {
  attemptChecks,
  checkRowsOf,
  checksDoneOf,
  meaningOf,
  METHOD_KEYS,
  PHASE_DISPLAY,
  recordBlockOf,
  recordButtonOff,
  reminderHourLabel,
  reminderLineOf,
  RESULT_KEYS,
  sawHeatOf,
  SECOND_WINDOW,
  undoClock,
  undoLeftMs,
  type CheckRowStatus,
  type OpenHeatTask,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'
import type { Breeding } from '../../lib/types'
import { daysBetweenDates } from '../../lib/gestation'

/** The day box's colour: grey = not yet, amber = check her now, red = a
 *  check was missed / heat seen, green = no heat so far. */
const BOX = {
  grey: { box: 'border-neutral-200 bg-neutral-50', text: 'text-neutral-700', msg: 'text-neutral-600' },
  amber: { box: 'border-amber-200 bg-amber-50', text: 'text-amber-800', msg: 'text-amber-800' },
  red: { box: 'border-red-200 bg-red-50', text: 'text-red-700', msg: 'text-red-700' },
  green: { box: 'border-emerald-100 bg-emerald-50', text: 'text-emerald-700', msg: 'text-emerald-700' },
}

/** "Result so far" in plain words — one small line under the day box. */
const MEANING_TONE = { good: 'text-emerald-700', bad: 'text-red-700', warn: 'text-amber-700' }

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
  /** Reminder time / on-off changed from the card (same as Settings). */
  onReminderSaved?: (on: boolean, hour: number) => void
}

/** Awaiting Check: her day and what to do now, the 1st / 2nd heat check as
 *  two small boxes (a recorded one opens to see or remove it), Record heat
 *  check, who checks her, and the next reminder. The Owner still decides with
 *  Confirm / Not pregnant. */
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
  onReminderSaved,
}: PregnancyCheckPanelProps) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  // A recorded check box opened: its round's checks (see / remove).
  const [viewRound, setViewRound] = useState<1 | 2 | null>(null)
  const [editingReminder, setEditingReminder] = useState(false)

  const mine = attemptChecks(checks, breeding.id, breeding.breedingDate)
  const { status, rows } = checkRowsOf(breeding.breedingDate, mine, today)
  const display = PHASE_DISPLAY[status.phase]
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const range = (w: { from: string; to: string }) => `${short(w.from)} – ${short(w.to)}`
  const block = recordBlockOf(status)
  // This heat check already has "No heat": the button is "Saw heat?".
  const saw = sawHeatOf(breeding.breedingDate, mine, today)
  // You just saved a check: Undo, right here, for 5 minutes.
  const myUid = useContext(AuthContext)?.user?.uid ?? null
  const [now, setNow] = useState(() => Date.now())
  const justSaved = [...mine]
    .reverse()
    .find((c) => myUid && c.checkedByUid === myUid && undoLeftMs(c.createdAt, now) > 0)
  const ticking = Boolean(justSaved)
  useEffect(() => {
    if (!ticking) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [ticking])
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
  // Her result so far, in plain words.
  const meaning = meaningOf(breeding.breedingDate, mine, today)
  const givenToCaretaker = Boolean(openTask?.assignedTo)
  const tone = BOX[
    display.tone === 'due'
      ? 'amber'
      : display.tone === 'missed' || display.tone === 'bad'
        ? 'red'
        : display.tone === 'good' || status.phase === 'waiting-second'
          ? 'green'
          : 'grey'
  ]
  const roundChecks = (round: 1 | 2) =>
    mine.filter((c) => (round === 1 ? c.day < SECOND_WINDOW.from : c.day >= SECOND_WINDOW.from))
  const viewing = viewRound ? roundChecks(viewRound) : []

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
  const boxClass = (s: CheckRowStatus) =>
    s.kind === 'done'
      ? s.bad
        ? 'border-red-200 bg-red-50 hover:ring-2 hover:ring-red-100'
        : 'border-emerald-200 bg-white hover:ring-2 hover:ring-emerald-100'
      : s.kind === 'due'
        ? 'border-blue-200 bg-blue-50'
        : s.kind === 'missed'
          ? 'border-red-200 bg-white'
          : 'border-neutral-200 bg-white'
  const tagClass = (s: CheckRowStatus) =>
    s.kind === 'done'
      ? s.bad
        ? 'text-red-700'
        : 'text-emerald-700'
      : s.kind === 'due'
        ? 'text-blue-700'
        : s.kind === 'missed'
          ? 'text-red-700'
          : 'text-neutral-400'

  // Who checks her — one line: "Checks her: You · Give to caretaker".
  const whoValue =
    onAssign && decided
      ? t('heatWhoDone')
      : openTask
        ? t(lateDays > 1 ? 'heatWhoLate' : lateDays === 1 ? 'heatWhoLateOne' : 'heatWhoLine', {
            name: openTask.assignedTo ? openTask.assigneeName || '—' : t('heatTaskYou'),
            date: short(openTask.dueDate),
            n: lateDays,
          })
        : t('heatWhoNobody')
  const whoButton =
    !onAssign || decided
      ? null
      : openTask && (givenToCaretaker || !hasCaretaker)
        ? onChangeTask
          ? { give: false, label: t('changeLink'), onClick: onChangeTask, testId: 'change-heat-task' }
          : null
        : hasCaretaker && (!openTask || onChangeTask)
          ? {
              give: true,
              label: caretakerName ? t('farrowingGiveTo', { name: caretakerName }) : t('heatWhoChoose'),
              onClick: (openTask ? onChangeTask : onAssign) ?? (() => {}),
              testId: 'assign-heat-check',
            }
          : null

  return (
    // "contents": its 7 parts become rows of the card's shared grid (day box,
    // result, —, suggestion, Record, who, reminder) — always all 7.
    <div data-testid={`pregnancy-check-${breeding.id}`} className="contents">
      {/* Her day and what to do now, then the 1st / 2nd check as two boxes. */}
      <div className={`mt-3 rounded-xl border p-3 ${tone.box}`}>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={`text-xl font-bold ${tone.text}`}>{t('heatCheckDayLine', { day: status.day })}</span>
          <span
            data-testid="pregnancy-check-status"
            data-phase={status.phase}
            className={`text-sm font-semibold ${tone.msg}`}
          >
            {t(display.key, {
              date: short(status.phase === 'before-first' ? status.windows.first.from : status.windows.second.from),
            })}
          </span>
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {rows.map(({ round, window, status: s }) => {
            const body = (
              <>
                <span className="block text-xs font-semibold text-neutral-900">
                  {t(round === 1 ? 'heatRowFirst' : 'heatRowSecond')}
                </span>
                <span className="block text-[11px] text-neutral-500">{range(window)}</span>
                <span className={`block text-[11px] font-semibold ${tagClass(s)}`}>{rowText(s)}</span>
              </>
            )
            return s.kind === 'done' ? (
              <button
                key={round}
                type="button"
                data-testid={`heat-row-${round}`}
                data-kind={s.kind}
                onClick={() => setViewRound(round)}
                className={`rounded-lg border px-2 py-1.5 text-left transition-shadow ${boxClass(s)}`}
              >
                {body}
              </button>
            ) : (
              <div
                key={round}
                data-testid={`heat-row-${round}`}
                data-kind={s.kind}
                className={`rounded-lg border px-2 py-1.5 ${boxClass(s)}`}
              >
                {body}
              </div>
            )
          })}
        </div>
      </div>

      {/* Her result so far, in plain words (once something is recorded). */}
      <div>
        {meaning && (
          <p data-testid="heat-check-result" className={`mt-1.5 text-xs font-medium ${MEANING_TONE[meaning.tone]}`}>
            {t(meaning.key, meaning.next ? { from: short(meaning.next.from), to: short(meaning.next.to) } : {})}
          </p>
        )}
      </div>

      {/* (Recorded checks now open from their box above.) */}
      <div data-testid={mine.length ? 'pregnancy-check-list' : 'pregnancy-check-list-none'} />

      <div>
        {decided && <p className="mt-1.5 text-[11px] text-neutral-400">{t('heatCheckSuggestionNote')}</p>}
      </div>

      <div className="mt-3 flex gap-2">
        {saw ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            data-testid="saw-heat"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
          >
            <Flame className="size-4" />
            {t('sawHeatButton')}
          </button>
        ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={recordButtonOff(status)}
          data-testid="record-heat-check"
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-white disabled:text-neutral-400 ${
            mine.length === 0 && block === null
              ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
              : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
          }`}
        >
          <ClipboardCheck className="size-4" />
          {t('recordHeatCheck')}
        </button>
        )}
      </div>

      <div>
        {/* You just saved a check: Undo (in this row — the card's rows are fixed). */}
        {justSaved && (
          <div
            data-testid="heat-undo-line"
            className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            <span className="min-w-0">{t('heatUndoSavedLine', { result: t(RESULT_KEYS[justSaved.result]) })}</span>
            <button
              type="button"
              data-testid="heat-undo"
              onClick={() => onDelete(justSaved.id)}
              className="flex-shrink-0 rounded-lg border border-emerald-300 bg-white px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              {t('heatUndoButton', { time: undoClock(undoLeftMs(justSaved.createdAt, now)) })}
            </button>
          </div>
        )}
        {/* "Saw heat?": which check is done (in this row — the card's rows are fixed). */}
        {saw && (
          <p data-testid="saw-heat-line" className="mt-1 text-center text-[11px] font-medium text-neutral-500">
            {t(saw.late ? 'sawHeatLateLine' : 'sawHeatDoneLine', {
              round: t(saw.round === 2 ? 'heatRowSecond' : 'heatRowFirst'),
              date: short(saw.check.checkDate),
              name: saw.check.checkedByName,
              until: short(status.windows.second.to),
            })}
          </p>
        )}
        {onAssign ? (
          // Owner: who checks her — you, unless you give it to a caretaker
          // (your own task moves to them — no second task).
          <div data-testid="heat-who" className="mt-2 flex items-center justify-between gap-2 text-xs text-neutral-600">
            <span className="min-w-0">
              {t('heatChecksHer')}{' '}
              <span
                data-testid={decided ? 'heat-who-done' : 'heat-open-task'}
                className={`font-semibold ${
                  lateDays > 0 ? 'text-red-700' : givenToCaretaker ? 'text-emerald-700' : 'text-neutral-900'
                }`}
              >
                {whoValue}
              </span>
              {!openTask && !hasCaretaker && !decided && (
                <span data-testid="heat-no-caretaker" className="text-neutral-500">
                  {' · '}
                  {t('heatNoCaretakerNote')}
                </span>
              )}
            </span>
            {whoButton && (
              <button
                type="button"
                onClick={whoButton.onClick}
                data-testid={whoButton.testId}
                className={`flex-shrink-0 text-xs font-semibold hover:underline ${whoButton.give ? 'text-emerald-700' : 'text-neutral-500'}`}
              >
                {whoButton.label}
              </button>
            )}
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
        {/* 'Checks done' sits above the card's buttons instead. */}
        {block && block.key !== 'recordAvailableFrom' && block.key !== 'recordChecksDone' && (
          <p data-testid="record-heat-check-reason" className="mt-1 text-center text-[11px] text-neutral-500">
            {t(block.key, { date: block.date ? short(block.date) : '' })}
          </p>
        )}
      </div>

      <p data-testid="heat-reminder-line" className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500">
        {onAssign && !decided && (!openTask || onChangeTask) ? (
          <button
            type="button"
            data-testid="heat-reminder-edit"
            title={t('heatReminderTapHint')}
            onClick={() => (openTask ? onChangeTask?.() : setEditingReminder(true))}
            className="flex items-center gap-1.5 rounded text-left underline decoration-dotted underline-offset-2 hover:text-emerald-700"
          >
            {remindersOn === false && !openTask ? (
              <>
                <BellOff className="size-3.5 flex-shrink-0" /> {t('heatReminderOff')}
              </>
            ) : reminder ? (
              <>
                <Bell className="size-3.5 flex-shrink-0" /> {reminder}
              </>
            ) : (
              <>
                <BellOff className="size-3.5 flex-shrink-0" /> {t('heatNoMoreReminders')}
              </>
            )}
          </button>
        ) : (
        <>
        {!decided && remindersOn === false && !openTask ? (
          <>
            <BellOff className="size-3.5 flex-shrink-0" /> {t('heatReminderOff')}
          </>
        ) : !decided && reminder ? (
          <>
            <Bell className="size-3.5 flex-shrink-0" /> {reminder}
          </>
        ) : (
          <>
            <BellOff className="size-3.5 flex-shrink-0" /> {t('heatNoMoreReminders')}
          </>
        )}
        </>
        )}
        <span>· {mine.length ? t('heatChecksDoneCount', { n: checksDoneOf(breeding.breedingDate, mine) }) : t('heatNoResultShort')}</span>
      </p>

      {editingReminder && (
        <HeatReminderQuick
          on={remindersOn !== false}
          hour={reminderHour ?? 6}
          onClose={() => setEditingReminder(false)}
          onSaved={(on, hour) => onReminderSaved?.(on, hour)}
        />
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
          checks={mine}
        />
      )}

      {/* A recorded check: what was seen, when, how, by whom — and Remove. */}
      {viewRound && (
        <Modal
          open
          onClose={() => setViewRound(null)}
          title={t(viewRound === 1 ? 'heatRowFirst' : 'heatRowSecond')}
          description={breeding.sowNumber}
        >
          <ul className="space-y-2 p-6" data-testid="heat-check-records">
            {viewing.map((c) => {
              const bad = c.result === 'heat' || c.result === 'not-pregnant'
              return (
                <li key={c.id} className="flex items-start gap-3 rounded-xl border border-neutral-200 px-3 py-2.5">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className={`font-semibold ${bad ? 'text-red-700' : 'text-emerald-700'}`}>{t(RESULT_KEYS[c.result])}</p>
                    <p className="text-xs text-neutral-600">
                      {short(c.checkDate)} · {t('heatCheckDayLine', { day: c.day })} · {t(METHOD_KEYS[c.method])} ·{' '}
                      {t('heatCheckByLine', { name: c.checkedByName })}
                    </p>
                    {c.notes && <p className="mt-1 text-xs text-neutral-500">{c.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(c.id)
                      if (viewing.length <= 1) setViewRound(null)
                    }}
                    aria-label={t('removeHeatCheck')}
                    className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" />
                    {t('removeShort')}
                  </button>
                </li>
              )
            })}
          </ul>
        </Modal>
      )}
    </div>
  )
}
