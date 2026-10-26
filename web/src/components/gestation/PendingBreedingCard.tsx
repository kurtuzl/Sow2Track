import { useId, useState, type ReactNode } from 'react'
import {
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Info,
  Pencil,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { DateField } from '../ui/DateField'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Modal } from '../ui/Modal'
import { formatDisplayDate, formatReadableDate, getTodayString } from '../../lib/dates'
import {
  daysBetweenDates,
  RETURN_TO_HEAT_MAX_DAYS,
  RETURN_TO_HEAT_MIN_DAYS,
  returnToHeatStatus,
  type ReturnToHeatPhase,
} from '../../lib/gestation'
import type { TranslationKey } from '../../lib/i18n/translations'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding } from '../../lib/types'
import type { NotPregnantReason, RebreedInput } from '../../lib/api/breedings'
import { PregnancyCheckPanel } from './PregnancyCheckPanel'
import { LOST_REASON_KEYS, confirmFromDate } from '../../lib/gestation'
import {
  attemptChecks,
  checkStatusOf,
  checksDisagree,
  heatRecorded,
  type OpenHeatTask,
  type PregnancyCheck,
  type PregnancyCheckInput,
} from '../../lib/pregnancyCheck'

// Return-to-heat indicator tone per phase (informational only).
const HEAT_PHASE: Record<
  ReturnToHeatPhase,
  { text: string; chip: string; bar: string; callout: string; chipKey: TranslationKey; messageKey: TranslationKey }
> = {
  before: {
    text: 'text-blue-700',
    chip: 'bg-blue-50 text-blue-700 ring-blue-200',
    bar: 'bg-blue-500',
    callout: 'bg-blue-50 text-blue-800',
    chipKey: 'heatChipBefore',
    messageKey: 'heatPhaseBefore',
  },
  window: {
    text: 'text-emerald-700',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    bar: 'bg-emerald-500',
    callout: 'bg-emerald-50 text-emerald-800',
    chipKey: 'heatChipWindow',
    messageKey: 'heatPhaseWindow',
  },
  beyond: {
    text: 'text-amber-700',
    chip: 'bg-amber-50 text-amber-700 ring-amber-200',
    bar: 'bg-amber-500',
    callout: 'bg-amber-50 text-amber-800',
    chipKey: 'heatChipBeyond',
    messageKey: 'heatPhaseBeyond',
  },
}

/** Position of day 18 on the 0–24 day timeline, as a percentage. */
const WINDOW_START_PCT = (RETURN_TO_HEAT_MIN_DAYS / RETURN_TO_HEAT_MAX_DAYS) * 100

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
  /** "Caretaker: … · Change" under her name (Owner). */
  caretakerSlot?: ReactNode
  /** Her active caretaker's name — "Give to Kurtaker" (null: none). */
  caretakerName?: string | null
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
  caretakerSlot,
  caretakerName = null,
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
  const boarSelectId = useId()

  const [rebreeding, setRebreeding] = useState(false)
  // "Are you sure?" before Confirm Pregnant / Not pregnant.
  const [confirming, setConfirming] = useState(false)
  const [markingNotPregnant, setMarkingNotPregnant] = useState(false)
  const [notPregnantReason, setNotPregnantReason] = useState<NotPregnantReason>('heat-seen')
  // Guided pregnancy check (pending only): the suggested decision, and whether
  // any check was recorded for this attempt (Confirm asks first when not).
  const showChecks = !isUnsuccessful && !breedingInFuture && Boolean(onRecordCheck)
  const thisAttempt = attemptChecks(checks, breeding.id, breeding.breedingDate)
  const checkStatus = showChecks ? checkStatusOf(breeding.breedingDate, thisAttempt, today) : null
  const suggestion = checkStatus?.suggestion ?? null
  // "Not pregnant" from Day 18 too — earlier only once heat was recorded.
  const heatSeen = heatRecorded(thisAttempt)
  const notPregnantTooEarly = confirmTooEarly && !heatSeen

  // Confirm: always one short question — what happens, and how sure.
  const confirmNote = !showChecks
    ? null
    : thisAttempt.length === 0
      ? t('confirmWithoutCheckBody', { sow: breeding.sowNumber })
      : checksDisagree(thisAttempt)
        ? t('heatMeaningDisagree')
        : checkStatus && ['waiting-second', 'second-due', 'second-missed'].includes(checkStatus.phase)
          ? t('confirmAfterFirstNote', {
              date: formatReadableDate(checkStatus.windows.second.from, language).replace(/,? \d{4}$/, ''),
            })
          : null

  function handleConfirmClick() {
    setConfirming(true)
  }

  function handleNotPregnantClick() {
    setNotPregnantReason(heatSeen ? 'heat-seen' : 'other')
    setMarkingNotPregnant(true)
  }
  const [rebreedDate, setRebreedDate] = useState(getTodayString())
  const [rebreedBoar, setRebreedBoar] = useState('')

  // Return-to-heat guidance (informational only — never blocks the date).
  // Two different values: days elapsed since the failed attempt as of TODAY
  // (the indicator), and the gap to the SELECTED rebreeding date (below).
  const heat = returnToHeatStatus(failedAttemptDate, today)
  const heatTone = HEAT_PHASE[heat.phase]
  const rebreedGap = rebreedDate ? daysBetweenDates(failedAttemptDate, rebreedDate) : null
  const earlyRebreed = rebreedGap !== null && rebreedGap >= 0 && rebreedGap < RETURN_TO_HEAT_MIN_DAYS
  const rebreedGapText =
    rebreedGap === null || rebreedGap < 0
      ? null
      : rebreedGap === 0
        ? t('rebreedGapSameDay')
        : rebreedGap === 1
          ? t('rebreedGapOneDay')
          : t('rebreedGapDays', { n: rebreedGap })

  // Resolve the stored boarId (a boar document id) to its number for display.
  const currentBoarLabel =
    availableBoars.find((b) => b.id === breeding.boarId)?.boarNumber ??
    breeding.boarId

  function submitRebreed() {
    if (!rebreedDate) return
    onRebreed({ breedingDate: rebreedDate, boarId: rebreedBoar || undefined })
    setRebreeding(false)
    setRebreedDate(getTodayString())
    setRebreedBoar('')
  }

  return (
    <>
      <div
        data-testid={`pending-card-${breeding.id}`}
        data-sow-id={breeding.sowId}
        // 11 rows shared with the cards beside it (subgrid): every section
        // sits at the same height across the row, whatever the situation.
        className="relative row-span-11 grid grid-rows-subgrid gap-y-0 overflow-hidden rounded-2xl border border-neutral-100 bg-white px-4 pb-4 pt-5 shadow-sm"
      >
        {/* Same look as the Sows & Boars card: a strip in her stage's colour
            (amber waiting, red unsuccessful). */}
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-1 ${isUnsuccessful ? 'bg-red-500' : 'bg-amber-400'}`}
        />

        {/* Sow info */}
        <div className="contents">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-neutral-900">{breeding.sowNumber}</h3>
              <p data-testid="pending-card-subtitle" className="truncate text-sm text-neutral-500">
                {breeding.breed || '—'}
                {attempts > 1 && <> · {t('attemptNumber', { n: attempts })}</>}
              </p>
              {isUnsuccessful && (
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-700">
                  <XCircle className="size-3.5" />
                  {t('breedingUnsuccessful')}
                </p>
              )}
              {caretakerSlot}
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={onEdit}
                aria-label={t('editBreeding')}
                className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
              >
                <Pencil className="size-4" />
              </button>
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
              />
            )}
            {/* No heat box (rebreeding / bred in the future): the chips, then
                empty rows so the card still has its 11 rows. */}
            {!(showChecks && onRecordCheck) && (
              <>
            <div className="mt-2">
            {lost && (
              <span
                data-testid="card-lost-chip"
                className="mt-1 inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200"
              >
                {t('pregnancyLostChip', {
                  date: formatDisplayDate(lost.lostDate ?? '', language),
                  reason:
                    t(LOST_REASON_KEYS[lost.lostReason ?? 'other'] ?? 'lostReasonOther') +
                    (lost.lostNote ? `: ${lost.lostNote}` : ''),
                })}
              </span>
            )}
            {isUnsuccessful && !lost && (
              <span
                data-testid="card-heat-chip"
                data-phase={heat.phase}
                className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${heatTone.chip}`}
              >
                {t('heatDayValue', { day: heat.daysElapsed })} · {t(heatTone.chipKey)}
              </span>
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
        <div className="self-end pt-3">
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
        {/* Row 11: the buttons. */}
        <div className="flex gap-2 pt-2">
          {isUnsuccessful ? (
            <button
              type="button"
              onClick={() => setRebreeding(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <RefreshCw className="size-4" />
              {t('rebreedSow')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleConfirmClick}
                disabled={busy || breedingInFuture || confirmTooEarly}
                data-suggested={suggestion === 'confirm' ? 'true' : undefined}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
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
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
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
        </div>
      </div>
        {/* Confirm: what happens next, and how sure the checks are. */}
        {confirming && (
          <ConfirmDialog
            icon={CheckCircle2}
            tone="emerald"
            testId="confirm-pregnant-dialog"
            confirmTestId="confirm-pregnant-yes"
            title={t('confirmDialogTitle', { sow: breeding.sowNumber })}
            message={t('confirmDialogBody', {
              date: formatReadableDate(breeding.expectedFarrowingDate, language),
            })}
            confirmLabel={t('confirmPregnant')}
            cancelLabel={t('cancel')}
            onConfirm={() => {
              setConfirming(false)
              onConfirm()
            }}
            onCancel={() => setConfirming(false)}
          >
            {confirmNote && (
              <p data-testid="confirm-without-check" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-left text-xs text-amber-800">
                {confirmNote}
              </p>
            )}
          </ConfirmDialog>
        )}
        {/* Not pregnant: asked first, with why. */}
        {markingNotPregnant && (
          <ConfirmDialog
            icon={XCircle}
            tone="red"
            testId="not-pregnant-dialog"
            confirmTestId="not-pregnant-yes"
            title={t('notPregnantTitle', { sow: breeding.sowNumber })}
            message={t('notPregnantBody')}
            confirmLabel={t('notPregnantButton')}
            cancelLabel={t('cancel')}
            onConfirm={() => {
              setMarkingNotPregnant(false)
              onUnsuccessful(notPregnantReason)
            }}
            onCancel={() => setMarkingNotPregnant(false)}
          >
            <fieldset className="mt-3 text-left">
              <legend className="mb-1.5 text-xs font-semibold text-neutral-700">{t('notPregnantWhy')}</legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['heat-seen', 'notPregnantReasonHeat'],
                    ['other', 'notPregnantReasonOther'],
                  ] as const
                ).map(([value, key]) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                      notPregnantReason === value ? 'border-red-300 bg-red-50 text-red-800' : 'border-neutral-200 text-neutral-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`not-pregnant-${breeding.id}`}
                      checked={notPregnantReason === value}
                      onChange={() => setNotPregnantReason(value)}
                      className="size-4 text-red-600 focus:ring-red-500"
                    />
                    {t(key)}
                  </label>
                ))}
              </div>
            </fieldset>
          </ConfirmDialog>
        )}
        {/* Rebreed form — in a modal, so the card (and the grid) never resizes. */}
        <Modal
          open={isUnsuccessful && rebreeding}
          onClose={() => setRebreeding(false)}
          title={t('rebreedSow')}
          description={`${breeding.sowNumber}${breeding.breed ? ` · ${breeding.breed}` : ''}`}
        >
          <div className="p-6">
            <p className="mb-3 text-sm font-medium text-neutral-700">
              {t('enterNewBreedingDetails')}
            </p>
            <div className="space-y-3">
              <DateField
                label={t('newBreedingDate')}
                required
                value={rebreedDate}
                onChange={setRebreedDate}
                minDate={failedAttemptDate}
                maxDate={today}
              />
              {rebreedGapText && (
                <p
                  data-testid="rebreed-gap"
                  data-early={earlyRebreed ? 'true' : 'false'}
                  className={`-mt-1 flex items-start gap-1.5 text-xs ${earlyRebreed ? 'text-amber-700' : 'text-neutral-500'}`}
                >
                  <CalendarCheck aria-hidden="true" className="mt-px size-3.5 flex-shrink-0" />
                  <span>
                    <span className="font-medium">{t('selectedRebreedDateLabel')}:</span> {rebreedGapText}
                  </span>
                </p>
              )}
              {/* Return-to-heat guide — informational only, counted to TODAY. */}
              <div
                data-testid="rebreed-heat-info"
                data-phase={heat.phase}
                className="rounded-xl border border-neutral-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700">
                    <Info aria-hidden="true" className="size-4 flex-shrink-0 text-neutral-400" />
                    {t('heatIndicatorTitle')}
                  </span>
                  <span
                    data-testid="heat-chip"
                    className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${heatTone.chip}`}
                  >
                    {t(heatTone.chipKey)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                  <div>
                    <p data-testid="heat-day" className="leading-none">
                      <span className={`text-2xl font-bold ${heatTone.text}`}>
                        {t('heatDayValue', { day: heat.daysElapsed })}
                      </span>{' '}
                      <span className="text-sm font-medium text-neutral-500">{t('heatOfWindow')}</span>
                    </p>
                    <p className="mt-1.5 text-xs text-neutral-500">{t('heatDaysSinceLabel')}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs text-neutral-500">{t('heatExpectedLabel')}</p>
                    <p data-testid="heat-window" className="mt-0.5 text-sm font-semibold text-neutral-800">
                      {formatReadableDate(heat.windowStart, language)} – {formatReadableDate(heat.windowEnd, language)}
                    </p>
                  </div>
                </div>

                {/* Timeline 0 → 24 days: the usual 18–24 window is highlighted;
                    the dot marks today. */}
                <div className="mt-4">
                  <div
                    role="progressbar"
                    aria-label={t('heatDaysSinceLabel')}
                    aria-valuemin={0}
                    aria-valuemax={RETURN_TO_HEAT_MAX_DAYS}
                    aria-valuenow={Math.min(heat.daysElapsed, RETURN_TO_HEAT_MAX_DAYS)}
                    aria-valuetext={t('heatDayOfWindow', { day: heat.daysElapsed })}
                    className="relative h-2 rounded-full bg-neutral-100"
                  >
                    <div
                      className="absolute inset-y-0 right-0 rounded-r-full bg-emerald-100"
                      style={{ left: `${WINDOW_START_PCT}%` }}
                    />
                    <div
                      data-testid="heat-progress"
                      className={`absolute inset-y-0 left-0 rounded-full ${heatTone.bar}`}
                      style={{ width: `${heat.progress}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className={`absolute top-1/2 size-3.5 rounded-full border-2 border-white shadow ${heatTone.bar}`}
                      style={{ left: `${heat.progress}%`, transform: `translate(-${heat.progress}%, -50%)` }}
                    />
                  </div>
                  <div aria-hidden="true" className="relative mt-1 h-4 text-[11px] text-neutral-400">
                    <span className="absolute left-0">0</span>
                    <span className="absolute -translate-x-1/2 font-medium text-emerald-600" style={{ left: `${WINDOW_START_PCT}%` }}>
                      18
                    </span>
                    <span className="absolute right-0 font-medium text-emerald-600">24</span>
                  </div>
                </div>

                <p data-testid="heat-status" className={`mt-2 rounded-lg px-2.5 py-2 text-xs font-medium ${heatTone.callout}`}>
                  {t(heatTone.messageKey)}
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">{t('rebreedHeatInfo')}</p>
              </div>
              <div>
                <label
                  htmlFor={boarSelectId}
                  className="mb-1.5 block text-sm font-medium text-neutral-700"
                >
                  {t('boarOptional')}
                </label>
                <select
                  id={boarSelectId}
                  value={rebreedBoar}
                  onChange={(e) => setRebreedBoar(e.target.value)}
                  className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">
                    {breeding.boarId ? t('sameAsBeforeWithBoar', { name: currentBoarLabel }) : t('sameAsBefore')}
                  </option>
                  {availableBoars.map((boar) => (
                    <option key={boar.id} value={boar.id}>
                      {boar.boarNumber} — {boar.breed || t('unknownBreed')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={submitRebreed}
                  disabled={busy}
                  className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300"
                >
                  {t('confirmRebreed')}
                </button>
                <button
                  type="button"
                  onClick={() => setRebreeding(false)}
                  className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          </div>
        </Modal>
    </>
  )
}
