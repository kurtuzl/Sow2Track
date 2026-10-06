import { Link } from 'react-router-dom'
import { CalendarCheck, CalendarDays, History, PiggyBank, Scale, type LucideIcon } from 'lucide-react'
import type { Breeding, Sow, SowStatus } from '../../lib/types'
import { formatDate } from '../../lib/dates'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

// Status badge colours from the Figma Make prototype (`getStatusColor` in
// src/app/components/pages/SowProfile.tsx).
const STATUS_BADGE: Record<SowStatus, string> = {
  'In Gestation': 'bg-emerald-50 text-emerald-700',
  Open: 'bg-blue-50 text-blue-700',
}

const STATUS_LABEL_KEY: Record<SowStatus, TranslationKey> = {
  'In Gestation': 'inGestation',
  Open: 'openStatus',
}

interface SowCardProps {
  sow: Sow
  /** Every breeding the owner has recorded — this card filters down to the
   *  ones for this sow itself (never another sow's), the same way
   *  BoarDetailsPage/SowDetailsPage do, so the stats below always match
   *  what those detail pages would compute for her. */
  breedings: Breeding[]
}

// Figma Make Sow & Boar Management's sow card, filled out with the
// reproductive summary that used to live only on Sow Details: total
// farrowings, previous gestation length, last farrowing date, and (while
// she's actively in gestation) a live day/progress readout — all derived
// from real breeding records, never hardcoded.
export function SowCard({ sow, breedings }: SowCardProps) {
  const { t } = useLanguage()

  const sowBreedings = breedings.filter((b) => b.sowId === sow.id)
  const activeBreeding = sowBreedings.find((b) => !b.completed)
  const completedBreedings = sowBreedings.filter((b) => b.completed)
  const totalFarrowings = completedBreedings.length
  const lastFarrowingDate = completedBreedings.reduce<string | null>((latest, b) => {
    if (!b.farrowingDate) return latest
    return !latest || b.farrowingDate > latest ? b.farrowingDate : latest
  }, null)

  const showProgress = activeBreeding != null && activeBreeding.pregnancyStatus === 'confirmed'
  const day = activeBreeding ? gestationDay(activeBreeding.breedingDate) : 0
  const progress = activeBreeding ? gestationProgress(day, activeBreeding.gestationDays) : 0

  return (
    <Link
      to={`/sows/${sow.id}`}
      className="flex h-full flex-col rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-neutral-900">{sow.tagId}</h3>
          <p className="truncate text-sm text-neutral-600">{sow.breed || '—'}</p>
        </div>
        <span
          className={`flex-shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
            STATUS_BADGE[sow.status] ?? 'bg-neutral-50 text-neutral-700'
          }`}
        >
          {t(STATUS_LABEL_KEY[sow.status] ?? 'openStatus')}
        </span>
      </div>

      <div className="my-3 border-t border-neutral-100" />

      <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
        <InfoRow icon={CalendarDays} label={t('registrationDate')} value={formatDate(sow.createdAt)} />
        <InfoRow
          icon={Scale}
          label={t('weight')}
          value={sow.weight ? `${sow.weight} kg` : t('notRecorded')}
        />
        <InfoRow icon={PiggyBank} label={t('totalFarrowings')} value={String(totalFarrowings)} />
        <InfoRow
          icon={History}
          label={t('previousGestation')}
          value={
            sow.previousGestationDays != null
              ? t('daysLeftShort', { n: sow.previousGestationDays })
              : t('noPreviousGestationRecord')
          }
        />
      </div>

      {lastFarrowingDate && (
        <div className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3 text-sm">
          <CalendarCheck className="size-4 flex-shrink-0 text-neutral-400" />
          <span className="text-neutral-500">{t('lastFarrowingLabel')}</span>
          <span className="ml-auto font-medium text-neutral-900">
            {formatDate(lastFarrowingDate)}
          </span>
        </div>
      )}

      {showProgress && activeBreeding && (
        <div className="mt-3 border-t border-neutral-100 pt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-neutral-600">
              {t('dayXofY', { day, total: activeBreeding.gestationDays })}
            </span>
            <span className="font-semibold text-emerald-600">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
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
