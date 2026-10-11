import { Link } from 'react-router-dom'
import { CalendarDays, PiggyBank, Repeat, Scale, type LucideIcon } from 'lucide-react'
import type { Boar, Breeding } from '../../lib/types'
import { formatDisplayDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'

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

  return (
    <Link
      to={`/boars/${boar.id}`}
      className="flex h-full flex-col rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-neutral-900">
            {boar.boarNumber}
          </h3>
          <p className="truncate text-sm text-neutral-600">{boar.breed || '—'}</p>
        </div>
        <span className="flex-shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          {t('activeBoarBadge')}
        </span>
      </div>

      <div className="my-3 border-t border-neutral-100" />

      <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
        <InfoRow
          icon={CalendarDays}
          label={t('registrationDate')}
          value={formatDisplayDate(boar.registrationDate, language)}
        />
        <InfoRow
          icon={Scale}
          label={t('weight')}
          value={boar.weight ? `${boar.weight} kg` : t('notRecorded')}
        />
        <InfoRow
          icon={Repeat}
          label={t('totalBreedingAttempts')}
          value={String(totalAttempts)}
        />
        <InfoRow icon={PiggyBank} label={t('totalSowsBred')} value={String(totalSowsBred)} />
      </div>

      {boar.notes && (
        <div className="mt-3 border-t border-neutral-100 pt-3 text-sm">
          <span className="text-neutral-500">{t('notesInline')}</span>{' '}
          <span className="text-neutral-700">{boar.notes}</span>
        </div>
      )}
    </Link>
  )
}

function InfoRow({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 flex-shrink-0 text-neutral-400" />
      <div className="min-w-0">
        <div className="text-xs text-neutral-500">{label}</div>
        <div className="truncate font-medium text-neutral-900">{value}</div>
      </div>
    </div>
  )
}
