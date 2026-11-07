import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, Droplets, Fence, Pencil, RotateCcw, StickyNote, Syringe, Trash2 } from 'lucide-react'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, completableFromOf, daysBetween, PEN_CLEANING, PEN_TRANSFER } from '../../lib/vaccinationTimeline'
import { penTransferStatus } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { SowDiedLink } from './SowDiedLink'
import { PenPickField, PenTag } from '../pens/PenControls'
import { farrowingPenOf } from '../../lib/pens'
import {
  cappedGestationDay,
  daysUntilFarrowing,
  farrowingUrgency,
  gestationDay,
  gestationProgress,
  gestationWeek,
  totalGestationWeeks,
} from '../../lib/gestation'

type PenView = 'upcoming' | 'today' | 'overdue' | 'done'

const PEN_TONE: Record<PenView, { icon: string; head: string }> = {
  upcoming: { icon: 'text-neutral-400', head: 'text-neutral-900' },
  today: { icon: 'text-amber-600', head: 'text-amber-800' },
  overdue: { icon: 'text-red-600', head: 'text-red-700' },
  done: { icon: 'text-emerald-600', head: 'text-emerald-700' },
}

/** The farrowing-pen move as one row on the card's list. "Mark as moved"
 *  shows from the move day (7 days before farrowing), asks before saving,
 *  and can be undone:
 *    Farrowing pen / Move her Dec 25 · in 76 days
 *    Farrowing pen / Move her today                     [Mark as moved]
 *    Farrowing pen / 2 days late — was due Dec 25       [Mark as moved]
 *    Farrowing pen / Moved Dec 24                       [Undo] */
function PenTransferLine({
  record,
  sowLabel,
  expectedFarrowingDate,
  onMarkMoved,
  onUndoMoved,
  busy,
  cleaningOpen = false,
  pens = [],
  sowPen = '',
}: {
  record: VaccinationRecord
  sowLabel: string
  expectedFarrowingDate: string
  /** [pen]: the pen she is in now, when picked. */
  onMarkMoved?: (pen?: string) => void
  onUndoMoved?: () => void
  busy: boolean
  /** Her pen cleaning isn't marked done yet — said when moving her (never blocks). */
  cleaningOpen?: boolean
  /** The farm's pens (none: the pen isn't asked). */
  pens?: string[]
  /** Her pen now. */
  sowPen?: string
}) {
  const { t, language } = useLanguage()
  // Asked before saving — a stray click shouldn't mark her as moved.
  const [confirming, setConfirming] = useState(false)
  // "Which pen is she in now?" — a farrowing pen if the farm has one.
  const [movePen, setMovePen] = useState('')
  const s = penTransferStatus(record, expectedFarrowingDate, getTodayString())
  // Short dates ("Dec 16") — the card's due date has no year either.
  const shortDate = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  const date = shortDate(s.target)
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
      ? t('penRowDone', { date: shortDate(record.completedDate ?? s.target) })
      : view === 'overdue'
        ? s.overdueDays === 1
          ? t('penRowLateOne', { date })
          : t('penRowLate', { n: s.overdueDays, date })
        : view === 'today'
          ? t('penRowToday')
          : s.daysUntil === 1
            ? t('penRowTomorrow', { date })
            : t('penRowUpcoming', { date, n: s.daysUntil })
  const tone = PEN_TONE[view]
  return (
    <div
      data-testid="gestation-card-pen-transfer"
      data-state={s.state}
      data-view={view}
      className="flex items-center gap-2.5 px-1 py-1.5"
    >
      {view === 'done' ? (
        <Check aria-hidden="true" className={`size-4 flex-shrink-0 ${tone.icon}`} />
      ) : (
        <Fence aria-hidden="true" className={`size-4 flex-shrink-0 ${tone.icon}`} />
      )}
      <p className="min-w-0 flex-1 text-xs">
        {view === 'done' && <span className="text-neutral-500">{t('penRowLabel')} · </span>}
        <span data-testid="pen-transfer-head" className={`font-semibold ${tone.head}`}>
          {head}
        </span>
      </p>
      {/* Always there, so you know where it is: light grey until the move
          day (a tap only says from when), solid green from the move day. */}
      {view !== 'done' && onMarkMoved && (
        <button
          type="button"
          data-testid="pen-transfer-mark-moved"
          data-ready={s.canMarkMoved ? 'yes' : 'no'}
          onClick={() => {
            if (!s.canMarkMoved) return void toast.info(t('penMoveTooEarly', { date, before: s.daysBeforeFarrowing }))
            setMovePen(farrowingPenOf(pens))
            setConfirming(true)
          }}
          disabled={busy}
          className={`flex-shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${s.canMarkMoved ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700' : 'border-neutral-200 bg-white text-neutral-400 hover:bg-neutral-50'}`}
        >
          {t('penTransferMarkMoved')}
        </button>
      )}
      {/* Undo right on the card — fixes an accidental "Mark as moved". */}
      {view === 'done' && onUndoMoved && (
        <button
          type="button"
          data-testid="pen-transfer-undo"
          onClick={onUndoMoved}
          disabled={busy}
          className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="size-3" />
          {t('penUndo')}
        </button>
      )}

      {confirming && (
        <ConfirmDialog
          icon={Fence}
          tone="emerald"
          testId="pen-transfer-confirm"
          confirmTestId="pen-transfer-confirm-yes"
          title={t('penConfirmTitle')}
          message={t('penConfirmMessage', {
            sow: sowLabel,
            date: formatDisplayDate(getTodayString(), language),
          })}
          cancelLabel={t('cancel')}
          confirmLabel={t('penTransferMarkMoved')}
          onCancel={() => setConfirming(false)}
          children={
            <>
              {cleaningOpen && (
                <p data-testid="pen-transfer-not-cleaned" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {t('penMoveNotCleaned')}
                </p>
              )}
              {pens.length > 0 && (
                <PenPickField
                  testId="pen-move-pick"
                  label={t('penQNow')}
                  hint={t('penNowHint')}
                  pens={pens}
                  current={sowPen}
                  value={movePen}
                  onChange={setMovePen}
                />
              )}
            </>
          }
          onConfirm={() => {
            setConfirming(false)
            onMarkMoved?.(movePen.trim() || undefined)
          }}
        />
      )}
    </div>
  )
}

/** Her pen cleaning — planned automatically with the pen move (10 days
 *  before farrowing), one row above it, same look:
 *    Pen cleaning / Clean her pen Dec 22 · in 67 days   [Mark as cleaned]
 *    Pen cleaning / Clean her pen today                 [Mark as cleaned]
 *    Pen cleaning / Cleaned Dec 22                      [Undo]
 *    Pen cleaning / Not planned                         [Add]   (sows confirmed before it existed)
 *    Pen cleaning / Not cleaned — she was moved           (moved before it was done)
 *  Always shown, so every card has the same rows. */
function PenCleaningLine({
  record,
  expectedFarrowingDate,
  penMoved,
  onMarkCleaned,
  onUndoCleaned,
  onAdd,
  busy,
}: {
  record: VaccinationRecord | null
  expectedFarrowingDate: string
  penMoved: boolean
  onMarkCleaned?: () => void
  onUndoCleaned?: () => void
  onAdd?: () => void
  busy: boolean
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const shortDate = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  if (!record) {
    // Planned by itself for a pregnancy confirmed now; Add for older ones,
    // while it can still be done before her move.
    const lastDay = addDaysToDate(expectedFarrowingDate, -PEN_CLEANING.lastDayBefore)
    const canAdd = !penMoved && Boolean(onAdd) && today <= lastDay
    return (
      <div data-testid="pen-cleaning" data-state="none" className="flex items-center gap-2.5 px-1 py-1.5">
        <Droplets aria-hidden="true" className="size-4 flex-shrink-0 text-neutral-400" />
        <p className="min-w-0 flex-1 text-xs">
          <span className="text-neutral-500">{t('penCleanLabel')} · </span>
          <span className="font-semibold text-neutral-600">{t('penCleanNotPlanned')}</span>
        </p>
        {canAdd && (
          <button
            type="button"
            data-testid="pen-cleaning-add"
            onClick={onAdd}
            className="flex-shrink-0 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
          >
            {t('penCleanAdd')}
          </button>
        )}
      </div>
    )
  }
  // Moved before it was done: say so (no button) instead of hiding the row.
  if (!record.completed && penMoved) {
    return (
      <div data-testid="pen-cleaning" data-state="skipped" className="flex items-center gap-2.5 px-1 py-1.5">
        <Droplets aria-hidden="true" className="size-4 flex-shrink-0 text-neutral-400" />
        <p className="min-w-0 flex-1 text-xs">
          <span className="text-neutral-500">{t('penCleanLabel')} · </span>
          <span data-testid="pen-cleaning-head" className="font-semibold text-neutral-600">{t('penCleanSkipped')}</span>
        </p>
      </div>
    )
  }
  const target = record.scheduledDate ?? today
  const daysUntil = daysBetween(today, target)
  const view: PenView = record.completed ? 'done' : daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'today' : 'upcoming'
  const date = shortDate(target)
  const head =
    view === 'done'
      ? t('penCleanDone', { date: shortDate(record.completedDate ?? target) })
      : view === 'overdue'
        ? -daysUntil === 1
          ? t('penCleanLateOne', { date })
          : t('penCleanLate', { n: -daysUntil, date })
        : view === 'today'
          ? t('penCleanToday')
          : daysUntil === 1
            ? t('penCleanTomorrow', { date })
            : t('penCleanUpcoming', { date, n: daysUntil })
  const tone = PEN_TONE[view]
  // A pen cleaned a little early still counts: from 14 days before farrowing.
  const from = completableFromOf(record, expectedFarrowingDate) ?? target
  const ready = today >= from
  return (
    <div data-testid="pen-cleaning" data-state={view} className="flex items-center gap-2.5 px-1 py-1.5">
      {view === 'done' ? (
        <Check aria-hidden="true" className={`size-4 flex-shrink-0 ${tone.icon}`} />
      ) : (
        <Droplets aria-hidden="true" className={`size-4 flex-shrink-0 ${tone.icon}`} />
      )}
      <p className="min-w-0 flex-1 text-xs">
        {view === 'done' && <span className="text-neutral-500">{t('penCleanLabel')} · </span>}
        <span data-testid="pen-cleaning-head" className={`font-semibold ${tone.head}`}>
          {head}
        </span>
      </p>
      {/* Same as "Mark as moved": light grey until its day (a tap only
          says from when), solid green from then. */}
      {view !== 'done' && onMarkCleaned && (
        <button
          type="button"
          data-testid="pen-cleaning-mark"
          data-ready={ready ? 'yes' : 'no'}
          onClick={() => (ready ? onMarkCleaned() : toast.info(t('penCleanTooEarly', { date: shortDate(from) })))}
          disabled={busy}
          className={`flex-shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${ready ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700' : 'border-neutral-200 bg-white text-neutral-400 hover:bg-neutral-50'}`}
        >
          {t('penCleanMark')}
        </button>
      )}
      {view === 'done' && onUndoCleaned && (
        <button
          type="button"
          data-testid="pen-cleaning-undo"
          onClick={onUndoCleaned}
          disabled={busy}
          className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="size-3" />
          {t('penUndo')}
        </button>
      )}
    </div>
  )
}

/** No pen move planned (deleted before it became part of every pregnancy):
 *  "Farrowing pen / Not planned" — with [Add] while it can still be done. */
function PenTransferAddLine({ expectedFarrowingDate, onAdd }: { expectedFarrowingDate: string; onAdd?: () => void }) {
  const { t } = useLanguage()
  const canAdd = Boolean(onAdd) && getTodayString() <= addDaysToDate(expectedFarrowingDate, -PEN_TRANSFER.lastDayBefore)
  return (
    <div data-testid="pen-transfer-none" className="flex items-center gap-2.5 px-1 py-1.5">
      <Fence aria-hidden="true" className="size-4 flex-shrink-0 text-neutral-400" />
      <p className="min-w-0 flex-1 text-xs">
        <span className="text-neutral-500">{t('penRowLabel')} · </span>
        <span className="font-semibold text-neutral-600">{t('penCleanNotPlanned')}</span>
      </p>
      {canAdd && (
        <button
          type="button"
          data-testid="pen-transfer-add"
          onClick={onAdd}
          className="flex-shrink-0 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
        >
          {t('penCleanAdd')}
        </button>
      )}
    </div>
  )
}

/** Same look as the Sows & Boars card: a strip on top and a tinted box with
 *  one big number — green on track, amber near farrowing, red overdue. */
const URGENCY_TONE: Record<ReturnType<typeof farrowingUrgency>, { strip: string; box: string; big: string }> = {
  overdue: { strip: 'bg-red-500', box: 'border-red-100 bg-red-50/70', big: 'text-red-700' },
  near: { strip: 'bg-amber-400', box: 'border-amber-100 bg-amber-50/70', big: 'text-amber-800' },
  onTrack: { strip: 'bg-emerald-500', box: 'border-emerald-100 bg-emerald-50/70', big: 'text-emerald-700' },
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
  /** [pen]: "Which pen is she in now?", when picked. */
  onMarkMoved?: (pen?: string) => void
  onUndoMoved?: () => void
  markingMoved?: boolean
  /** The farm's pens (the move asks for one; her card shows hers). */
  pens?: string[]
  /** Her pen now. */
  sowPen?: string
  /** This cycle's "Clean Farrowing Pen" plan (null: not planned). */
  penCleaning?: VaccinationRecord | null
  onMarkCleaned?: () => void
  onUndoCleaned?: () => void
  /** Adds it (a sow confirmed before it was planned automatically). */
  onAddPenCleaning?: () => void
  /** Adds her pen move (one deleted before it was locked). */
  onAddPenTransfer?: () => void
  markingCleaned?: boolean
  /** "Caretaker: … · Change" under her name (Owner). */
  caretakerSlot?: ReactNode
  /** Her care: what's next, or "No care planned yet" — opens her care. */
  careSlot?: ReactNode
  /** She came back into heat / aborted before farrowing. */
  onLost?: () => void
  /** "Sow died?" — her Archive window, Died already picked. */
  onSowDied?: () => void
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
  pens = [],
  sowPen = '',
  penCleaning = null,
  onMarkCleaned,
  onUndoCleaned,
  onAddPenCleaning,
  onAddPenTransfer,
  markingCleaned = false,
  caretakerSlot,
  careSlot,
  onLost,
  onSowDied,
}: GestationCardProps) {
  const { t, language } = useLanguage()
  const day = gestationDay(breeding.breedingDate)
  const daysLeft = daysUntilFarrowing(breeding.expectedFarrowingDate)
  const urgency = farrowingUrgency(daysLeft)
  const progress = gestationProgress(day, breeding.gestationDays)

  // Progress text stops at the cycle length; the big number shows late days.
  const shownDay = cappedGestationDay(day, breeding.gestationDays)
  const tone = URGENCY_TONE[urgency]
  const short = formatDisplayDate(breeding.expectedFarrowingDate, language).replace(/,? \d{4}$/, '')
  const hasRows = Boolean(
    caretakerSlot ||
      careSlot ||
      true, // the two pen rows are always there
  )

  return (
    <div
      data-sow-id={breeding.sowId}
      data-testid="gestation-card"
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white p-4 pt-5 shadow-sm transition-all hover:shadow-md"
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${tone.strip}`} />
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-semibold text-neutral-900">{breeding.sowNumber}</h3>
          <p data-testid="gestation-card-subtitle" className="truncate text-sm text-neutral-500">
            {breeding.breed || '—'} · {t('sowCardBredOn', { date: formatDisplayDate(breeding.breedingDate, language).replace(/,? \d{4}$/, '') })}
          </p>
          {/* Where she is (farms that record pens). */}
          <PenTag pen={sowPen} farmHasPens={pens.length > 0} />
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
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

      <div className="space-y-2">
        {/* One big number for what matters now — same as the Sows & Boars card. */}
        <div data-testid="gestation-card-main" className={`rounded-xl border p-3 ${tone.box}`}>
          <div className="flex items-end justify-between gap-3">
            <p data-testid="farrowing-countdown-pill" className={`min-w-0 ${daysLeft > 0 ? "whitespace-nowrap" : ""} ${tone.big}`}>
              {daysLeft > 0 ? (
                <>
                  <span className="text-xl font-bold">{daysLeft}</span>{' '}
                  <span className="text-sm font-medium">{t('sowCardDaysToFarrow')}</span>
                </>
              ) : (
                <span className="text-lg font-bold">
                  {daysLeft === 0 ? t('sowCardFarrowToday') : t('sowCardDaysLate', { n: -daysLeft })}
                </span>
              )}
            </p>
            <p className="flex-shrink-0 text-xs font-medium text-neutral-600">{t('sowCardDueOn', { date: short })}</p>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-neutral-600">
            <span>
              {t('dayOfTotalDays', { day: shownDay, total: breeding.gestationDays })} ·{' '}
              {t('weekOfTotalWeeks', {
                week: gestationWeek(shownDay),
                total: totalGestationWeeks(breeding.gestationDays),
              })}
            </span>
            <span className="font-semibold text-emerald-700">{progress}%</span>
          </div>
        </div>

        {/* Everything else as short rows in one light list — only the big
            number above keeps a coloured box, so it stands out. */}
        {hasRows && (
          <div
            data-testid="gestation-card-rows"
            className="divide-y divide-neutral-100 border-t border-neutral-100"
          >
            {/* Who will farrow her — names her caretaker too. */}
            {caretakerSlot && <div data-testid="gestation-card-caretaker">{caretakerSlot}</div>}

            {/* Her care this cycle — opens it, just her. */}
            {careSlot}

            {/* Clean the pen first, then move her in — on every card, same order. */}
            {(
              <PenCleaningLine
                record={penCleaning}
                expectedFarrowingDate={breeding.expectedFarrowingDate}
                penMoved={Boolean(penTransfer?.completed)}
                onMarkCleaned={onMarkCleaned}
                onUndoCleaned={onUndoCleaned}
                onAdd={onAddPenCleaning}
                busy={markingCleaned}
              />
            )}
            {penTransfer && (
              <PenTransferLine
                record={penTransfer}
                sowLabel={breeding.sowNumber}
                expectedFarrowingDate={breeding.expectedFarrowingDate}
                onMarkMoved={onMarkMoved}
                onUndoMoved={onUndoMoved}
                busy={markingMoved}
                pens={pens}
                sowPen={sowPen}
                cleaningOpen={Boolean(penCleaning && !penCleaning.completed)}
              />
            )}
            {!penTransfer && (
              <PenTransferAddLine expectedFarrowingDate={breeding.expectedFarrowingDate} onAdd={onAddPenTransfer} />
            )}


            {/* What to give on the day she farrows — whenever it's planned. */}
            {farrowingDayPlan.length > 0 && (
              <div data-testid="gestation-card-farrowing-plan" className="flex items-center gap-2.5 px-1 py-1.5">
                <Syringe aria-hidden="true" className="size-4 flex-shrink-0 text-pink-500" />
                <p className="min-w-0 text-xs">
                  <span className="text-neutral-500">{t('farrowingDayPlanTitle')} · </span>
                  <span className="font-semibold text-neutral-900">{farrowingDayPlan.map((r) => r.name).join(', ')}</span>
                </p>
              </div>
            )}

            {breeding.notes && (
              <div className="flex items-center gap-2.5 px-1 py-1.5">
                <StickyNote aria-hidden="true" className="size-4 flex-shrink-0 text-blue-500" />
                <p className="min-w-0 text-xs">
                  <span className="text-neutral-500">{t('notes')} · </span>
                  <span className="text-neutral-800">{breeding.notes}</span>
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pushed to the bottom so Farrowed lines up across a row, with or
          without the pen-move box. */}
      <div className="mt-auto space-y-1.5 pt-3">
        {/* Farrowed: her main action — solid green, like Record weaning. */}
        <button
          type="button"
          onClick={onFarrowed}
          className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-emerald-700"
        >
          {t('farrowed')}
        </button>
        {(onLost || onSowDied) && (
          <div className="flex items-center justify-center gap-2 text-xs text-neutral-300">
            {onLost && (
              <button
                type="button"
                data-testid="pregnancy-lost"
                onClick={onLost}
                className="text-center text-xs text-neutral-500 underline-offset-2 hover:text-red-600 hover:underline"
              >
                {t('pregnancyLostButton')}
              </button>
            )}
            {onLost && onSowDied && <span aria-hidden="true">·</span>}
            {onSowDied && <SowDiedLink onClick={onSowDied} />}
          </div>
        )}
      </div>
    </div>
  )
}
