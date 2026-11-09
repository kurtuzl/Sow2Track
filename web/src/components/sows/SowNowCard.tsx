import { useState, type ReactNode } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '../../hooks/useLanguage'
import { breedingApi, type NotPregnantReason, type RebreedInput } from '../../lib/api/breedings'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { careCountsOf, careItemsOf } from '../../lib/careSummary'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import { LOST_REASON_KEYS, confirmFromDate, farrowingCountdownLabel, gestationDay, gestationProgress } from '../../lib/gestation'
import { litterEndDetails } from '../../lib/litterEnd'
import {
  attemptChecks,
  checkRowsOf,
  dayOf,
  heatCheckErrorText,
  heatRecorded,
  PHASE_DISPLAY,
  recordBlockOf,
  recordButtonOff,
  reminderHourLabel,
  reminderLineOf,
  sawHeatOf,
  type OpenHeatTask,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'
import type { Boar, Breeding, Caretaker, PreviousPlan, PreviousPlanItem, Sow, VaccinationRecord } from '../../lib/types'
import { daysBetween, isWeaningPlan, lactationOf, sowLifecycleOf, sowStageOf } from '../../lib/vaccinationTimeline'
import type { WhoView } from '../ui/WhoBox'
import { AssignHeatCheckModal } from '../gestation/AssignHeatCheckModal'
import { BreedingFormModal } from '../gestation/BreedingFormModal'
import { FarrowingSwitch } from '../gestation/FarrowingHandlerLine'
import { HeatCheckModal } from '../gestation/HeatCheckModal'
import { HeatReminderQuick } from '../gestation/HeatReminderQuick'
import { ConfirmPregnantDialog, NotPregnantDialog } from '../gestation/PregnancyDecisionDialogs'
import { RebreedModal } from '../gestation/RebreedModal'
import { UsePreviousPlanModal } from '../gestation/UsePreviousPlanModal'
import { WeaningHandlerLine } from '../gestation/WeaningHandlerLine'

// Her Sow page's first card: where she is now, who does it, and the one
// thing to do next — the same actions (and rules) as Breeding & Farrowing.

const STAGE_LOOK = {
  gestation: { border: 'border-emerald-300', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600', bar: 'bg-emerald-600', key: 'inGestationSectionTitle' },
  awaiting: { border: 'border-amber-300', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-600', bar: 'bg-amber-500', key: 'awaitingCheckGroup' },
  lactating: { border: 'border-pink-300', chip: 'bg-pink-100 text-pink-800', dot: 'bg-pink-600', bar: 'bg-pink-600', key: 'lactatingSectionTitle' },
  none: { border: 'border-blue-300', chip: 'bg-blue-100 text-blue-800', dot: 'bg-blue-600', bar: 'bg-blue-600', key: 'notInGestationSectionTitle' },
} as const

interface Props {
  sow: Sow
  breedings: Breeding[]
  /** Her heat checks (all cycles). */
  checks: PregnancyCheck[]
  /** Her care records (all cycles). */
  careRecords: VaccinationRecord[]
  boars: Boar[]
  caretakers: Caretaker[]
  /** Her open Heat Check tasks, earliest first. */
  openHeatTasks: OpenHeatTask[]
  remindersOn?: boolean
  reminderHour?: number
  onReminderSaved: (on: boolean, hour: number) => void
  userUid?: string
  /** Something changed: re-read her page. */
  onChanged: () => void
}

/** "Weaned Mar 6" → "weaned Mar 6" (mid-sentence; dates keep their capital). */
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** One box of the Now card: a label, a bold value, a grey line or a link. */
function NowCell({
  label,
  value,
  sub,
  tone = 'plain',
  testId,
  children,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: 'plain' | 'good' | 'bad'
  testId?: string
  children?: ReactNode
}) {
  const box =
    tone === 'good' ? 'border-emerald-200 bg-emerald-50' : tone === 'bad' ? 'border-red-200 bg-red-50' : 'border-neutral-100 bg-neutral-50/70'
  const valueCls = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-700' : 'text-neutral-900'
  return (
    <div data-testid={testId} className={`flex min-w-0 flex-col gap-1 rounded-[14px] border px-3.5 py-3 ${box}`}>
      <span className="text-xs text-neutral-500">{label}</span>
      <span className={`text-[15px] font-semibold ${valueCls}`}>{value}</span>
      {sub && <span className="text-xs text-neutral-600">{sub}</span>}
      {children}
    </div>
  )
}

/** "Give to caretaker" / "Change" under a who box. */
function WhoCell({ label, who, testId }: { label: string; who: WhoView; testId: string }) {
  return (
    <NowCell label={label} value={who.name} testId={testId}>
      {who.action && (
        <button
          type="button"
          data-testid={who.action.testId}
          onClick={who.action.onClick}
          className="self-start text-[13px] font-semibold text-emerald-700 hover:text-emerald-800"
        >
          {who.action.label}
        </button>
      )}
    </NowCell>
  )
}

export function SowNowCard({
  sow,
  breedings,
  checks,
  careRecords,
  boars,
  caretakers,
  openHeatTasks,
  remindersOn,
  reminderHour,
  onReminderSaved,
  userUid,
  onChanged,
}: Props) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const stage = sowStageOf(breedings, today)
  const look = STAGE_LOOK[stage]
  const active = breedings.find((b) => !b.completed) ?? null
  const availableBoars = boars.filter((b) => !b.archived)
  const hasCaretaker = caretakers.some((c) => c.status === 'active')

  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [markingNot, setMarkingNot] = useState(false)
  const [recording, setRecording] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [rebreeding, setRebreeding] = useState(false)
  const [breedingNew, setBreedingNew] = useState(false)
  const [editingReminder, setEditingReminder] = useState(false)
  const [previousPlan, setPreviousPlan] = useState<PreviousPlan | null>(null)

  const inDays = (n: number) => (n > 1 ? t('nowInDays', { n }) : n === 1 ? t('nowInOneDay') : n === 0 ? t('nowToday') : t('nowDaysAgo', { n: -n }))

  function fail(error: unknown, key: Parameters<typeof t>[0]) {
    toast.error(error instanceof Error ? error.message : t(key))
  }

  async function run(action: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>, undone?: string) {
    setBusy(true)
    try {
      await action()
      toast.success(done, undo && undone
        ? {
            duration: 8000,
            action: {
              label: t('undoAction'),
              onClick: () =>
                void undo()
                  .then(() => {
                    toast.success(undone)
                    onChanged()
                  })
                  .catch((error) => fail(error, 'couldNotUpdateBreeding')),
            },
          }
        : undefined)
      onChanged()
      return true
    } catch (error) {
      fail(error, 'couldNotUpdateBreeding')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function confirm(b: Breeding) {
    setConfirming(false)
    const ok = await run(() => breedingApi.confirm(b.id), t('pregnancyConfirmedMessage'), () => breedingApi.undoConfirm(b.id), t('confirmUndone'))
    if (!ok) return
    // She has a plan from her last farrowing: offer it right away.
    const plans = await vaccinationRecordApi.previousPlans().catch(() => [] as PreviousPlan[])
    setPreviousPlan(plans.find((p) => p.breedingId === b.id) ?? null)
  }

  function notPregnant(b: Breeding, reason: NotPregnantReason) {
    setMarkingNot(false)
    void run(
      () => breedingApi.markUnsuccessful(b.id, reason),
      t('breedingMarkedNotPregnant', { sow: b.sowNumber }),
      () => breedingApi.undoUnsuccessful(b.id),
      t('notPregnantUndone'),
    )
  }

  async function recordCheck(b: Breeding, input: PregnancyCheckInput) {
    setBusy(true)
    try {
      const saved = await pregnancyCheckApi.record(b.id, input)
      setRecording(false)
      toast.success(t('heatCheckSaved'), {
        action: {
          label: t('heatUndoShort'),
          onClick: () =>
            void pregnancyCheckApi
              .remove(saved.id)
              .then(() => {
                toast.success(t('heatUndone'))
                onChanged()
              })
              .catch((error) => fail(error, 'couldNotSaveHeatCheck')),
        },
      })
      onChanged()
    } catch (error) {
      toast.error(heatCheckErrorText(error, t, language))
    } finally {
      setBusy(false)
    }
  }

  function rebreed(b: Breeding, input: RebreedInput) {
    setRebreeding(false)
    void run(() => breedingApi.rebreed(b.id, input), t('rebreedingRecordedMessage'))
  }

  async function applyPreviousPlan(items: PreviousPlanItem[]) {
    if (!previousPlan) return false
    try {
      const { records } = await vaccinationRecordApi.applyPreviousPlan(previousPlan.breedingId, items)
      toast.success(t('previousPlanAppliedToast', { n: records.length }))
      setPreviousPlan(null)
      onChanged()
      return true
    } catch (error) {
      fail(error, 'previousPlanFailed')
      return false
    }
  }

  // ── What the card says, per stage ──────────────────────────────────────
  let headline: ReactNode = null
  let body: ReactNode = null

  if (stage === 'gestation' && active) {
    const day = gestationDay(active.breedingDate)
    const daysLeft = daysBetween(today, active.expectedFarrowingDate)
    const items = careItemsOf(careRecords, active, today).filter((i) => i.group === 'before')
    const counts = careCountsOf(items)
    const next = items
      .filter((i) => !i.record.completed && i.status.kind !== 'missed')
      .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))[0]
    const decided = active.decidedBy
    headline = (
      <>
        {t('dayXofY', { day, total: active.gestationDays })}{' '}
        <span className="text-lg font-medium text-neutral-600">
          · {t('nowFarrowsOn', { date: formatReadableDate(active.expectedFarrowingDate, language) })} ·{' '}
          {daysLeft >= 0 ? inDays(daysLeft) : farrowingCountdownLabel(daysLeft, t)}
        </span>
      </>
    )
    body = (
      <>
        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-neutral-200">
            <div className={`h-full rounded-full ${look.bar}`} style={{ width: `${gestationProgress(day, active.gestationDays)}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-neutral-500">
            <span>{t('nowBredTick', { date: short(active.breedingDate) })}</span>
            {decided?.at && (
              <span>
                {t('nowConfirmedTick', {
                  date: short(decided.at.slice(0, 10)),
                  name: decided.userId && decided.userId === userUid ? t('decidedByYouName') : decided.name,
                })}
              </span>
            )}
            <span>{t('nowFarrowingTick', { date: short(active.expectedFarrowingDate) })}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FarrowingSwitch
            breeding={active}
            caretakers={caretakers}
            onChanged={onChanged}
            renderWho={(who) => <WhoCell label={t('farrowingWhoLabel')} who={who} testId="now-farrows-her" />}
          />
          <NowCell
            label={t('nowNextCare')}
            testId="now-next-care"
            value={next ? next.record.name : counts.total > 0 ? t('nowAllCareDone') : t('nowNonePlanned')}
            sub={next ? (next.date ? `${short(next.date)} · ${inDays(daysBetween(today, next.date))}` : t(next.status.label.key, next.status.label.values)) : undefined}
          />
          <NowCell
            label={t('nowCareStage')}
            testId="now-care-stage"
            value={t('careDoneCount', { done: counts.done, total: counts.total })}
            sub={counts.overdue > 0 ? <span className="font-semibold text-red-600">{t('careOverdueCount', { n: counts.overdue })}</span> : t('nowNothingDue')}
          />
        </div>
      </>
    )
  } else if (stage === 'awaiting' && active) {
    const thisAttempt = attemptChecks(checks, active.id, active.breedingDate)
    const { status, rows } = checkRowsOf(active.breedingDate, thisAttempt, today)
    const phase = PHASE_DISPLAY[status.phase]
    const next = status.phase === 'before-first' ? status.windows.first.from : status.windows.second.from
    const block = recordBlockOf(status)
    const saw = sawHeatOf(active.breedingDate, thisAttempt, today)
    const inFuture = active.breedingDate > today
    const tooEarly = !inFuture && today < confirmFromDate(active.breedingDate)
    const notTooEarly = tooEarly && !heatRecorded(thisAttempt)
    const task = openHeatTasks[0] ?? null
    const late = task && task.dueDate < today ? daysBetween(task.dueDate, today) : 0
    const taskName = task ? (task.assignedTo ? (task.assigneeName ?? '—') : t('heatTaskYou')) : t('heatTaskYou')
    const reminder = task ? null : reminderLineOf(status, today)
    const remindersOff = remindersOn === false && !task
    headline = (
      <>
        {t('nowDay', { day: status.day })}{' '}
        <span className="text-lg font-medium text-neutral-600">· {t(phase.key, { date: short(next) })}</span>
      </>
    )
    body = (
      <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {rows.map((row) => {
            const done = row.status.kind === 'done'
            const tone = done ? (row.status.kind === 'done' && row.status.bad ? 'bad' : 'good') : 'plain'
            const checksInRound = thisAttempt.filter((c) => (row.round === 1 ? c.day < 38 : c.day >= 38))
            return (
              <NowCell
                key={row.round}
                testId={`now-heat-round-${row.round}`}
                tone={tone}
                label={t('nowRoundWindow', {
                  round: t(row.round === 1 ? 'heatRowFirst' : 'heatRowSecond'),
                  from: short(row.window.from),
                  to: short(row.window.to),
                })}
                value={
                  row.status.kind === 'done'
                    ? t(row.status.key, { day: row.status.day })
                    : t(
                        row.status.kind === 'upcoming'
                          ? 'heatRowUpcoming'
                          : row.status.kind === 'due'
                            ? 'heatRowDue'
                            : row.status.kind === 'missed'
                              ? 'heatRowMissed'
                              : 'heatRowNotNeeded',
                      )
                }
                sub={
                  done
                    ? checksInRound
                        .map((c) => `${short(c.checkDate)} ${c.checkedByUid && c.checkedByUid === userUid ? t('heatCheckByYou') : t('heatCheckByLine', { name: c.checkedByName })}`)
                        .join(' · ')
                    : undefined
                }
              />
            )
          })}
          <NowCell
            label={t('nowChecksHer')}
            testId="now-checks-her"
            value={
              <span className={late > 0 ? 'text-red-700' : task?.assignedTo ? 'text-emerald-700' : undefined}>
                {task
                  ? t(late > 1 ? 'heatWhoLate' : late === 1 ? 'heatWhoLateOne' : 'heatWhoLine', {
                      name: taskName,
                      date: short(task.dueDate),
                      n: late,
                    })
                  : taskName}
              </span>
            }
          >
            {(hasCaretaker || task) && (
              <button
                type="button"
                data-testid="now-give-heat"
                onClick={() => setAssigning(true)}
                className="self-start text-[13px] font-semibold text-emerald-700 hover:text-emerald-800"
              >
                {task?.assignedTo ? t('changeLink') : t('heatWhoChoose')}
              </button>
            )}
          </NowCell>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="now-confirm"
            onClick={() => setConfirming(true)}
            disabled={busy || inFuture || tooEarly}
            className="flex min-h-10 min-w-[180px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-600 bg-white px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="size-4" /> {t('confirmPregnant')}
          </button>
          <button
            type="button"
            data-testid="now-not-pregnant"
            onClick={() => setMarkingNot(true)}
            disabled={busy || inFuture || notTooEarly}
            className="flex min-h-10 min-w-[180px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <XCircle className="size-4" /> {t('notPregnantButton')}
          </button>
          <button
            type="button"
            data-testid="now-record-heat"
            onClick={() => setRecording(true)}
            disabled={busy || recordButtonOff(status)}
            className="flex min-h-10 min-w-[180px] flex-1 items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {block?.key === 'recordAvailableFrom' && block.date
              ? t('nowRecordFrom', { date: short(block.date) })
              : t('recordHeatCheck')}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
          {(remindersOff || reminder) && (
            <button type="button" data-testid="now-reminder" onClick={() => setEditingReminder(true)} className="underline decoration-dotted underline-offset-2 hover:text-neutral-800">
              {remindersOff
                ? t('heatReminderOff')
                : t(reminder!.key, { date: reminder!.date ? short(reminder!.date) : '', time: reminderHourLabel(reminderHour ?? 6) })}
            </button>
          )}
          {saw && (
            <button type="button" data-testid="now-saw-heat" onClick={() => setRecording(true)} className="font-semibold text-red-700 hover:text-red-800">
              {t('sawHeatButton')}
            </button>
          )}
          {block && block.key !== 'recordAvailableFrom' && <span>{t(block.key)}</span>}
          <span>{t('careAwaitingNote')}</span>
        </div>
      </>
    )
  } else if (stage === 'lactating') {
    const farrowed = sowLifecycleOf(breedings, today).breeding
    const lactation = lactationOf(breedings, today)
    if (farrowed?.farrowingDate && lactation) {
      const plan = careRecords.find((r) => r.breedingId === farrowed.id && isWeaningPlan(r)) ?? null
      const diff = farrowed.actualGestationDays != null ? farrowed.actualGestationDays - farrowed.gestationDays : 0
      const by = farrowed.farrowedBy
      headline = (
        <>
          {t('nowNursing', { day: lactation.day, total: lactation.total })}{' '}
          <span className="text-lg font-medium text-neutral-600">
            · {t('nowWeaningOn', { date: formatReadableDate(lactation.weaningDate, language) })} · {inDays(daysBetween(today, lactation.weaningDate))}
          </span>
        </>
      )
      body = (
        <>
          <div>
            <div className="h-2.5 overflow-hidden rounded-full bg-neutral-200">
              <div className={`h-full rounded-full ${look.bar}`} style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-neutral-500">
              <span>{t('nowFarrowedTick', { date: short(farrowed.farrowingDate) })}</span>
              <span>{t('nowWeaningTick', { date: short(lactation.weaningDate) })}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NowCell
              label={t('nowLitter')}
              testId="now-litter"
              value={t('factBornAlive', { n: farrowed.bornAlive ?? 0 })}
              sub={t('nowLitterDetail', { total: farrowed.totalBorn ?? 0, still: farrowed.stillborn ?? 0, mum: farrowed.mummified ?? 0 })}
            />
            {plan && !plan.completed ? (
              <WeaningHandlerLine
                breeding={farrowed}
                sowTag={sow.tagId}
                plan={plan}
                caretakers={caretakers}
                onChanged={onChanged}
                renderWho={(who) => <WhoCell label={t('nowWeansHer')} who={who} testId="now-weans-her" />}
              />
            ) : (
              <NowCell label={t('nowWeansHer')} value={t('heatWhoNobody')} testId="now-weans-her" />
            )}
            <NowCell
              label={t('nowFarrowed')}
              testId="now-farrowed"
              value={t('nowFarrowedDay', { date: short(farrowed.farrowingDate), day: farrowed.actualGestationDays ?? '—' })}
              sub={[
                diff > 0 ? t('nowDaysLate', { n: diff }) : diff < 0 ? t('nowDaysEarly', { n: -diff }) : t('nowOnTime'),
                by ? t('nowByName', { name: by.userId === userUid ? t('decidedByYouName') : by.name }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </div>
        </>
      )
    }
  } else if (stage === 'none') {
    // Open: ready to breed. Her last cycle tells why (lost / not pregnant /
    // weaned); the next step is Rebreed (same breeding) or a new breeding.
    const failed = active && active.pregnancyStatus === 'unsuccessful' ? active : null
    const lastDone = [...breedings].filter((b) => b.completed && b.farrowingDate).sort((a, b) => (b.farrowingDate ?? '').localeCompare(a.farrowingDate ?? ''))[0] ?? null
    const lastAttempt = failed?.breedingAttempts[failed.breedingAttempts.length - 1]
    const openSince =
      failed
        ? (lastAttempt?.lostDate ?? failed.decidedBy?.at?.slice(0, 10) ?? failed.breedingDate)
        : (lastDone?.weanedOn ?? lastDone?.farrowingDate ?? (sow.createdAt ? sow.createdAt.slice(0, 10) : today))
    const openDays = Math.max(0, daysBetween(openSince, today))
    headline = (
      <>
        {t('nowReadyToBreed')}{' '}
        <span className="text-lg font-medium text-neutral-600">· {t('nowOpenSince', { date: short(openSince), n: openDays })}</span>
      </>
    )
    const lastCycle = failed ? (
      <NowCell
        tone="bad"
        label={t('nowLastCycle')}
        testId="now-last-cycle"
        value={
          lastAttempt?.lostDate
            ? t('nowLostDay', { n: dayOf(lastAttempt.date, lastAttempt.lostDate) })
            : t('nowNotPregnant')
        }
        sub={
          lastAttempt?.lostDate
            ? `${t(LOST_REASON_KEYS[lastAttempt.lostReason ?? 'other'] ?? 'lostReasonOther')} · ${short(lastAttempt.lostDate)}`
            : t('nowBredTick', { date: short(failed.breedingDate) })
        }
      />
    ) : lastDone ? (
      <NowCell
        label={t('nowLastCycle')}
        testId="now-last-cycle"
        value={lastDone.weanedOn ? t('nowWeaned', { date: short(lastDone.weanedOn) }) : t('nowFarrowedTick', { date: short(lastDone.farrowingDate!) })}
        sub={litterEndDetails(lastDone, t) || undefined}
      />
    ) : (
      <NowCell label={t('nowLastCycle')} testId="now-last-cycle" value={t('nowNotBredYet')} />
    )
    body = (
      <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {lastCycle}
          <NowCell
            label={t('factLastLitter')}
            testId="now-last-litter"
            value={lastDone?.bornAlive != null ? t('factBornAlive', { n: lastDone.bornAlive }) : t('factFirstPregnancy')}
            sub={
              lastDone?.farrowingDate
                ? [formatReadableDate(lastDone.farrowingDate, language), lastDone.weanedOn ? lowerFirst(t('nowWeaned', { date: short(lastDone.weanedOn) })) : null]
                    .filter(Boolean)
                    .join(' · ')
                : undefined
            }
          />
          <NowCell label={t('nowWatchFor')} value={t('nowHeatSigns')} sub={t('nowBreedWhenHeat')} />
        </div>
        <div className="flex max-w-[420px]">
          <button
            type="button"
            data-testid="now-breed"
            onClick={() => (failed ? setRebreeding(true) : setBreedingNew(true))}
            disabled={busy}
            className="flex min-h-10 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {failed ? t('rebreedTitle', { sow: sow.tagId }) : t('nowRecordBreeding')}
          </button>
        </div>
      </>
    )
  }

  if (!headline) return null

  return (
    <section data-testid="sow-now-card" data-stage={stage} aria-label={t('sowNowLabel')} className={`flex flex-col gap-4 rounded-[18px] border-2 bg-white px-6 py-[22px] ${look.border}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${look.chip}`}>
          <span className={`size-[7px] rounded-full ${look.dot}`} />
          {t(look.key)}
        </span>
        <span className="text-[11px] font-bold uppercase tracking-[.08em] text-neutral-500">{t('sowNowLabel')}</span>
      </div>
      <p className="m-0 text-[26px] font-bold tracking-tight text-neutral-900">{headline}</p>
      {body}

      {active && confirming && (
        <ConfirmPregnantDialog breeding={active} checks={checks} withChecks={active.breedingDate <= today} onConfirm={() => void confirm(active)} onCancel={() => setConfirming(false)} />
      )}
      {active && markingNot && (
        <NotPregnantDialog breeding={active} checks={checks} onConfirm={(reason) => notPregnant(active, reason)} onCancel={() => setMarkingNot(false)} />
      )}
      {active && (
        <HeatCheckModal
          open={recording}
          onClose={() => setRecording(false)}
          sowNumber={active.sowNumber}
          breedingDate={active.breedingDate}
          saving={busy}
          onSave={(input) => void recordCheck(active, input)}
          checks={attemptChecks(checks, active.id, active.breedingDate)}
        />
      )}
      {active && assigning && (
        <AssignHeatCheckModal
          breeding={active}
          sow={sow}
          checks={checks}
          openTasks={openHeatTasks}
          heatHour={reminderHour}
          onClose={() => setAssigning(false)}
          onCreated={() => {
            setAssigning(false)
            onChanged()
          }}
        />
      )}
      {active && active.pregnancyStatus === 'unsuccessful' && (
        <RebreedModal
          breeding={active}
          availableBoars={availableBoars}
          open={rebreeding}
          busy={busy}
          onClose={() => setRebreeding(false)}
          onRebreed={(input) => rebreed(active, input)}
        />
      )}
      {breedingNew && (
        <BreedingFormModal
          open
          onClose={() => setBreedingNew(false)}
          availableSows={[sow]}
          availableBoars={availableBoars}
          breedings={breedings}
          initialSowId={sow.id}
          onCreated={() => {
            setBreedingNew(false)
            onChanged()
          }}
          onBreedingUpdated={() => onChanged()}
        />
      )}
      {editingReminder && (
        <HeatReminderQuick
          on={remindersOn !== false}
          hour={reminderHour ?? 6}
          onClose={() => setEditingReminder(false)}
          onSaved={(on, hour) => {
            setEditingReminder(false)
            onReminderSaved(on, hour)
          }}
        />
      )}
      <UsePreviousPlanModal open={previousPlan !== null} sowNumber={sow.tagId} plan={previousPlan} onClose={() => setPreviousPlan(null)} onApply={applyPreviousPlan} />
    </section>
  )
}
