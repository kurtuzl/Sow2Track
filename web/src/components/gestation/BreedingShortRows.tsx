import type { ReactNode } from 'react'
import { PenTag } from '../pens/PenControls'
import { RowChevron } from '../shortList/ShortList'
import type { Breeding } from '../../lib/types'
import { getTodayString } from '../../lib/dates'
import { daysUntilFarrowing, farrowingUrgency, gestationDay } from '../../lib/gestation'
import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'

// Each card's own colours — a test keeps them the same as the cards.
/** GestationCard URGENCY_TONE (strip + big number). */
const GESTATION_TONE = {
  overdue: { strip: 'bg-red-500', big: 'text-red-700' },
  near: { strip: 'bg-amber-400', big: 'text-amber-800' },
  onTrack: { strip: 'bg-emerald-500', big: 'text-emerald-700' },
} as const
/** AfterFarrowingCard TONE — pink is After Farrowing's colour. */
const AFTER_TONE = {
  onTrack: { strip: 'bg-pink-500', big: 'text-pink-700' },
  today: { strip: 'bg-amber-400', big: 'text-amber-800' },
  late: { strip: 'bg-red-500', big: 'text-red-700' },
} as const
/** PendingBreedingCard strip: amber waiting, red not pregnant. */
const AWAITING_STRIP = 'bg-amber-400'
const REBREED_STRIP = 'bg-red-500/85'

/** One short row: the card's coloured strip on the left, her name and pen,
 *  her card's big number, and (Gestation) her main button. */
function RowShell({
  id,
  name,
  pen,
  pens,
  strip,
  big,
  action,
  onOpen,
}: {
  id: string
  name: string
  pen: string
  pens: string[]
  strip: string
  big: ReactNode
  action?: ReactNode
  onOpen: () => void
}) {
  return (
    <div
      data-testid={`breeding-row-${id}`}
      className="relative flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-neutral-100 bg-white py-2.5 pl-4 pr-3 shadow-sm"
    >
      <span data-testid="breeding-row-strip" aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${strip}`} />
      <button type="button" data-testid={`breeding-row-open-${id}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-neutral-900">{name}</span>
          <PenTag pen={pen} farmHasPens={pens.length > 0} />
        </span>
        <span data-testid="breeding-row-big" className="hidden whitespace-nowrap text-sm sm:inline">
          {big}
        </span>
        <RowChevron />
      </button>
      {action}
    </div>
  )
}

/** In Gestation: strip and days to farrow as on her card; Farrowed works here. */
export function GestationShortRow({
  breeding,
  pen,
  pens,
  onOpen,
  onFarrowed,
}: {
  breeding: Breeding
  pen: string
  pens: string[]
  onOpen: () => void
  onFarrowed: () => void
}) {
  const { t } = useLanguage()
  const daysLeft = daysUntilFarrowing(breeding.expectedFarrowingDate)
  const tone = GESTATION_TONE[farrowingUrgency(daysLeft)]
  return (
    <RowShell
      id={breeding.id}
      name={breeding.sowNumber}
      pen={pen}
      pens={pens}
      strip={tone.strip}
      big={
        <span className={tone.big}>
          {daysLeft > 0 ? (
            <>
              <b className="text-base">{daysLeft}</b> {t('sowCardDaysToFarrow')}
            </>
          ) : (
            <b>{daysLeft === 0 ? t('sowCardFarrowToday') : t('sowCardDaysLate', { n: -daysLeft })}</b>
          )}
        </span>
      }
      action={
        <button
          type="button"
          data-testid={`breeding-row-farrowed-${breeding.id}`}
          onClick={onFarrowed}
          className="flex-shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          {t('farrowed')}
        </button>
      }
      onOpen={onOpen}
    />
  )
}

/** Awaiting Check / Needs rebreeding: the card's amber (or red) strip and
 *  her day. Tap: her card (Confirm pregnant / Not pregnant / Rebreed). */
export function AwaitingShortRow({
  breeding,
  pen,
  pens,
  onOpen,
}: {
  breeding: Breeding
  pen: string
  pens: string[]
  onOpen: () => void
}) {
  const { t } = useLanguage()
  const notPregnant = breeding.pregnancyStatus === 'unsuccessful'
  return (
    <RowShell
      id={breeding.id}
      name={breeding.sowNumber}
      pen={pen}
      pens={pens}
      strip={notPregnant ? REBREED_STRIP : AWAITING_STRIP}
      big={
        notPregnant ? (
          <span className="font-semibold text-red-700">{t('stageNeedsRebreeding')}</span>
        ) : (
          <span className="font-semibold text-amber-800">
            {t('awaitingCheckGroup')} · {t('sowCardDayN', { day: gestationDay(breeding.breedingDate) })}
          </span>
        )
      }
      onOpen={onOpen}
    />
  )
}

/** After Farrowing: the card's pink (amber today, red late) strip and days
 *  to weaning. Tap: her card (Record weaning). */
export function AfterFarrowingShortRow({
  breeding,
  pen,
  pens,
  onOpen,
}: {
  breeding: Breeding
  pen: string
  pens: string[]
  onOpen: () => void
}) {
  const { t } = useLanguage()
  const daysToWeaning = daysBetween(getTodayString(), addDaysToDate(breeding.farrowingDate!, PLANNED_WEANING_DAYS))
  const tone = AFTER_TONE[daysToWeaning < 0 ? 'late' : daysToWeaning === 0 ? 'today' : 'onTrack']
  return (
    <RowShell
      id={breeding.id}
      name={breeding.sowNumber}
      pen={pen}
      pens={pens}
      strip={tone.strip}
      big={
        <span className={tone.big}>
          {daysToWeaning > 0 ? (
            <>
              <b className="text-base">{daysToWeaning}</b> {t('afDaysToWeaning')}
            </>
          ) : (
            <b>{daysToWeaning === 0 ? t('afWeanToday') : t('afWeaningLate', { n: -daysToWeaning })}</b>
          )}
        </span>
      }
      onOpen={onOpen}
    />
  )
}
