import { useState, type ReactNode } from 'react'
import { Calendar, Check, History, Home, Lock, Pencil, RotateCcw, Syringe, TrendingUp, Trash2 } from 'lucide-react'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { penTransferStatus } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import {
  cappedGestationDay,
  daysUntilFarrowing,
  farrowingCountdownLabel,
  farrowingUrgency,
  gestationDay,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'

type PenView = 'upcoming' | 'today' | 'overdue' | 'done'

const PEN_TONE: Record<PenView, { box: string; icon: string; head: string }> = {
  upcoming: { box: 'border-neutral-200 bg-neutral-50', icon: 'text-neutral-500', head: 'text-neutral-900' },
  today: { box: 'border-amber-200 bg-amber-50', icon: 'text-amber-600', head: 'text-amber-800' },
  overdue: { box: 'border-red-200 bg-red-50', icon: 'text-red-600', head: 'text-red-700' },
  done: { box: 'border-emerald-200 bg-emerald-50', icon: 'text-emerald-600', head: 'text-emerald-800' },
}

/** The farrowing-pen move as one plain sentence + one detail line, with a
 *  single date. "Mark as moved" is greyed out until the move day (7 days
 *  before farrowing), asks before saving, and can be undone:
 *    Move to farrowing pen on Dec 25, 2026 — In 76 days · 7 days before farrowing
 *    Move to farrowing pen today           — Dec 25, 2026 · 7 days before …   [Mark as moved]
 *    Move to farrowing pen — 2 days late   — Was due Dec 25, 2026             [Mark as moved]
 *    Moved to farrowing pen                — On Dec 25, 2026                  [Undo] */
function PenTransferLine({
  record,
  sowLabel,
  expectedFarrowingDate,
  onMarkMoved,
  onUndoMoved,
  busy,
}: {
  record: VaccinationRecord
  sowLabel: string
  expectedFarrowingDate: string
  onMarkMoved?: () => void
  onUndoMoved?: () => void
  busy: boolean
}) {
  const { t, language } = useLanguage()
  // Asked before saving — a stray click shouldn't mark her as moved.
  const [confirming, setConfirming] = useState(false)
  const s = penTransferStatus(record, expectedFarrowingDate, getTodayString())
  const date = formatDisplayDate(s.target, language)
  const before = s.daysBeforeFarrowing
  const view: PenView =
    s.state === 'done'
      ? 'done'
      : s.state === 'overdue'
        ? 'overdue'
        : s.daysUntil === 0
          ? 'today'
          : 'upcoming'
  const head =
    view === 'done'
      ? t('penHeadDone')
      : view === 'overdue'
        ? s.overdueDays === 1
          ? t('penHeadOverdueOne')
          : t('penHeadOverdue', { n: s.overdueDays })
        : view === 'today'
          ? t('penHeadToday')
          : t('penHeadUpcoming', { date })
  const sub =
    view === 'done'
      ? t('penSubDone', { date: formatDisplayDate(record.completedDate, language) })
      : view === 'overdue'
        ? t('penSubOverdue', { date })
        : view === 'today'
          ? t('penSubToday', { date, before })
          : s.daysUntil === 1
              ? t('penSubUpcomingTomorrow', { before })
              : t('penSubUpcoming', { n: s.daysUntil, before })
  const tone = PEN_TONE[view]
  return (
    <div
      data-testid="gestation-card-pen-transfer"
      data-state={s.state}
      data-view={view}
      className={`mt-2 flex items-center gap-3 rounded-xl border p-3 ${tone.box}`}
    >
      <div className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-white">
        {view === 'done' ? <Check className={`size-4 ${tone.icon}`} /> : <Home className={`size-4 ${tone.icon}`} />}
      </div>
      <div className="min-w-0 flex-1">
        <div data-testid="pen-transfer-head" className={`text-sm font-semibold ${tone.head}`}>
          {head}
        </div>
        <div data-testid="pen-transfer-sub" className="text-xs text-neutral-600">
          {sub}
        </div>
      </div>
      {/* The button always says what it does; until the move day it's
          greyed out with a lock (the headline says which day). */}
      {view !== 'done' && onMarkMoved && (
        <div className="flex flex-shrink-0 flex-col items-end">
          <button
            type="button"
            data-testid="pen-transfer-mark-moved"
            onClick={() => setConfirming(true)}
            disabled={busy || !s.canMarkMoved}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
          >
            {!s.canMarkMoved && <Lock className="size-3" />}
            {t('penTransferMarkMoved')}
          </button>
        </div>
      )}
      {/* Undo right on the card — fixes an accidental "Mark as moved". */}
      {view === 'done' && onUndoMoved && (
        <button
          type="button"
          data-testid="pen-transfer-undo"
          onClick={onUndoMoved}
          disabled={busy}
          className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="size-3" />
          {t('penUndo')}
        </button>
      )}

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            data-testid="pen-transfer-confirm"
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-left shadow-xl"
          >
            <h3 className="mb-1 font-semibold text-neutral-900">{t('penConfirmTitle')}</h3>
            <p className="mb-4 text-sm leading-relaxed text-neutral-500">
              {t('penConfirmMessage', {
                sow: sowLabel,
                date: formatDisplayDate(getTodayString(), language),
              })}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                data-testid="pen-transfer-confirm-yes"
                onClick={() => {
                  setConfirming(false)
                  onMarkMoved?.()
                }}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                {t('penTransferMarkMoved')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const PILL_TONE: Record<ReturnType<typeof farrowingUrgency>, string> = {
  overdue: 'bg-red-50 text-red-700',
  near: 'bg-amber-50 text-amber-700',
  onTrack: 'bg-emerald-50 text-emerald-700',
}

interface GestationCardProps {
  breeding: Breeding
  onEdit: () => void
  onDelete: () => void
  onFarrowed: () => void
  /** This cycle's open Farrowing Day plan — shown only when one exists. */
  farrowingDayPlan?: VaccinationRecord[]
  /** This cycle's "Transfer to Farrowing Pen" plan — shown only when one exists. */
  penTransfer?: VaccinationRecord | null
  onMarkMoved?: () => void
  onUndoMoved?: () => void
  markingMoved?: boolean
  /** "Caretaker: … · Change" under her name (Owner). */
  caretakerSlot?: ReactNode
  /** How many plans from her last cycle can be used again (0/undefined = none). */
  previousPlanCount?: number
  onUsePreviousPlan?: () => void
  /** She came back into heat / aborted before farrowing. */
  onLost?: () => void
}

// Confirmed-gestation card — the gestation-tracking parts of the Figma Make
// "Sow in Gestation" card (`src/app/components/pages/Home.tsx`). Daily logs and
// health assessments belong to later slices.
export function GestationCard({
  breeding,
  onEdit,
  onDelete,
  onFarrowed,
  farrowingDayPlan = [],
  penTransfer = null,
  onMarkMoved,
  onUndoMoved,
  markingMoved = false,
  caretakerSlot,
  previousPlanCount = 0,
  onUsePreviousPlan,
  onLost,
}: GestationCardProps) {
  const { t, language } = useLanguage()
  const day = gestationDay(breeding.breedingDate)
  const daysLeft = daysUntilFarrowing(breeding.expectedFarrowingDate)
  const urgency = farrowingUrgency(daysLeft)
  const progress = gestationProgress(day, breeding.gestationDays)

  const pillLabel = farrowingCountdownLabel(daysLeft, t)
  // Progress text stops at the cycle length; the pill shows any overdue days.
  const shownDay = cappedGestationDay(day, breeding.gestationDays)

  return (
    <div
      data-testid="gestation-card"
      className="flex h-full flex-col rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-all hover:shadow-md"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-neutral-900">{breeding.sowNumber}</h3>
          <p className="text-sm text-neutral-600">{breeding.breed || '—'}</p>
        </div>
        {/* Never squeezed: "71 days left" stays on one line. */}
        <div className="flex flex-shrink-0 items-center gap-2">
          <span
            data-testid="farrowing-countdown-pill"
            className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${PILL_TONE[urgency]}`}
          >
            {pillLabel}
          </span>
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

      {/* Own full-width row, so "Kurtaker can farrow this sow" (and the
          longer Tagalog) isn't squeezed beside the countdown pill. */}
      {caretakerSlot && (
        <div data-testid="gestation-card-caretaker" className="-mt-1 mb-3">
          {caretakerSlot}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <Calendar className="size-4" />
          <span>{t('expectedShort', { date: formatDisplayDate(breeding.expectedFarrowingDate, language) })}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <TrendingUp className="size-4" />
          <span>{t('dayOfGestation', { day })}</span>
        </div>

        <div className="pt-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs text-neutral-600">{t('gestationProgress')}</span>
            <span className="text-xs font-semibold text-emerald-600">{progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
            <span>{t('dayOfTotalDays', { day: shownDay, total: breeding.gestationDays })}</span>
            <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-medium leading-normal text-emerald-700">
              {t('weekOfTotalWeeks', {
                week: gestationWeek(shownDay),
                total: totalGestationWeeks(breeding.gestationDays),
              })}
            </span>
          </div>
        </div>

        {penTransfer && (
          <PenTransferLine
            record={penTransfer}
            sowLabel={breeding.sowNumber}
            expectedFarrowingDate={breeding.expectedFarrowingDate}
            onMarkMoved={onMarkMoved}
            onUndoMoved={onUndoMoved}
            busy={markingMoved}
          />
        )}

        {farrowingDayPlan.length > 0 && (
          <div
            data-testid="gestation-card-farrowing-plan"
            className="mt-2 flex items-start gap-2 rounded-xl border border-pink-100 bg-pink-50 p-3"
          >
            <Syringe className="mt-0.5 size-4 flex-shrink-0 text-pink-500" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-pink-900">{t('farrowingDayPlanTitle')}</div>
              <div className="text-sm text-pink-800">
                {farrowingDayPlan.map((r) => r.name).join(', ')} · {t('vaxOnFarrowingDay')}
              </div>
            </div>
          </div>
        )}

        {breeding.notes && (
          <div className="mt-2 rounded-xl bg-blue-50 p-3">
            <div className="mb-1 text-xs font-medium text-blue-900">{t('notes')}</div>
            <div className="text-sm text-blue-800">{breeding.notes}</div>
          </div>
        )}
      </div>

      {/* Pushed to the bottom so Farrowed lines up across a row, with or
          without the pen-move box. */}
      <div className="mt-auto space-y-2 pt-4">
        {/* Plan this pregnancy like her last one — one tap, then confirm. */}
        {previousPlanCount > 0 && onUsePreviousPlan && (
          <button
            type="button"
            data-testid="use-previous-plan"
            onClick={onUsePreviousPlan}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors duration-150 hover:bg-emerald-100"
          >
            <History className="size-4" />
            {t('previousPlanCardButton', { n: previousPlanCount })}
          </button>
        )}
        <button
          type="button"
          onClick={onFarrowed}
          className="w-full rounded-xl bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 transition-colors duration-150 hover:bg-blue-100"
        >
          {t('farrowed')}
        </button>
        {onLost && (
          <button
            type="button"
            data-testid="pregnancy-lost"
            onClick={onLost}
            className="w-full text-center text-xs text-neutral-500 underline-offset-2 hover:text-red-600 hover:underline"
          >
            {t('pregnancyLostButton')}
          </button>
        )}
      </div>
    </div>
  )
}
