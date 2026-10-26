import { useState } from 'react'
import { User } from 'lucide-react'
import type { Breeding, LitterEndReason, VaccinationRecord } from '../../lib/types'
import { LitterEndChoice } from './LitterEndChoice'
import { litterEndButtonKey } from '../../lib/litterEnd'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS } from '../../lib/vaccinationTimeline'
import { CareRow } from './CareRow'
import { useLanguage } from '../../hooks/useLanguage'
import { SowWithPigletIcon } from '../icons/PigIcons'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { Button } from '../ui/Button'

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
  /** Her litter ended that day — weaned, died or moved. */
  onRecordWeaning: (weanedOn: string, reason: LitterEndReason) => Promise<boolean>
  /** Opens her care (Vaccination & Care, After Farrowing / Piglets). */
  onOpenCare: () => void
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
  // Born today: piglets can't be weaned on the day they're born.
  const bornToday = farrowed >= today

  const [asking, setAsking] = useState(false)
  const [weanedOn, setWeanedOn] = useState(today)
  const [reason, setReason] = useState<LitterEndReason>('weaned')
  const askWeaning = () => {
    setWeanedOn(today)
    setReason('weaned')
    setAsking(true)
  }

  return (
    <div
      data-testid={`after-farrowing-card-${breeding.id}`}
      data-sow-id={breeding.sowId}
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white p-4 pt-5 shadow-sm transition-all hover:shadow-md"
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${tone.strip}`} />
      <div className="mb-2.5 min-w-0">
        <h3 className="truncate text-lg font-semibold text-neutral-900">{sowTag}</h3>
        <p className="truncate text-sm text-neutral-500">{breed || '—'}</p>
      </div>

      <div className="space-y-2">
        {/* One big number for what matters now: days to weaning. */}
        <div className={`rounded-xl border p-3 ${tone.box}`}>
          <div className="flex items-end justify-between gap-3">
            <p data-testid={`after-farrowing-weaning-${breeding.id}`} className={`whitespace-nowrap ${tone.big}`}>
              {daysToWeaning > 0 ? (
                <>
                  <span className="text-2xl font-bold">{daysToWeaning}</span>{' '}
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
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
            <div className={`h-full transition-all duration-300 ${tone.strip}`} style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-neutral-600">
            <span>{t('afDayOfNursing', { day, total })}</span>
            <span className={`font-semibold ${tone.big}`}>{progress}%</span>
          </div>
        </div>

        {/* Everything else as short rows in one light list. */}
        <div className="divide-y divide-neutral-100 border-t border-neutral-100">
          {/* Her litter — what was recorded at farrowing. */}
          <div className="flex items-center gap-2.5 px-1 py-2">
            <SowWithPigletIcon className="size-5 flex-shrink-0 text-pink-600" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-neutral-500">{t('afLitterLabel')}</p>
              <p className="text-sm font-semibold text-neutral-900">
                {t('afBornAlive', { n: breeding.bornAlive ?? 0, date: short(farrowed) })}
              </p>
            </div>
          </div>

          {/* Who farrowed her (the caretaker you gave it to, or you) — same look as "Farrows her". */}
          <div data-testid={`after-farrowing-who-${breeding.id}`} className="flex items-center gap-2.5 px-1 py-2">
            <User aria-hidden="true" className={`size-4 flex-shrink-0 ${caretakerName ? 'text-emerald-600' : 'text-neutral-400'}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-neutral-500">{t('afCaredByLabel')}</p>
              <p className={`truncate text-sm font-semibold ${caretakerName ? 'text-emerald-700' : 'text-neutral-900'}`}>
                {caretakerName ? t('heatWhoHer', { name: caretakerName }) : t('heatWhoNobody')}
              </p>
            </div>
          </div>

          {/* Her litter's care: what's next — or that none is planned yet. */}
          <CareRow breedingId={breeding.id} records={records} breedings={breedings} onOpenCare={onOpenCare} />
        </div>
      </div>

      {/* Pushed to the bottom so it lines up across a row — like Farrowed.
          A small link before her weaning day, the button from it on. */}
      <div className="mt-auto pt-3">
        {bornToday ? (
          <p data-testid={`after-farrowing-born-today-${breeding.id}`} className="py-2 text-center text-xs text-neutral-500">
            {t('afWeaningFrom', { date: short(addDaysToDate(farrowed, 1)) })}
          </p>
        ) : daysToWeaning <= 0 ? (
          <Button fullWidth data-testid={`after-farrowing-wean-${breeding.id}`} onClick={askWeaning} disabled={busy}>
            {t('recordWeaningButton')}
          </Button>
        ) : (
          <>
          {/* Before her weaning day: the button shows (greyed, with its day);
              early weaning / lost piglets stays a link under it. */}
          <Button fullWidth disabled data-testid={`after-farrowing-wean-later-${breeding.id}`}>
            {t('recordWeaningFrom', { date: short(weaning) })}
          </Button>
          <button
            type="button"
            data-testid={`after-farrowing-wean-${breeding.id}`}
            onClick={askWeaning}
            disabled={busy}
            className="w-full py-2 text-center text-sm font-medium text-neutral-500 underline-offset-2 transition-colors hover:text-emerald-700 hover:underline disabled:opacity-60"
          >
            {t('afWeanedEarly')}
          </button>
          </>
        )}
      </div>

      {asking && (
        <Modal open onClose={() => setAsking(false)} title={t('litterEndTitle', { sow: sowTag })}>
          <div className="space-y-4 p-6">
            <LitterEndChoice value={reason} onChange={setReason} testId={`after-farrowing-reason-${breeding.id}`} />
            <DateField
              label={t('litterEndDateLabel')}
              value={weanedOn}
              onChange={setWeanedOn}
              minDate={addDaysToDate(farrowed, 1)}
              maxDate={today}
            />
            <ModalFooter>
              <Button
                fullWidth
                size="lg"
                loading={busy}
                disabled={!weanedOn}
                data-testid={`after-farrowing-wean-save-${breeding.id}`}
                onClick={async () => {
                  if (await onRecordWeaning(weanedOn, reason)) setAsking(false)
                }}
              >
                {t(litterEndButtonKey(reason))}
              </Button>
            </ModalFooter>
          </div>
        </Modal>
      )}
    </div>
  )
}
