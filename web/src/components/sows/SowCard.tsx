import { Link } from 'react-router-dom'
import { CalendarCheck, CalendarDays, History, PiggyBank, Scale, Syringe, type LucideIcon } from 'lucide-react'
import type { Breeding, Sow, VaccinationRecord } from '../../lib/types'
import { CARE_STATUS_TONE, careCountsOf, careItemsOf, nextCareItem } from '../../lib/careSummary'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { lactationOf, sowLifecycleOf, sowStageOrSaved } from '../../lib/vaccinationTimeline'
import { SowStageChip } from './SowStageChip'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'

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
}

// Figma Make Sow & Boar Management's sow card, filled out with the
// reproductive summary that used to live only on Sow Details: total
// farrowings, previous gestation length, last farrowing date, and (while
// she's actively in gestation) a live day/progress readout — all derived
// from real breeding records, never hardcoded.
export function SowCard({ sow, breedings, careRecords = [] }: SowCardProps) {
  const { t, language } = useLanguage()

  const sowBreedings = breedings.filter((b) => b.sowId === sow.id)
  const activeBreeding = sowBreedings.find((b) => !b.completed)
  const completedBreedings = sowBreedings.filter((b) => b.completed)
  const totalFarrowings = completedBreedings.length
  const lastFarrowingDate = completedBreedings.reduce<string | null>((latest, b) => {
    if (!b.farrowingDate) return latest
    return !latest || b.farrowingDate > latest ? b.farrowingDate : latest
  }, null)

  const showProgress = activeBreeding != null && activeBreeding.pregnancyStatus === 'confirmed'
  // Nursing her litter: day of lactation and weaning date instead.
  const lactation = lactationOf(sowBreedings, getTodayString())

  // What's next in her current stage's care (none when Open).
  const life = sowLifecycleOf(sowBreedings, getTodayString())
  const stageItems =
    life.status === 'none' || !life.breeding
      ? []
      : careItemsOf(
          careRecords.filter((r) => r.sowId === sow.id),
          life.breeding,
          getTodayString(),
        ).filter((i) => (life.status === 'gestation' ? i.group === 'before' : i.group !== 'before'))
  const next = nextCareItem(stageItems)
  const careCounts = careCountsOf(stageItems)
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
        <SowStageChip stage={sowStageOrSaved(sowBreedings, getTodayString(), sow.status === 'In Gestation')} />
      </div>

      <div className="my-3 border-t border-neutral-100" />

      <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
        <InfoRow icon={CalendarDays} label={t('registrationDate')} value={formatDisplayDate(sow.createdAt, language)} />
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

      {next && (
        <div data-testid="sow-card-next-care" className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3 text-sm">
          <Syringe className="size-4 flex-shrink-0 text-neutral-400" />
          <span className="min-w-0 flex-1 truncate text-neutral-700">
            {t('careNextLine', { name: next.record.name })}
            {next.record.type === 'piglet' && <span className="text-neutral-500"> ({t('vaxPigletViewLabel')})</span>}
          </span>
          <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${CARE_STATUS_TONE[next.status.kind]}`}>
            {t(next.status.label.key, next.status.label.values)}
          </span>
          <span className="flex-shrink-0 text-xs text-neutral-400">
            {t('careDoneCount', { done: careCounts.done, total: careCounts.total })}
          </span>
        </div>
      )}

      {lastFarrowingDate && (
        <div className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3 text-sm">
          <CalendarCheck className="size-4 flex-shrink-0 text-neutral-400" />
          <span className="text-neutral-500">{t('lastFarrowingLabel')}</span>
          <span className="ml-auto font-medium text-neutral-900">
            {formatDisplayDate(lastFarrowingDate, language)}
          </span>
        </div>
      )}

      {lactation && (
        <div data-testid="sow-card-lactation" className="mt-3 border-t border-neutral-100 pt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-neutral-600">{t('dayXofY', { day: lactation.day, total: lactation.total })}</span>
            <span className="font-semibold text-pink-600">
              {t('weaningOnLabel', { date: formatDisplayDate(lactation.weaningDate, language) })}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full bg-pink-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round((lactation.day / lactation.total) * 100))}%` }}
            />
          </div>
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
