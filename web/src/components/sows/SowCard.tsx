import { useState, type ReactNode, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { Baby, CalendarCheck, ChevronRight, Scale, Syringe } from 'lucide-react'
import { CardFacts, type CardFact } from './CardFacts'
import { SowHeadIcon } from '../icons/PigIcons'
import type { Breeding, Sow, VaccinationRecord } from '../../lib/types'
import { CARE_STATUS_TONE, careCountsOf, careItemsOf, nextCareItem } from '../../lib/careSummary'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import {
  addDaysToDate,
  daysBetween,
  LACTATION_WINDOW_DAYS,
  lactationOf,
  sowLifecycleOf,
  sowStageOrSaved,
} from '../../lib/vaccinationTimeline'
import { dayOf, FIRST_WINDOW, SECOND_WINDOW, windowsOf } from '../../lib/pregnancyCheck'
import { SowStageChip } from './SowStageChip'
import { parityLabel } from '../../lib/parity'
import { CarePlanOverviewModal } from './CarePlanOverviewModal'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import { IdTypeBadge } from './IdentificationFields'

interface SowCardProps {
  sow: Sow
  /** Every breeding the owner has recorded — this card filters down to the
   *  ones for this sow itself (never another sow's), the same way
   *  BoarDetailsPage/SowDetailsPage do, so the stats below always match
   *  what those detail pages would compute for her. */
  breedings: Breeding[]
  /** The farm's vaccination / medication / practice records — for her
   *  "Next" care line (In Gestation / After Farrowing). */
  careRecords?: VaccinationRecord[]
  /** A plan was marked done from the overview — the list refreshes it. */
  onCareChanged?: (record: VaccinationRecord) => void
}

type Tone = 'gestation' | 'awaiting' | 'lactating' | 'open'

/** Each card wears its stage's colour: a strip on top, the pig badge, and
 *  a soft tint behind the main box (same colours as the stage chips). */
const TONES: Record<Tone, { strip: string; badge: string; panel: string; big: string; bar: string; track: string }> = {
  gestation: {
    strip: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-700',
    panel: 'border-emerald-100 bg-emerald-50/70',
    big: 'text-emerald-700',
    bar: 'bg-emerald-600',
    track: 'bg-emerald-100',
  },
  awaiting: {
    strip: 'bg-amber-400',
    badge: 'bg-amber-100 text-amber-700',
    panel: 'border-amber-100 bg-amber-50/70',
    big: 'text-amber-800',
    bar: 'bg-amber-500',
    track: 'bg-amber-100',
  },
  lactating: {
    strip: 'bg-pink-500',
    badge: 'bg-pink-100 text-pink-700',
    panel: 'border-pink-100 bg-pink-50/70',
    big: 'text-pink-700',
    bar: 'bg-pink-500',
    track: 'bg-pink-100',
  },
  open: {
    strip: 'bg-blue-500',
    badge: 'bg-blue-100 text-blue-700',
    panel: 'border-blue-100 bg-blue-50/70',
    big: 'text-blue-700',
    bar: 'bg-blue-500',
    track: 'bg-blue-100',
  },
}

/** The heat check timeline runs from breeding (Day 0) to the decision day. */
const TIMELINE_DAYS = SECOND_WINDOW.to + 1

// Sow & Boar Management's sow card — the same card as Mobile's (Owner and
// Caretaker lists). Her name with a pig badge and her litters; then ONE big
// number for what matters now, in a tinted box (days to farrow / a heat
// check timeline / days to weaning / ready for breeding); her next care with
// a coloured chip; and her history as one small grey line at the foot (empty
// facts left out), so cards in a row line up.
export function SowCard({ sow, breedings, careRecords = [], onCareChanged }: SowCardProps) {
  const { t, language } = useLanguage()
  // Tapping the care row: her whole plan for this stage (with Mark done).
  const [overviewOpen, setOverviewOpen] = useState(false)
  const today = getTodayString()
  const date = (d: string | null | undefined) => formatDisplayDate(d, language)
  const short = (d: string) => date(d).replace(/,? \d{4}$/, '')

  const sowBreedings = breedings.filter((b) => b.sowId === sow.id)
  const completedBreedings = sowBreedings.filter((b) => b.completed)
  const totalFarrowings = completedBreedings.length
  const lastFarrowed = completedBreedings.reduce<Breeding | null>((latest, b) => {
    if (!b.farrowingDate) return latest
    return !latest || b.farrowingDate > (latest.farrowingDate ?? '') ? b : latest
  }, null)
  const lastFarrowingDate = lastFarrowed?.farrowingDate ?? null

  const stage = sowStageOrSaved(sowBreedings, today, sow.status === 'In Gestation')
  const life = sowLifecycleOf(sowBreedings, today)
  // Pregnant (confirmed) — the day / bar / due date.
  const pregnancy = life.status === 'gestation' ? life.breeding : null
  // Bred, waiting for her pregnancy check (no farrowing date yet).
  const waiting = stage === 'awaiting' ? sowBreedings.find((b) => !b.completed && b.pregnancyStatus === 'pending') : null
  // Nursing her litter: day of lactation and weaning date.
  const lactation = lactationOf(sowBreedings, today)
  const tone: Tone = pregnancy ? 'gestation' : lactation ? 'lactating' : waiting ? 'awaiting' : 'open'
  const c = TONES[tone]

  // What's next in her current stage's care (none when Open).
  const stageItems =
    life.status === 'none' || !life.breeding
      ? []
      : careItemsOf(
          careRecords.filter((r) => r.sowId === sow.id),
          life.breeding,
          today,
        ).filter((i) => (life.status === 'gestation' ? i.group === 'before' : i.group !== 'before'))
  const next = nextCareItem(stageItems)
  const careCounts = careCountsOf(stageItems)

  // How many times she has given birth, in plain words — under her name.
  const litters = parityLabel(t, totalFarrowings)

  // Her facts at the foot, each with a small icon; empty ones are left out.
  const facts: CardFact[] = [
    ...(lastFarrowingDate ? [{ icon: Baby, text: t('sowCardLastFarrowed', { date: date(lastFarrowingDate) }) }] : []),
    ...(sow.weight ? [{ icon: Scale, text: `${sow.weight} kg` }] : []),
    ...(sow.createdAt ? [{ icon: CalendarCheck, text: t('sowCardRegistered', { date: date(sow.createdAt) }) }] : []),
  ]

  // ── The main box: one big number for what matters now ──
  let main: ReactNode
  if (pregnancy) {
    const day = gestationDay(pregnancy.breedingDate)
    const progress = gestationProgress(day, pregnancy.gestationDays)
    const left = daysBetween(today, pregnancy.expectedFarrowingDate)
    main = (
      <>
        <div className="flex items-end justify-between gap-3">
          <div data-testid="sow-card-due" className="min-w-0">
            {left > 0 ? (
              <p className={c.big}>
                <span className="text-2xl font-bold">{left}</span>{' '}
                <span className="text-sm font-medium">{t('sowCardDaysToFarrow')}</span>
              </p>
            ) : (
              <p className={`text-lg font-bold ${left === 0 ? 'text-amber-700' : 'text-red-600'}`}>
                {left === 0 ? t('sowCardFarrowToday') : t('sowCardDaysLate', { n: -left })}
              </p>
            )}
          </div>
          <p className="flex-shrink-0 text-xs font-medium text-neutral-600">
            {t('sowCardDueOn', { date: short(pregnancy.expectedFarrowingDate) })}
          </p>
        </div>
        <div className={`mt-2 h-2 w-full overflow-hidden rounded-full ${c.track}`}>
          <div className={`h-full ${c.bar} transition-all duration-300`} style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-neutral-600">
          <span>{t('dayXofY', { day, total: pregnancy.gestationDays })}</span>
          <span className={`font-semibold ${c.big}`}>{progress}%</span>
        </div>
      </>
    )
  } else if (lactation) {
    const weanLeft = Math.max(0, daysBetween(today, lactation.weaningDate))
    const piglets = lastFarrowed?.bornAlive
    main = (
      <div data-testid="sow-card-lactation">
        <div className="flex items-end justify-between gap-3">
          <p className={c.big}>
            <span className="text-2xl font-bold">{weanLeft}</span>{' '}
            <span className="text-sm font-medium">{t('sowCardDaysToWeaning')}</span>
          </p>
          <p className="flex-shrink-0 text-xs font-medium text-neutral-600">
            {t('sowCardWeanOn', { date: short(lactation.weaningDate) })}
          </p>
        </div>
        <div className={`mt-2 h-2 w-full overflow-hidden rounded-full ${c.track}`}>
          <div
            className={`h-full ${c.bar} transition-all duration-300`}
            style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-neutral-600">
          <span>{t('dayXofY', { day: lactation.day, total: lactation.total })}</span>
          {piglets != null && piglets > 0 && (
            <span className={`font-semibold ${c.big}`}>{t('sowCardPiglets', { n: piglets })}</span>
          )}
        </div>
      </div>
    )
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
    const pct = (n: number) => `${Math.min(100, Math.max(0, (n / TIMELINE_DAYS) * 100))}%`
    const block = (from: number, to: number, active: boolean) => (
      <div
        className={`absolute top-1/2 h-3 -translate-y-1/2 rounded-full ${
          active ? 'bg-amber-500' : 'border border-amber-300 bg-white'
        }`}
        style={{ left: pct(from), width: pct(to - from + 1) }}
      />
    )
    main = (
      <div>
        <div className="flex items-end justify-between gap-3">
          <p className={`text-2xl font-bold ${c.big}`}>{t('sowCardDayN', { day: d })}</p>
          <p className="flex-shrink-0 text-xs font-medium text-neutral-600">
            {t('sowCardBredOn', { date: short(waiting.breedingDate) })}
          </p>
        </div>
        <p data-testid="sow-card-waiting-next" className="mt-0.5 text-sm font-medium text-amber-800">
          {nextText}
        </p>
        {/* Her two heat check windows on a line, with a dot for today. */}
        <div data-testid="sow-card-heat-timeline" className="relative mt-3 h-4">
          <div className={`absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full ${c.track}`} />
          {block(FIRST_WINDOW.from, FIRST_WINDOW.to, now === 1)}
          {block(SECOND_WINDOW.from, SECOND_WINDOW.to, now === 2)}
          <div
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-700 shadow"
            style={{ left: pct(Math.min(d, TIMELINE_DAYS)) }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-neutral-500">
          <span>{t('sowCardWindow1', { from: short(w.first.from), to: short(w.first.to) })}</span>
          <span>{t('sowCardWindow2', { from: short(w.second.from), to: short(w.second.to) })}</span>
        </div>
      </div>
    )
  } else {
    // Open: how long since she weaned (a sow open a long time costs feed).
    // Her recorded weaning, else when her litter's time ended (37 days).
    const weaned =
      lastFarrowed?.weanedOn ?? (lastFarrowingDate ? addDaysToDate(lastFarrowingDate, LACTATION_WINDOW_DAYS) : null)
    const openDays = weaned ? daysBetween(weaned, today) : null
    main = (
      <div>
        <p className={`text-lg font-bold ${c.big}`}>{t('readyForBreeding')}</p>
        {openDays != null && openDays > 0 && (
          <p data-testid="sow-card-open-days" className="mt-0.5 text-sm text-neutral-600">
            {t('sowCardOpenFor', { n: openDays })}
          </p>
        )}
      </div>
    )
  }

  return (
    <>
    <Link
      to={`/sows/${sow.id}`}
      data-tone={tone}
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white p-4 pt-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${c.strip}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex size-10 flex-shrink-0 items-center justify-center rounded-full ${c.badge}`}>
            <SowHeadIcon className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold text-neutral-900">{sow.tagId}</h3>
            <p data-testid="sow-card-subtitle" className="truncate text-sm text-neutral-500">
              {sow.breed || '—'} · {litters}
            </p>
            <IdTypeBadge kind="sow" type={sow.idType} pen={sow.pen} />
          </div>
        </div>
        <SowStageChip stage={stage} />
      </div>

      {/* 1. What matters now — one big number in her stage's colour */}
      <div data-testid="sow-card-stage" className={`mt-4 rounded-xl border p-3 text-sm ${c.panel}`}>
        {main}
      </div>

      {/* 2. Her next care — with a coloured chip; tap for her whole plan */}
      {next && (
        <button
          type="button"
          data-testid="sow-card-next-care"
          aria-label={t('careOverviewOpen')}
          onClick={(e: MouseEvent) => {
            // The card itself opens her page — this row opens the overview.
            e.preventDefault()
            e.stopPropagation()
            setOverviewOpen(true)
          }}
          className="-mx-2 mt-2 flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50"
        >
          <span className="flex size-7 flex-shrink-0 items-center justify-center rounded-full bg-pink-50 text-pink-600">
            <Syringe className="size-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-neutral-800" title={next.record.name}>
              {next.record.name}
              {next.record.type === 'piglet' && (
                <span className="font-normal text-neutral-500"> ({t('vaxPigletViewLabel')})</span>
              )}
            </p>
            {/* One dot per plan, filled when done — there's more inside. */}
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
              <span data-testid="sow-card-care-dots" className="flex gap-0.5" aria-hidden="true">
                {stageItems.map((i) => (
                  <span
                    key={i.record.id}
                    className={`size-1.5 rounded-full ${
                      i.status.kind === 'done'
                        ? 'bg-emerald-500'
                        : i.status.kind === 'overdue'
                          ? 'bg-red-400'
                          : 'bg-neutral-300'
                    }`}
                  />
                ))}
              </span>
              {t('careDoneCount', { done: careCounts.done, total: careCounts.total })}
            </p>
          </div>
          <span
            className={`flex-shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
              CARE_STATUS_TONE[next.status.kind]
            }`}
          >
            {t(next.status.label.key, next.status.label.values)}
          </span>
          <ChevronRight className="size-4 flex-shrink-0 text-neutral-400" aria-hidden="true" />
        </button>
      )}

      {/* 3. Her facts at the foot — small icons, side by side */}
      <CardFacts facts={facts} testId="sow-card-history" />
    </Link>
    {overviewOpen && life.breeding && (
      <CarePlanOverviewModal
        sowId={sow.id}
        sowLabel={sow.tagId}
        stage={life.status === 'gestation' ? 'before' : 'after'}
        items={stageItems}
        onClose={() => setOverviewOpen(false)}
        onChanged={onCareChanged}
      />
    )}
    </>
  )
}
