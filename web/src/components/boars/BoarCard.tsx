import { Link } from 'react-router-dom'
import { CalendarCheck, Scale } from 'lucide-react'
import { CardFacts } from '../sows/CardFacts'
import { BoarHeadIcon } from '../icons/PigIcons'
import type { Boar, Breeding } from '../../lib/types'
import { formatDisplayDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { IdTypeBadge } from '../sows/IdentificationFields'

interface BoarCardProps {
  boar: Boar
  /** Every breeding the owner has recorded — this card filters down to the
   *  ones involving this boar (directly, or via a breeding attempt), the
   *  same way BoarDetailsPage does, so the stats below always match what
   *  that detail page would compute for him. */
  breedings: Breeding[]
}

// Figma Make Sow & Boar Management's boar card, redesigned to match the Sow
// card: an Active badge, an icon-labeled info grid, and a breeding summary
// (Total Breeding Attempts, Total Sows Bred) derived from real breeding
// records — never hardcoded. Only used for non-archived boars (archived ones
// get their own dimmed row in SowManagementPage), so "Active" is always true
// here.
export function BoarCard({ boar, breedings }: BoarCardProps) {
  const { t, language } = useLanguage()

  const boarBreedings = breedings.filter(
    (b) => b.boarId === boar.id || b.breedingAttempts.some((a) => a.boarId === boar.id),
  )
  const totalAttempts = boarBreedings.reduce((sum, br) => {
    const count = br.breedingAttempts.filter((a) => a.boarId === boar.id).length
    return sum + (count || (br.boarId === boar.id ? 1 : 0))
  }, 0)
  const totalSowsBred = new Set(boarBreedings.map((b) => b.sowId)).size
  // His most recent breeding (an attempt with him, else the breeding itself).
  const lastBred = boarBreedings.reduce<string | null>((latest, br) => {
    const dates = br.breedingAttempts.filter((a) => a.boarId === boar.id).map((a) => a.date)
    if (dates.length === 0 && br.boarId === boar.id) dates.push(br.breedingDate)
    for (const d of dates) if (d && (!latest || d > latest)) latest = d
    return latest
  }, null)

  return (
    <Link
      to={`/boars/${boar.id}`}
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white p-4 pt-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-slate-500" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
            <BoarHeadIcon className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold text-neutral-900">{boar.boarNumber}</h3>
            <p className="truncate text-sm text-neutral-500">{boar.breed || '—'}</p>
            <IdTypeBadge kind="boar" type={boar.idType} pen={boar.pen} />
          </div>
        </div>
        <span className="flex-shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          {t('activeBoarBadge')}
        </span>
      </div>

      {/* His work — one big number: how many sows he bred. */}
      <div data-testid="boar-card-work" className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
        {totalSowsBred === 0 ? (
          <p className="text-base font-semibold text-slate-600">{t('boarCardNotUsed')}</p>
        ) : (
          <>
            <div className="flex items-end justify-between gap-3">
              <p className="text-slate-800">
                <span className="text-2xl font-bold">{totalSowsBred}</span>{' '}
                <span className="text-sm font-medium">{t(totalSowsBred === 1 ? 'boarCardSowBred' : 'boarCardSowsBred')}</span>
              </p>
              <p className="flex-shrink-0 text-xs font-medium text-neutral-600">
                {t(totalAttempts === 1 ? 'boarCardTimesOne' : 'boarCardTimesMany', { n: totalAttempts })}
              </p>
            </div>
            {lastBred && (
              <p className="mt-1 text-xs text-neutral-600">
                {t('boarCardLastBred', { date: formatDisplayDate(lastBred, language) })}
              </p>
            )}
          </>
        )}
      </div>

      {boar.notes && (
        <p className="mt-3 border-t border-neutral-100 pt-3 text-sm text-neutral-700">
          <span className="text-neutral-500">{t('notesInline')}</span> {boar.notes}
        </p>
      )}

      {/* His facts at the foot — small icons; empty ones left out. */}
      <CardFacts
        testId="boar-card-history"
        facts={[
          ...(boar.weight ? [{ icon: Scale, text: `${boar.weight} kg` }] : []),
          ...(boar.registrationDate
            ? [{ icon: CalendarCheck, text: t('sowCardRegistered', { date: formatDisplayDate(boar.registrationDate, language) }) }]
            : []),
        ]}
      />
    </Link>
  )
}
