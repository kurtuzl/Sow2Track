import { useEffect, useState, type ReactNode } from 'react'
import {
  Calendar,
  CheckCircle2,
  Pencil,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { ConfirmPregnantDialog, NotPregnantDialog } from './PregnancyDecisionDialogs'
import { RebreedHeatBox } from './BreedingFormParts'
import { formatDisplayDate, formatReadableDate, getTodayString } from '../../lib/dates'
import {
  daysBetweenDates,
  returnToHeatStatus,
} from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding } from '../../lib/types'
import type { NotPregnantReason, RebreedInput } from '../../lib/api/breedings'
import { PregnancyCheckPanel } from './PregnancyCheckPanel'
import { RebreedModal } from './RebreedModal'
import { SowDiedLink } from './SowDiedLink'
import { LOST_REASON_KEYS, confirmFromDate } from '../../lib/gestation'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import {
  attemptChecks,
  checkStatusOf,
  heatRecorded,
  type OpenHeatTask,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'

interface PendingBreedingCardProps {
  breeding: Breeding
  busy: boolean
  /** Non-archived registered boars for the inline Rebreed picker. */
  availableBoars: Boar[]
  onConfirm: () => void
  /** "Not pregnant" — asked first, with why. */
  onUnsuccessful: (reason: NotPregnantReason) => void
  onRebreed: (input: RebreedInput) => void
  onEdit: () => void
  onDelete: () => void
  /** Guided pregnancy check — this farm's heat checks (the card picks its own). */
  checks?: PregnancyCheck[]
  onRecordCheck?: (input: PregnancyCheckInput) => Promise<boolean>
  onDeleteCheck?: (id: string) => void
  /** The Owner's heat check reminders setting (undefined = on). */
  remindersOn?: boolean
  /** "Give to caretaker" — a Heat Check task for her caretaker (Owner). */
  onAssignCheck?: () => void
  /** She has an active caretaker (else the Owner checks her — no button). */
  hasCaretaker?: boolean
  /** Her open Heat Check task, if any. */
  openHeatTask?: OpenHeatTask | null
  /** "Change" on that task — reassign it or move its date. */
  onChangeHeatTask?: () => void
  /** The hour heat check reminders go out (Settings). */
  reminderHour?: number
  /** The heat reminder time / on-off changed from the card. */
  onReminderSaved?: (on: boolean, hour: number) => void
  /** "Caretaker: … · Change" under her name (Owner). */
  caretakerSlot?: ReactNode
  /** Her active caretaker's name — "Give to Kurtaker" (null: none). */
  caretakerName?: string | null
  /** Open her Rebreed window right away ("Rebreed her" after Mark as lost). */
  openRebreed?: boolean
  /** Called once that window was opened, so it isn't opened again. */
  onRebreedOpened?: () => void
  /** "Sow died?" — her Archive window, Died already picked. */
  onSowDied?: () => void
}

// "Awaiting Confirmation" card from the Figma Make "Sow in Gestation" page:
// pending pregnancy → Confirm / Unsuccessful; unsuccessful → inline Rebreed.
export function PendingBreedingCard({
  breeding,
  busy,
  availableBoars,
  onConfirm,
  onUnsuccessful,
  onRebreed,
  onEdit,
  onDelete,
  checks = [],
  onRecordCheck,
  onDeleteCheck,
  remindersOn,
  onAssignCheck,
  hasCaretaker,
  onChangeHeatTask,
  openHeatTask,
  reminderHour,
  onReminderSaved,
  caretakerSlot,
  caretakerName = null,
  openRebreed = false,
  onRebreedOpened,
  onSowDied,
}: PendingBreedingCardProps) {
  const { t, language } = useLanguage()
  const isUnsuccessful = breeding.pregnancyStatus === 'unsuccessful'
  const attempts = breeding.breedingAttempts.length
  const today = getTodayString()
  const breedingInFuture = breeding.breedingDate > today
  // Nobody can tell before the first heat check (Day 18).
  const confirmFrom = confirmFromDate(breeding.breedingDate)
  const confirmTooEarly = !breedingInFuture && today < confirmFrom
  const lastAttempt = breeding.breedingAttempts[breeding.breedingAttempts.length - 1]
  // A lost pregnancy: rebreeding guidance counts from when it was lost.
  const lost = isUnsuccessful && lastAttempt?.lostDate ? lastAttempt : null
  const failedAttemptDate = lost?.lostDate ?? lastAttempt?.date ?? breeding.breedingDate

  const [rebreeding, setRebreeding] = useState(isUnsuccessful && openRebreed)
  useEffect(() => {
    if (isUnsuccessful && openRebreed) onRebreedOpened?.()
    // Only when the card first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // "Are you sure?" before Confirm Pregnant / Not pregnant.
  const [confirming, setConfirming] = useState(false)
  const [markingNotPregnant, setMarkingNotPregnant] = useState(false)
  // Guided pregnancy check (pending only): the suggested decision, and whether
  // any check was recorded for this attempt (Confirm asks first when not).
  const showChecks = !isUnsuccessful && !breedingInFuture && Boolean(onRecordCheck)
  const thisAttempt = attemptChecks(checks, breeding.id, breeding.breedingDate)
  const checkStatus = showChecks ? checkStatusOf(breeding.breedingDate, thisAttempt, today) : null
  const suggestion = checkStatus?.suggestion ?? null
  // "Not pregnant" from Day 18 too — earlier only once heat was recorded.
  const heatSeen = heatRecorded(thisAttempt)
  const notPregnantTooEarly = confirmTooEarly && !heatSeen

  function handleConfirmClick() {
    setConfirming(true)
  }

  function handleNotPregnantClick() {
    setMarkingNotPregnant(true)
  }

  // Return-to-heat guidance (informational only — never blocks the date).
  // Two different values: days elapsed since the failed attempt as of TODAY
  // (the indicator), and the gap to the SELECTED rebreeding date (below).
  const heat = returnToHeatStatus(failedAttemptDate, today)
  // Lost because she came back into heat: she was in heat the day it was
  // noticed — no "too early" from then; her next heat is ~3 weeks later.
  const seenInHeat = lost?.lostReason === 'returned-to-heat'
  const nextHeat = addDaysToDate(failedAttemptDate, 21)
  const heatDaysToGo = daysBetweenDates(today, heat.windowStart)
  /** "Nov 13" — a date without its year. */
  const shortDate = (iso: string) => formatReadableDate(iso, language).replace(/,? \d{4}$/, '')

  // Resolve the stored boarId (a boar document id) to its number for display.
  const currentBoarLabel =
    availableBoars.find((b) => b.id === breeding.boarId)?.boarNumber ??
    breeding.boarId


  return (
    <>
      <div
        data-testid={`pending-card-${breeding.id}`}
        data-sow-id={breeding.sowId}
        // 11 rows shared with the cards beside it (subgrid): every section
        // sits at the same height across the row, whatever the situation.
        // Needs rebreeding: a plain stack (no empty rows), button at the bottom.
        className={`relative overflow-hidden ${isUnsuccessful ? 'flex flex-col' : 'row-span-11 grid grid-rows-subgrid gap-y-0'} mb-4 rounded-2xl border border-neutral-100 bg-white px-4 pb-4 pt-5 shadow-sm`}
      >
        {/* Same look as the Sows & Boars card: a strip in her stage's colour
            (amber waiting, red unsuccessful). */}
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 ${isUnsuccessful ? 'h-[3px] bg-red-500/85' : 'h-1 bg-amber-400'}`}
        />

        {/* Sow info */}
        <div className="contents">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-neutral-900">{breeding.sowNumber}</h3>
              <p data-testid="pending-card-subtitle" className="truncate text-sm text-neutral-500">
                {breeding.breed || '—'}
                {/* With the heat check box, her bred date sits up here. */}
                {showChecks && onRecordCheck && <> · {t('sowCardBredOn', { date: shortDate(breeding.breedingDate) })}</>}
                {/* Needs rebreeding: when and with which boar, up here too. */}
                {isUnsuccessful && (
                  <span data-testid="card-bred-line">
                    {' · '}
                    {t('sowCardBredOn', { date: formatDisplayDate(breeding.breedingDate, language) })}
                    {breeding.boarId && <> · {currentBoarLabel}</>}
                  </span>
                )}
                {attempts > 1 && <> · {t('attemptNumber', { n: attempts })}</>}
              </p>
              {isUnsuccessful && (
                <p data-testid="card-status-line" className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-700">
                  <XCircle className="size-3.5 flex-shrink-0" />
                  {lost
                    ? t('cardLostLine', {
                        date: shortDate(lost.lostDate ?? ''),
                        reason:
                          t(LOST_REASON_KEYS[lost.lostReason ?? 'other'] ?? 'lostReasonOther') +
                          (lost.lostNote ? `: ${lost.lostNote}` : ''),
                      })
                    : t('cardNotPregnant')}
                </p>
              )}
              {caretakerSlot}
            </div>
            <div className="flex gap-1">
              {/* Not pregnant: nothing left to fix — Rebreed is the next step
                  (Delete stays for a real mistake). */}
              {!isUnsuccessful && (
                <button
                  type="button"
                  onClick={onEdit}
                  aria-label={t('editBreeding')}
                  className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
                >
                  <Pencil className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onDelete}
                aria-label={t('deleteBreeding')}
                className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>

          <div className="contents">
            {/* Row 2: bred date (when there's no heat box) and boar — always there. */}
            {isUnsuccessful ? (
              <div />
            ) : (
            <div className="mt-2 space-y-1">
            {/* With the heat check box, the bred date sits in it. */}
            {!(showChecks && onRecordCheck) && (
              <div className="flex items-center gap-2 text-sm text-neutral-600">
                <Calendar className="size-4" />
                <span>{t('bredOn', { date: formatDisplayDate(breeding.breedingDate, language) })}</span>
              </div>
            )}
            {breeding.boarId && (
              <div className="text-sm text-neutral-500">
                {t('boarLabel', { name: currentBoarLabel })}
              </div>
            )}
            </div>
            )}
            {/* At-a-glance return-to-heat status (counted to today). */}
            {showChecks && onRecordCheck && (
              <PregnancyCheckPanel
                breeding={breeding}
                checks={checks}
                onRecord={onRecordCheck}
                onDelete={(id) => onDeleteCheck?.(id)}
                remindersOn={remindersOn}
                onAssign={onAssignCheck}
                hasCaretaker={hasCaretaker}
                caretakerName={caretakerName}
                openTask={openHeatTask}
                onChangeTask={onChangeHeatTask}
                reminderHour={reminderHour}
                onReminderSaved={onReminderSaved}
              />
            )}
            {/* No heat box (rebreeding / bred in the future): the chips, then
                empty rows so the card still has its 11 rows. */}
            {!(showChecks && onRecordCheck) && (
              <>
            <div>
            {isUnsuccessful && seenInHeat && (
              <RebreedHeatBox
                phase={today <= failedAttemptDate ? 'window' : 'before'}
                title={
                  today <= failedAttemptDate
                    ? t('heatSeenNowTitle', { date: shortDate(failedAttemptDate) })
                    : t('heatSeenTitle', { date: shortDate(failedAttemptDate) })
                }
                body={
                  today <= failedAttemptDate
                    ? t('heatSeenNowBody')
                    : t('heatSeenNextBody', { date: shortDate(nextHeat) })
                }
              />
            )}
            {isUnsuccessful && !seenInHeat && (
              <RebreedHeatBox
                phase={heat.phase}
                title={
                  heat.phase === 'window'
                    ? t('heatNowTitle')
                    : heat.phase === 'before'
                      ? t('heatSoonTitle', { from: shortDate(heat.windowStart), to: shortDate(heat.windowEnd) })
                      : t('heatPastTitle')
                }
                body={
                  heat.phase === 'window'
                    ? t('heatNowBody', { from: shortDate(heat.windowStart), to: shortDate(heat.windowEnd) })
                    : heat.phase === 'before'
                      ? heatDaysToGo === 1
                        ? t('heatSoonBodyOne')
                        : t('heatSoonBody', { n: heatDaysToGo })
                      : t('heatPastBody', { from: shortDate(heat.windowStart), to: shortDate(heat.windowEnd) })
                }
              />
            )}
            </div>
            <div /><div /><div /><div /><div /><div />
              </>
            )}
          </div>
        </div>

        {/* Actions — pushed to the bottom so the buttons line up across a row. */}
        <div className="contents">
        {/* Row 10: one line right above the buttons, the same place on every
            card: amber when it's a 'not yet', grey when it's just what's next. */}
        <div className={isUnsuccessful ? 'hidden' : 'self-end pt-3'}>
        {!isUnsuccessful && !confirmTooEarly && showChecks && thisAttempt.length === 0 && (
          <p data-testid="no-heat-check-yet" className="pt-1 text-center text-xs text-amber-700">
            {t('noHeatCheckYet')}
          </p>
        )}
        {!isUnsuccessful && confirmTooEarly && (
          <p data-testid="confirm-from-day" className="pt-1 text-center text-xs text-amber-700">
            {t('confirmFromDay', { date: formatDisplayDate(confirmFrom, language) })}
          </p>
        )}
        {!isUnsuccessful && breedingInFuture && (
          <p data-testid="confirm-available-from" className="pt-1 text-center text-xs text-amber-700">
            {t('confirmAvailableFrom', { date: formatDisplayDate(breeding.breedingDate, language) })}
          </p>
        )}
        {!isUnsuccessful && !confirmTooEarly && thisAttempt.length > 0 && suggestion === 'confirm' && (
          <p data-testid="checks-done-line" className="pt-1 text-center text-xs text-neutral-500">
            {t('recordChecksDone')}
          </p>
        )}
        {!isUnsuccessful &&
          !confirmTooEarly &&
          thisAttempt.length > 0 &&
          suggestion !== 'confirm' &&
          checkStatus &&
          ['waiting-second', 'second-due'].includes(checkStatus.phase) && (
            <p data-testid="next-check-line" className="pt-1 text-center text-xs text-neutral-500">
              {t('nextCheckWindow', {
                from: formatReadableDate(checkStatus.windows.second.from, language).replace(/,? \d{4}$/, ''),
                to: formatReadableDate(checkStatus.windows.second.to, language).replace(/,? \d{4}$/, ''),
              })}
            </p>
          )}
        </div>
        {/* Row 11: the buttons (and "Sow died?" under them). */}
        <div className={isUnsuccessful ? 'mt-auto pt-4' : 'pt-2'}>
        <div className="flex gap-2">
          {isUnsuccessful ? (
            <button
              type="button"
              onClick={() => setRebreeding(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <RefreshCw className="size-4" />
              {t('rebreedTitle', { sow: breeding.sowNumber })}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleConfirmClick}
                disabled={busy || breedingInFuture || confirmTooEarly}
                data-suggested={suggestion === 'confirm' ? 'true' : undefined}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                  showChecks && suggestion !== 'confirm'
                    ? 'border-2 border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 disabled:border-emerald-200 disabled:text-emerald-300'
                    : 'border-2 border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 disabled:border-emerald-300 disabled:bg-emerald-300'
                }`}
              >
                <CheckCircle2 className="size-4" />
                {t('confirmPregnant')}
              </button>
              <button
                type="button"
                onClick={handleNotPregnantClick}
                disabled={busy || breedingInFuture || notPregnantTooEarly}
                data-testid="not-pregnant-button"
                data-suggested={suggestion === 'unsuccessful' ? 'true' : undefined}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  suggestion === 'unsuccessful'
                    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
                    : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                }`}
              >
                <XCircle className="size-4" />
                {t('notPregnantButton')}
              </button>
            </>
          )}
        </div>
        {onSowDied && (
          <div className="pt-1.5 text-center">
            <SowDiedLink onClick={onSowDied} />
          </div>
        )}
        </div>
        </div>
      </div>
        {/* Confirm / Not pregnant: asked first (shared with her Sow page). */}
        {confirming && (
          <ConfirmPregnantDialog
            breeding={breeding}
            checks={checks}
            withChecks={showChecks}
            onConfirm={() => {
              setConfirming(false)
              onConfirm()
            }}
            onCancel={() => setConfirming(false)}
          />
        )}
        {markingNotPregnant && (
          <NotPregnantDialog
            breeding={breeding}
            checks={checks}
            onConfirm={(reason) => {
              setMarkingNotPregnant(false)
              onUnsuccessful(reason)
            }}
            onCancel={() => setMarkingNotPregnant(false)}
          />
        )}
        {/* Rebreed form — in a modal, so the card (and the grid) never resizes. */}
        <RebreedModal
          breeding={breeding}
          availableBoars={availableBoars}
          open={isUnsuccessful && rebreeding}
          busy={busy}
          onClose={() => setRebreeding(false)}
          onRebreed={(input) => {
            onRebreed(input)
            setRebreeding(false)
          }}
        />
    </>
  )
}
