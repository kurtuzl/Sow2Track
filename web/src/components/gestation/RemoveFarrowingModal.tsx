import { useState } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { FieldNote } from '../ui/FormNotes'
import { useLanguage } from '../../hooks/useLanguage'
import { breedingApi } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { daysBetweenDates } from '../../lib/gestation'
import type { Breeding } from '../../lib/types'

/** No sow is pregnant longer than this many days after breeding. */
const MAX_GESTATION_DAY = 125

type Outcome = 'still-pregnant' | 'other-date' | 'not-farrowed'

/**
 * "Recorded on the wrong sow? Remove this record" — first asks what is true
 * for her now, and only offers what time allows:
 * - still pregnant → back to In Gestation (only up to Day 125 after breeding);
 * - farrowed on another date → back to the form to fix the date (nothing removed);
 * - didn't farrow → her pregnancy ended → Needs Rebreeding, from a date.
 * Says what goes with it (her weaning) and what stays (done litter care).
 */
export function RemoveFarrowingModal({
  breeding,
  doneLitterCare,
  onClose,
  onFixDate,
  onRemoved,
}: {
  breeding: Breeding
  /** Done after-farrowing / piglet care on this cycle (it stays in her history). */
  doneLitterCare: number
  onClose: () => void
  /** "She farrowed on another date" — reopen the edit form instead. */
  onFixDate: () => void
  onRemoved: () => void
}) {
  const { t, language } = useLanguage()
  const today = getTodayString()
  const dayNow = daysBetweenDates(breeding.breedingDate, today)
  const canBePregnant = dayNow <= MAX_GESTATION_DAY
  const [outcome, setOutcome] = useState<Outcome>(canBePregnant ? 'still-pregnant' : 'not-farrowed')
  const [lostDate, setLostDate] = useState(today)
  const [removing, setRemoving] = useState(false)
  // Pressed with no date: red under it.
  const [tried, setTried] = useState(false)

  const fmt = (d: string) => formatDisplayDate(d, language)

  async function remove() {
    if (outcome === 'other-date') {
      onFixDate()
      return
    }
    if (outcome === 'not-farrowed' && !lostDate) {
      setTried(true)
      return
    }
    setRemoving(true)
    try {
      await breedingApi.deleteFarrowing(
        breeding.id,
        outcome === 'not-farrowed' ? { outcome, lostDate } : { outcome },
      )
      toast.success(t(outcome === 'not-farrowed' ? 'farrowingRemovedNotFarrowed' : 'farrowingRecordRemoved'), {
        description: t('farrowingRemovedNextStep'),
      })
      onRemoved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveFarrowingResult'))
    } finally {
      setRemoving(false)
    }
  }

  const choice = (value: Outcome, title: string, hint: string, disabled = false) => (
    <label
      key={value}
      data-testid={`remove-farrowing-${value}`}
      className={`flex items-start gap-3 rounded-xl border-2 px-3.5 py-3 text-sm ${
        disabled
          ? 'cursor-not-allowed border-neutral-100 text-neutral-400'
          : outcome === value
            ? 'cursor-pointer border-emerald-600 bg-emerald-50'
            : 'cursor-pointer border-neutral-200 hover:border-neutral-300'
      }`}
    >
      <input
        type="radio"
        name="remove-farrowing-outcome"
        className="mt-0.5 size-4 accent-emerald-600"
        checked={outcome === value}
        disabled={disabled}
        onChange={() => setOutcome(value)}
      />
      <span>
        <span className={`block font-medium ${disabled ? '' : 'text-neutral-900'}`}>{title}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  )

  return (
    <Modal open onClose={() => !removing && onClose()} title={t('removeFarrowingTitle')} description={breeding.sowNumber}>
      <div className="space-y-4 p-6" data-testid="remove-farrowing-confirm">
        <p className="text-sm font-semibold text-neutral-800">{t('removeFarrowingWhatTrue', { sow: breeding.sowNumber })}</p>
        <div className="space-y-2">
          {choice(
            'still-pregnant',
            t('removeOutcomeStillPregnant'),
            canBePregnant
              ? t('removeOutcomeStillPregnantHint', { date: fmt(breeding.expectedFarrowingDate) })
              : t('removeOutcomeTooLate', { day: dayNow }),
            !canBePregnant,
          )}
          {choice('other-date', t('removeOutcomeOtherDate'), t('removeOutcomeOtherDateHint'))}
          {choice('not-farrowed', t('removeOutcomeNotFarrowed'), t('removeOutcomeNotFarrowedHint'))}
        </div>

        {outcome === 'not-farrowed' && (
          <DateField
            label={t('removeOutcomeLostDate')}
            required
            value={lostDate}
            onChange={setLostDate}
            minDate={breeding.breedingDate}
            maxDate={today}
            error={tried && !lostDate ? t('pickDate') : undefined}
          />
        )}

        {outcome !== 'other-date' && (breeding.weanedOn || doneLitterCare > 0) && (
          <FieldNote tone="warn" testId="remove-farrowing-warns">
            <ul className="list-disc space-y-0.5 pl-5">
              {breeding.weanedOn && <li>{t('removeWeaningGoes', { date: fmt(breeding.weanedOn) })}</li>}
              {doneLitterCare > 0 && <li>{t('removeLitterCareStays', { n: doneLitterCare })}</li>}
            </ul>
          </FieldNote>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            disabled={removing}
            onClick={onClose}
            className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            data-testid="remove-farrowing-yes"
            disabled={removing}
            onClick={() => void remove()}
            className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60 ${
              outcome === 'other-date' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {outcome === 'other-date' ? t('removeOutcomeFixDateButton') : t('removeFarrowingRecord')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
