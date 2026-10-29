import { useId, useState } from 'react'
import { DateField } from '../ui/DateField'
import { Modal } from '../ui/Modal'
import { BreedingButtons, BreedingDateNote, BreedingInfoLine } from './BreedingFormParts'
import { formatReadableDate, getTodayString } from '../../lib/dates'
import {
  daysBetweenDates,
  RETURN_TO_HEAT_MAX_DAYS,
  RETURN_TO_HEAT_MIN_DAYS,
  returnToHeatStatus,
} from '../../lib/gestation'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding } from '../../lib/types'
import type { RebreedInput } from '../../lib/api/breedings'

/** Rebreed a sow whose breeding didn't take: when, and with which boar —
 *  her heat days as guidance (never blocking). Shared by Breeding &
 *  Farrowing (Needs Rebreeding) and her Sow page. */
export function RebreedModal({
  breeding,
  availableBoars,
  open,
  busy,
  onClose,
  onRebreed,
}: {
  breeding: Breeding
  availableBoars: Boar[]
  open: boolean
  busy: boolean
  onClose: () => void
  onRebreed: (input: RebreedInput) => void
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const boarSelectId = useId()
  const [rebreedDate, setRebreedDate] = useState(today)
  const [rebreedBoar, setRebreedBoar] = useState('')
  const lastAttempt = breeding.breedingAttempts[breeding.breedingAttempts.length - 1]
  // A lost pregnancy: rebreeding guidance counts from when it was lost.
  const lost = breeding.pregnancyStatus === 'unsuccessful' && lastAttempt?.lostDate ? lastAttempt : null
  const failedAttemptDate = lost?.lostDate ?? lastAttempt?.date ?? breeding.breedingDate
  const heat = returnToHeatStatus(failedAttemptDate, today)
  // Lost because she came back into heat: she was in heat the day it was
  // noticed — no "too early" from then; her next heat is ~3 weeks later.
  const seenInHeat = lost?.lostReason === 'returned-to-heat'
  const nextHeat = addDaysToDate(failedAttemptDate, 21)
  const rebreedGap = rebreedDate ? daysBetweenDates(failedAttemptDate, rebreedDate) : null
  const earlyRebreed = !seenInHeat && rebreedGap !== null && rebreedGap >= 0 && rebreedGap < RETURN_TO_HEAT_MIN_DAYS
  const inHeatDays =
    !seenInHeat && rebreedGap !== null && rebreedGap >= RETURN_TO_HEAT_MIN_DAYS && rebreedGap <= RETURN_TO_HEAT_MAX_DAYS
  const shortDate = (iso: string) => formatReadableDate(iso, language).replace(/,? \d{4}$/, '')
  const currentBoarLabel = availableBoars.find((b) => b.id === breeding.boarId)?.boarNumber ?? breeding.boarId

  function submit() {
    if (!rebreedDate) return
    onRebreed({ breedingDate: rebreedDate, boarId: rebreedBoar || undefined })
    setRebreedDate(getTodayString())
    setRebreedBoar('')
  }

  return (
    <Modal open={open} onClose={onClose} title={t('rebreedTitle', { sow: breeding.sowNumber })} description={breeding.breed || undefined}>
      <div className="space-y-4 p-6">
        {/* Her heat days — guidance only, it never blocks the date. */}
        <BreedingInfoLine
          testId="rebreed-heat-info"
          text={
            seenInHeat
              ? t('rebreedSeenInHeat', { date: shortDate(failedAttemptDate), next: shortDate(nextHeat) })
              : `${t(lost ? 'rebreedLostOn' : 'rebreedLastBredOn', { date: shortDate(failedAttemptDate) })} ${t('rebreedHeatLine', { from: shortDate(heat.windowStart), to: shortDate(heat.windowEnd) })}`
          }
        />
        <div>
          <DateField
            label={t('bredAgainOn')}
            required
            value={rebreedDate}
            onChange={setRebreedDate}
            minDate={failedAttemptDate}
            maxDate={today}
          />
          {earlyRebreed ? (
            <BreedingDateNote testId="rebreed-gap" tone="warn" text={t('rebreedEarlyNote', { from: shortDate(heat.windowStart) })} />
          ) : inHeatDays ? (
            <BreedingDateNote testId="rebreed-gap" tone="ok" text={t('rebreedInHeatDays')} />
          ) : seenInHeat && rebreedDate === failedAttemptDate ? (
            <BreedingDateNote testId="rebreed-gap" tone="ok" text={t('rebreedSeenThatDay')} />
          ) : null}
        </div>
        <div>
          <label htmlFor={boarSelectId} className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('boar')}
          </label>
          <select
            id={boarSelectId}
            value={rebreedBoar}
            onChange={(e) => setRebreedBoar(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">
              {breeding.boarId ? t('sameAsBeforeWithBoar', { name: currentBoarLabel }) : t('sameAsBefore')}
            </option>
            {availableBoars.map((boar) => (
              <option key={boar.id} value={boar.id}>
                {boar.boarNumber} — {boar.breed || t('unknownBreed')}
              </option>
            ))}
          </select>
        </div>
        <BreedingButtons
          cancelLabel={t('cancel')}
          saveLabel={t('saveBreeding')}
          onCancel={onClose}
          onSave={submit}
          disabled={busy}
        />
      </div>
    </Modal>
  )
}
