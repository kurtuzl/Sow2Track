import { useState } from 'react'
import { User } from 'lucide-react'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import type { LitterEndInput } from '../../lib/api/breedings'
import { LitterEndWindow } from './LitterEndWindow'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS } from '../../lib/vaccinationTimeline'
import { CareRow } from './CareRow'
import { useLanguage } from '../../hooks/useLanguage'
import { SowWithPigletIcon } from '../icons/PigIcons'
import { Button } from '../ui/Button'
import { SowDiedLink } from './SowDiedLink'

interface Props {
  /** Her farrowed breeding (the litter she's nursing). */
  breeding: Breeding
  sowTag: string
  breed: string
  /** Her caretaker's name, or null (the Owner looks after her). */
  caretakerName: string | null
  /** Every care plan — her litter's are counted here. */
  records: VaccinationRecord[]
  breedings: Breeding[]
  busy: boolean
  /** Her litter ended that day — weaned, all died or gone early. */
  onRecordWeaning: (input: LitterEndInput) => Promise<boolean>
  /** Opens her care (Vaccination & Care, After Farrowing / Piglets). */
  onOpenCare: () => void
  /** "Sow died?" — her Archive window, Died already picked. */
  onSowDied?: () => void
  /** No live piglets: "Breed her again" opens New Breeding for her. */
  onBreedAgain?: () => void
}

// Same tones as the gestation card's (on track / near / overdue) — pink is
// After Farrowing's colour.
const TONE = {
  onTrack: { strip: 'bg-pink-500', box: 'border-pink-100 bg-pink-50/70', big: 'text-pink-700' },
  today: { strip: 'bg-amber-400', box: 'border-amber-100 bg-amber-50/70', big: 'text-amber-800' },
  late: { strip: 'bg-red-500', box: 'border-red-100 bg-red-50/70', big: 'text-red-700' },
} as const

/** A sow After Farrowing on Sows in Gestation — the same card as In
 *  Gestation's: one big number (days to weaning), then short rows (her
 *  litter, who looks after her, her litter's care), and the weaning at the
 *  bottom: a small "Weaned early?" link before its day, the button from it. */
export function AfterFarrowingCard({
  breeding,
  sowTag,
  breed,
  caretakerName,
  records,
  breedings,
  busy,
  onRecordWeaning,
  onOpenCare,
  onSowDied,
  onBreedAgain,
}: Props) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const short = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  const farrowed = breeding.farrowingDate!
  const day = Math.max(0, daysBetween(farrowed, today))
  const total = Math.max(PLANNED_WEANING_DAYS, day)
  const weaning = addDaysToDate(farrowed, PLANNED_WEANING_DAYS)
  const daysToWeaning = daysBetween(today, weaning)
  const tone = TONE[daysToWeaning < 0 ? 'late' : daysToWeaning === 0 ? 'today' : 'onTrack']
  const progress = Math.min(100, Math.round((day / total) * 100))

  // No live piglets: nothing to wean — she can be bred again (same rule as
  // the server: a litter with none born alive never blocks breeding).
  const noLitter = (breeding.bornAlive ?? 0) === 0
  const [asking, setAsking] = useState(false)
  const askWeaning = () => setAsking(true)

  return (
    <div
      data-testid={`after-farrowing-card-${breeding.id}`}
      data-sow-id={breeding.sowId}
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white p-4 pt-5 shadow-sm transition-all hover:shadow-md"
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${tone.strip}`} />
      <div className="mb-2.5 min-w-0">
        <h3 className="truncate text-lg font-semibold text-neutral-900">{sowTag}</h3>
        <p className="truncate text-sm text-neutral-500">
          {breed || '—'} · {t('cardFarrowedOn', { date: short(farrowed) })}
        </p>
      </div>

      <div className="space-y-2">
        {noLitter ? (
          <div
            data-testid={`after-farrowing-no-litter-${breeding.id}`}
            className="flex min-h-[96px] flex-col justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-3"
          >
            <p className="text-sm font-semibold text-neutral-800">{t('afNoLiveTitle')}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">{t('afNoLiveShort')}</p>
          </div>
        ) : (
        /* One big number for what matters now: days to weaning. */
        <div className={`min-h-[96px] rounded-xl border p-3 ${tone.box}`}>
          <div className="flex items-end justify-between gap-3">
            <p data-testid={`after-farrowing-weaning-${breeding.id}`} className={`whitespace-nowrap ${tone.big}`}>
              {daysToWeaning > 0 ? (
                <>
                  <span className="text-xl font-bold">{daysToWeaning}</span>{' '}
                  <span className="text-sm font-medium">{t('afDaysToWeaning')}</span>
                </>
              ) : (
                <span className="text-lg font-bold">
                  {daysToWeaning === 0 ? t('afWeanToday') : t('afWeaningLate', { n: -daysToWeaning })}
                </span>
              )}
            </p>
            <p className="flex-shrink-0 text-xs font-medium text-neutral-600">{t('sowCardWeanOn', { date: short(weaning) })}</p>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
            <div className={`h-full transition-all duration-300 ${tone.strip}`} style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-neutral-600">
            <span>{t('afDayOfNursing', { day, total })}</span>
            <span className={`font-semibold ${tone.big}`}>{progress}%</span>
          </div>
        </div>
        )}

        {/* Everything else as short rows in one light list. */}
        <div className="divide-y divide-neutral-100 border-t border-neutral-100">
          {/* Her litter — what was recorded at farrowing. */}
          <div className="flex items-center gap-2.5 px-1 py-1.5">
            <SowWithPigletIcon className="size-4 flex-shrink-0 text-pink-600" aria-hidden="true" />
            <p className="min-w-0 text-xs">
              <span className="text-neutral-500">{t('afLitterLabel')} · </span>
              <span className="font-semibold text-neutral-900">{t('afBornAliveShort', { n: breeding.bornAlive ?? 0 })}</span>
            </p>
          </div>

          {/* Who farrowed her (the caretaker you gave it to, or you) — same look as "Farrows her". */}
          <div data-testid={`after-farrowing-who-${breeding.id}`} className="flex items-center gap-2.5 px-1 py-1.5">
            <User aria-hidden="true" className={`size-4 flex-shrink-0 ${caretakerName ? 'text-emerald-600' : 'text-neutral-400'}`} />
            <p className="min-w-0 flex-1 truncate text-xs">
              <span className="text-neutral-500">{t('afCaredByLabel')} · </span>
              <span className={`font-semibold ${caretakerName ? 'text-emerald-700' : 'text-neutral-900'}`}>
                {caretakerName ? t('heatWhoHer', { name: caretakerName }) : t('heatWhoNobody')}
              </span>
            </p>
          </div>

          {/* Her litter's care: what's next — or that none is planned yet. */}
          <CareRow compact breedingId={breeding.id} records={records} breedings={breedings} onOpenCare={onOpenCare} />
        </div>
      </div>

      {/* Pushed to the bottom so it lines up across a row — like Farrowed.
          A small link before her weaning day, the button from it on. */}
      <div className="mt-auto pt-3">
        <p
          data-testid={`after-farrowing-early-${breeding.id}`}
          className={`truncate pb-2 text-center text-xs ${noLitter ? 'text-neutral-500' : 'text-amber-700'}`}
        >
          {noLitter
            ? t('afBredAgainFrom', { date: short(addDaysToDate(farrowed, 1)) })
            : daysToWeaning <= 0
              ? '\u00a0'
              : day < 21
                ? t('afWeanRuleLine', { date: short(addDaysToDate(farrowed, 21)) })
                : t('afEarlyWarning', { date: short(weaning) })}
        </p>
        {noLitter ? (
          <Button fullWidth className="!py-2.5" data-testid={`after-farrowing-breed-again-${breeding.id}`} onClick={onBreedAgain} disabled={!onBreedAgain}>
            {t('afBreedAgain')}
          </Button>
        ) : daysToWeaning <= 0 ? (
          <Button fullWidth className="!py-2.5" data-testid={`after-farrowing-wean-${breeding.id}`} onClick={askWeaning} disabled={busy}>
            {t('recordWeaningButton')}
          </Button>
        ) : (
          // Before her weaning day: the button works (died / taken from her
          // any day, weaned from 3 weeks) — the note above says so.
          <Button
            fullWidth
            // Before Day 21: white — it works (all died / gone early) but
            // isn't "do it now"; green once weaning opens.
            variant={day < 21 ? 'outline' : 'primary'}
            className="!py-2.5"
            data-testid={`after-farrowing-wean-${breeding.id}`}
            onClick={askWeaning}
            disabled={busy}
          >
            {t('recordWeaningButton')}
          </Button>
        )}
        {onSowDied && (
          <div className="pt-1.5 text-center">
            <SowDiedLink onClick={onSowDied} />
          </div>
        )}
      </div>

      {asking && (
        <LitterEndWindow
          breeding={breeding}
          sowTag={sowTag}
          busy={busy}
          onClose={() => setAsking(false)}
          onSave={onRecordWeaning}
        />
      )}
    </div>
  )
}
