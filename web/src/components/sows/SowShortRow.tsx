import { SowHeadIcon } from '../icons/PigIcons'
import { RowChevron } from '../shortList/ShortList'
import type { Breeding, Sow } from '../../lib/types'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import {
  addDaysToDate,
  daysBetween,
  LACTATION_WINDOW_DAYS,
  lactationOf,
  noLiveLitter,
  sowLifecycleOf,
  sowStageOrSaved,
  type SowStage,
} from '../../lib/vaccinationTimeline'
import { dayOf, FIRST_WINDOW, SECOND_WINDOW, windowsOf } from '../../lib/pregnancyCheck'
import { gestationDay } from '../../lib/gestation'
import type { TranslationKey } from '../../lib/i18n/translations'
import { useLanguage } from '../../hooks/useLanguage'

// SowCard's own colours (TONES: badge + status dot) — a test keeps them the same.
const TONES = {
  gestation: { badge: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-600' },
  awaiting: { badge: 'bg-amber-100 text-amber-700', bar: 'bg-amber-500' },
  lactating: { badge: 'bg-pink-100 text-pink-700', bar: 'bg-pink-500' },
  open: { badge: 'bg-blue-100 text-blue-700', bar: 'bg-blue-500' },
} as const

const STAGE_LABEL: Record<SowStage, TranslationKey> = {
  gestation: 'inGestationSectionTitle',
  lactating: 'lactatingSectionTitle',
  awaiting: 'awaitingCheckGroup',
  none: 'notInGestationSectionTitle',
}

/** Her short row on Sow & Boar (Short list on): the pig badge in her stage's
 *  colour, name, breed · pen, and her card's status line. Tap: her card. */
export function SowShortRow({ sow, breedings, onOpen }: { sow: Sow; breedings: Breeding[]; onOpen: () => void }) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const short = (d: string) => formatDisplayDate(d, language).replace(/,? \d{4}$/, '')

  // Same as SowCard: her stage, tone and status line.
  const sowBreedings = breedings.filter((b) => b.sowId === sow.id)
  const completed = sowBreedings.filter((b) => b.completed)
  const lastFarrowed = completed.reduce<Breeding | null>((latest, b) => {
    if (!b.farrowingDate) return latest
    return !latest || b.farrowingDate > (latest.farrowingDate ?? '') ? b : latest
  }, null)
  const lastFarrowingDate = lastFarrowed?.farrowingDate ?? null
  const stage = sowStageOrSaved(sowBreedings, today, sow.status === 'In Gestation')
  const life = sowLifecycleOf(sowBreedings, today)
  const pregnancy = life.status === 'gestation' ? life.breeding : null
  const waiting = stage === 'awaiting' ? sowBreedings.find((b) => !b.completed && b.pregnancyStatus === 'pending') : null
  const lactation = noLiveLitter(life.breeding) ? null : lactationOf(sowBreedings, today)
  const tone = pregnancy ? 'gestation' : lactation ? 'lactating' : waiting ? 'awaiting' : 'open'
  const c = TONES[tone]

  let statusLine: string
  if (pregnancy) {
    statusLine = t('sbLineGestation', { day: gestationDay(pregnancy.breedingDate), date: short(pregnancy.expectedFarrowingDate) })
  } else if (lactation) {
    statusLine = t('sbLineLactation', { day: lactation.day, total: lactation.total, date: short(lactation.weaningDate) })
  } else if (waiting) {
    const d = dayOf(waiting.breedingDate, today)
    const w = windowsOf(waiting.breedingDate)
    const now = d >= FIRST_WINDOW.from && d <= FIRST_WINDOW.to ? 1 : d >= SECOND_WINDOW.from && d <= SECOND_WINDOW.to ? 2 : 0
    const nextText =
      d < FIRST_WINDOW.from
        ? t('sowCardHeatFrom', { date: short(w.first.from), day: FIRST_WINDOW.from })
        : now === 1
          ? t('sowCardHeatNow', { date: short(w.first.to) })
          : d < SECOND_WINDOW.from
            ? t('sowCardHeat2From', { date: short(w.second.from), day: SECOND_WINDOW.from })
            : now === 2
              ? t('sowCardHeat2Now', { date: short(w.second.to) })
              : t('sowCardDecide')
    statusLine = `${t('sowCardDayN', { day: d })} · ${nextText}`
  } else {
    const weaned =
      lastFarrowed?.weanedOn ?? (lastFarrowingDate ? addDaysToDate(lastFarrowingDate, LACTATION_WINDOW_DAYS) : null)
    const openDays = weaned ? daysBetween(weaned, today) : null
    statusLine = openDays != null && openDays > 0 ? t('sbLineOpenDays', { n: openDays }) : t('readyForBreeding')
  }

  return (
    <button
      type="button"
      data-testid={`sow-row-${sow.id}`}
      data-tone={tone}
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-neutral-300"
    >
      <span data-testid="sow-row-badge" className={`flex size-9 flex-shrink-0 items-center justify-center rounded-xl ${c.badge}`}>
        <SowHeadIcon className="size-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-neutral-900">{sow.tagId}</span>
        <span className="block truncate text-xs text-neutral-500">
          {sow.breed || '—'}
          {sow.pen?.trim() && <> · {t('penShort', { pen: sow.pen.trim() })}</>}
        </span>
      </span>
      <span className="hidden min-w-0 max-w-[55%] items-center gap-2 text-xs text-neutral-600 sm:flex">
        <span aria-hidden="true" className={`size-2 flex-shrink-0 rounded-full ${c.bar}`} />
        <span data-testid="sow-row-status" className="truncate">
          <span className="font-semibold text-neutral-800">{t(STAGE_LABEL[stage])}</span> · {statusLine}
        </span>
      </span>
      <RowChevron />
    </button>
  )
}
