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
      className="flex h-full flex-col rounded-2xl border border-neutral-200 bg-white p-4 transition-all duration-200 hover:border-neutral-300 hover:shadow-sm"
    >
      {/* Who he is — a plain record card, same as the sows'. */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600">
          <BoarHeadIcon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-neutral-900">{boar.boarNumber}</h3>
          <p className="truncate text-xs text-neutral-500">{boar.breed || '—'}</p>
          <IdTypeBadge kind="boar" type={boar.idType} pen={boar.pen} />
        </div>
      </div>

      {/* His record. */}
      <div data-testid="boar-card-work" className="mt-3 grid grid-cols-3 overflow-hidden rounded-xl border border-neutral-100">
        {[
          [String(totalSowsBred), t('sbSowsBred')],
          [String(totalAttempts), t('sbTimesUsed')],
          [lastBred ? formatDisplayDate(lastBred, language).replace(/,? \d{4}$/, '') : '—', t('sbLastBred')],
        ].map(([v, l], i) => (
          <div key={l} className={`px-2.5 py-2 ${i < 2 ? 'border-r border-neutral-100' : ''}`}>
            <p className="truncate text-sm font-bold text-neutral-900">{v}</p>
            <p className="truncate text-[10px] uppercase tracking-wide text-neutral-500">{l}</p>
          </div>
        ))}
      </div>

      {boar.notes && (
        <p className="mt-2 truncate text-xs text-neutral-600">
          <span className="text-neutral-500">{t('notesInline')}</span> {boar.notes}
        </p>
      )}

      <div className="mt-auto pt-3">
        <div className="flex items-center gap-2 border-t border-neutral-100 pt-2.5 text-xs text-neutral-600">
          <span aria-hidden="true" className="size-2 flex-shrink-0 rounded-full bg-emerald-500" />
          <span className="font-semibold text-neutral-800">{t('activeBoarBadge')}</span>
          {totalSowsBred === 0 && <span>· {t('boarCardNotUsed')}</span>}
        </div>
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
      </div>
    </Link>
  )
}
