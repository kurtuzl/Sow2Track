import { useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarCheck, ChevronRight, Hourglass, Scale, Syringe } from 'lucide-react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { heatAfterLitter } from '../../lib/litterEnd'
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
  noLiveLitter,
  sowLifecycleOf,
  sowStageOrSaved,
} from '../../lib/vaccinationTimeline'
import { dayOf, FIRST_WINDOW, SECOND_WINDOW, windowsOf } from '../../lib/pregnancyCheck'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { SowStage } from '../../lib/vaccinationTimeline'
import { CarePlanOverviewModal } from './CarePlanOverviewModal'
import { gestationDay } from '../../lib/gestation'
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

/** Her stage's name on the status line — same names as the stage chips. */
const STAGE_LABEL: Record<SowStage, TranslationKey> = {
  gestation: 'inGestationSectionTitle',
  lactating: 'lactatingSectionTitle',
  awaiting: 'awaitingCheckGroup',
  none: 'notInGestationSectionTitle',
}

// Sow & Boar Management's sow card — the same card as Mobile's (Owner and
// Caretaker lists). Her name with a pig badge and her litters; then ONE big
// number for what matters now, in a tinted box (days to farrow / a heat
// check timeline / days to weaning / ready for breeding); her next care with
// a coloured chip; and her history as one small grey line at the foot (empty
// facts left out), so cards in a row line up.
export function SowCard({ sow, breedings, careRecords = [], onCareChanged }: SowCardProps) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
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
  // Nursing her litter: day of lactation and weaning date (none when no
  // piglets were born alive — her cycle ended at farrowing).
  const noLive = noLiveLitter(life.breeding)
  const lactation = noLive ? null : lactationOf(sowBreedings, today)
  const tone: Tone = pregnancy ? 'gestation' : lactation ? 'lactating' : waiting ? 'awaiting' : 'open'
  const c = TONES[tone]
  // Open after a litter: when her heat comes (the app's own rule after a
  // litter ends — nursed 21+ days: soon; less: her second heat).
  const litterEnd =
    tone === 'open' && lastFarrowed?.farrowingDate && !sowBreedings.some((b) => !b.completed)
      ? (lastFarrowed.weanedOn ?? (noLiveLitter(lastFarrowed) ? lastFarrowed.farrowingDate : null))
      : null
  const nursedDays = litterEnd && lastFarrowed?.farrowingDate ? Math.max(0, daysBetween(lastFarrowed.farrowingDate, litterEnd)) : 0
  const heat = litterEnd ? heatAfterLitter(litterEnd, nursedDays, short) : null
  const heatFrom = litterEnd ? addDaysToDate(litterEnd, nursedDays >= 21 ? 4 : 25) : null
  const heatTo = litterEnd ? addDaysToDate(litterEnd, nursedDays >= 21 ? 7 : 28) : null
  const resting = Boolean(heatFrom && today < heatFrom)
  const showHeat = Boolean(heat && heatTo && today <= heatTo)
  const noLiveLast = Boolean(lastFarrowed && noLiveLitter(lastFarrowed) && litterEnd === lastFarrowed.farrowingDate)
  const [askEarly, setAskEarly] = useState(false)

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


  // Her facts at the foot, each with a small icon; empty ones are left out.
  const facts: CardFact[] = [
    ...(sow.weight ? [{ icon: Scale, text: `${sow.weight} kg` }] : []),
    ...(sow.createdAt ? [{ icon: CalendarCheck, text: t('sowCardRegistered', { date: date(sow.createdAt) }) }] : []),
  ]

  // ── Her status, as one short line (the work itself is on Breeding & Farrowing) ──
  let statusLine: string
  if (pregnancy) {
    statusLine = t('sbLineGestation', {
      day: gestationDay(pregnancy.breedingDate),
      date: short(pregnancy.expectedFarrowingDate),
    })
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
    // Open: how long since she weaned (a sow open a long time costs feed).
    const weaned =
      lastFarrowed?.weanedOn ?? (lastFarrowingDate ? addDaysToDate(lastFarrowingDate, LACTATION_WINDOW_DAYS) : null)
    const openDays = weaned ? daysBetween(weaned, today) : null
    statusLine = resting && heat
      ? t('sbLineResting', { date: heat.date })
      : openDays != null && openDays > 0 ? t('sbLineOpenDays', { n: openDays }) : t('readyForBreeding')
  }
  // Her record: average born alive over her litters.
  const litterSizes = completedBreedings.map((b) => b.bornAlive).filter((n): n is number => n != null)
  const avgBornAlive = litterSizes.length
    ? Math.round((litterSizes.reduce((x, y) => x + y, 0) / litterSizes.length) * 10) / 10
    : null
  // The work page, on her list (Open: New Breeding for her).
  const toWork = () =>
    navigate('/gestation', {
      state:
        tone === 'open'
          ? { breedSowId: sow.id }
          : { view: tone === 'lactating' ? 'after' : tone === 'awaiting' ? 'awaiting' : 'gestation' },
    })
  const goWork = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    // Before her heat: ask first (the Owner decides).
    if (tone === 'open' && resting) setAskEarly(true)
    else toWork()
  }

  return (
    <>
    <Link
      to={`/sows/${sow.id}`}
      data-tone={tone}
      className="flex h-full flex-col rounded-2xl border border-neutral-200 bg-white p-4 transition-all duration-200 hover:border-neutral-300 hover:shadow-sm"
    >
      {/* Who she is — a plain record card, not the work page's coloured one. */}
      <div className="flex min-w-0 items-center gap-3">
        {/* Her pig badge in her stage's colour — the one colour on the card. */}
        <span className={`flex size-10 flex-shrink-0 items-center justify-center rounded-xl ${c.badge}`}>
          <SowHeadIcon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-neutral-900">{sow.tagId}</h3>
          <p data-testid="sow-card-subtitle" className="truncate text-xs text-neutral-500">
            {sow.breed || '—'}
            {sow.pen?.trim() && <> · {t('penShort', { pen: sow.pen.trim() })}</>}
          </p>
          <IdTypeBadge kind="sow" type={sow.idType} />
        </div>
      </div>
      {sow.looks && <p className="mt-2 truncate text-xs italic text-neutral-600">{sow.looks}</p>}

      {/* Her record. */}
      <div data-testid="sow-card-stage" className="mt-3 grid grid-cols-3 overflow-hidden rounded-xl border border-neutral-100">
        {[
          [String(totalFarrowings), t('sbFarrowings')],
          [avgBornAlive == null ? '—' : String(avgBornAlive), t('sbAvgBornAlive')],
          [lastFarrowingDate ? short(lastFarrowingDate) : '—', t('sbLastFarrowed')],
        ].map(([v, l], i) => (
          <div key={l} className={`px-2.5 py-2 ${i < 2 ? 'border-r border-neutral-100' : ''}`}>
            <p className="truncate text-sm font-bold text-neutral-900">{v}</p>
            <p className="truncate text-[10px] uppercase tracking-wide text-neutral-500">{l}</p>
          </div>
        ))}
      </div>

      {/* Open after a litter: when her heat comes. */}
      {showHeat && heat && (
        <div data-testid="sow-card-heat" className={`mt-2 rounded-xl border p-3 ${c.panel}`}>
          <p className={`text-sm font-semibold ${c.big}`}>
            {heat.soon ? t('sbHeatWatch', { date: heat.date }) : t('sbHeatSecond', { date: heat.date })}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">{t('sbHeatSigns')}</p>
          {noLiveLast && (
            <p data-testid="sow-card-no-live" className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
              {t('sbNoLiveVet')}
            </p>
          )}
        </div>
      )}

      {/* Her next care — tap for her whole plan. */}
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
          className="-mx-1 mt-2 flex items-center gap-2 rounded-lg px-1 py-1 text-left text-xs transition-colors hover:bg-neutral-50"
        >
          <Syringe className="size-3.5 flex-shrink-0 text-pink-500" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-neutral-600">
            {t('sbNextCare')} · <span className="font-semibold text-neutral-900">{next.record.name}</span>
            <span className="text-neutral-400"> · {t('careDoneCount', { done: careCounts.done, total: careCounts.total })}</span>
          </span>
          <span className={`flex-shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${CARE_STATUS_TONE[next.status.kind]}`}>
            {t(next.status.label.key, next.status.label.values)}
          </span>
          <ChevronRight className="size-3.5 flex-shrink-0 text-neutral-400" aria-hidden="true" />
        </button>
      )}

      {/* Her status — one small line; the work is on Breeding & Farrowing. */}
      <div className="mt-auto pt-3">
        <div data-testid="sow-card-status" className="flex items-center gap-2 border-t border-neutral-100 pt-2.5 text-xs text-neutral-600">
          <span aria-hidden="true" className={`size-2 flex-shrink-0 rounded-full ${c.bar}`} />
          <span className="min-w-0 flex-1 truncate">
            <span data-testid="sow-stage-chip" data-stage={stage} className="font-semibold text-neutral-800">
              {t(STAGE_LABEL[stage])}
            </span>{' '}
            · {statusLine}
          </span>
          <button
            type="button"
            data-testid="sow-card-to-work"
            onClick={goWork}
            className="flex-shrink-0 font-semibold text-emerald-700 hover:underline"
          >
            {tone === 'open' ? t('sbBreedHer') : t('sbOpen')}
          </button>
        </div>
        <CardFacts facts={facts} testId="sow-card-history" />
      </div>
    </Link>
    {askEarly && heat && (
      <ConfirmDialog
        icon={Hourglass}
        tone="amber"
        testId="breed-early"
        title={t('breedEarlyTitle', { sow: sow.tagId })}
        message={heat.soon ? t('breedEarlyBodySoon', { date: heat.date }) : t('breedEarlyBodySecond', { date: heat.date })}
        cancelLabel={t('breedEarlyWait')}
        confirmLabel={t('breedEarlyAnyway')}
        onCancel={() => setAskEarly(false)}
        onConfirm={() => {
          setAskEarly(false)
          toWork()
        }}
      />
    )}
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
