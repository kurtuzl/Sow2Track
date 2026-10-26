import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { PiggyBank } from 'lucide-react'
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
 * "Something wrong with this record?" — shows the record, then asks what
 * happened, offering only what time allows:
 * - I picked the wrong sow → she hasn't farrowed: back to In Gestation (only up
 *   to Day 125 after breeding; hidden after that), then "Record on the right sow";
 * - farrowed on another date → back to the form to fix the date (nothing removed);
 * - didn't farrow → her pregnancy ended → Needs Rebreeding, from a date.
 * Says what goes (the farrowing, her weaning) and what stays (done litter care);
 * the button says what it does (red Remove Record / green Fix the date).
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
  const navigate = useNavigate()
  const today = getTodayString()
  const dayNow = daysBetweenDates(breeding.breedingDate, today)
  const canBePregnant = dayNow <= MAX_GESTATION_DAY
  const [outcome, setOutcome] = useState<Outcome>(canBePregnant ? 'still-pregnant' : 'not-farrowed')
  const [lostDate, setLostDate] = useState(today)
  const [removing, setRemoving] = useState(false)
  // Pressed with no date: red under it.
  const [tried, setTried] = useState(false)

  const fmt = (d: string) => formatDisplayDate(d, language)
  const farrowed = breeding.farrowingDate ?? ''
  const total = breeding.totalBorn ?? 0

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
      if (outcome === 'not-farrowed') {
        toast.success(t('farrowingRemovedNotFarrowed'))
      } else {
        // The wrong sow: offer to record it on the right one straight away.
        toast.success(t('fixRemovedWrongSow', { sow: breeding.sowNumber }), {
          action: { label: `${t('fixRecordOnRightSow')} →`, onClick: () => navigate('/gestation') },
          duration: 10000,
        })
      }
      onRemoved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveFarrowingResult'))
    } finally {
      setRemoving(false)
    }
  }

  const choice = (value: Outcome, title: string, hint: string) => (
    <label
      key={value}
      data-testid={`remove-farrowing-${value}`}
      className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-3 text-sm ${
        outcome === value ? 'border-emerald-600 bg-emerald-50' : 'border-neutral-200 hover:border-neutral-300'
      }`}
    >
      <input
        type="radio"
        name="remove-farrowing-outcome"
        className="mt-0.5 size-4 accent-emerald-600"
        checked={outcome === value}
        onChange={() => setOutcome(value)}
      />
      <span>
        <span className="block font-medium text-neutral-900">{title}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  )

  const removes = outcome !== 'other-date'

  return (
    <Modal
      open
      onClose={() => !removing && onClose()}
      title={t('fixFarrowingTitle')}
      description={`${breeding.sowNumber}${breeding.breed ? ` · ${breeding.breed}` : ''}`}
    >
      <div className="space-y-4 p-6" data-testid="remove-farrowing-confirm">
        {/* The record itself, so you know it's the right one. */}
        {farrowed && (
          <div
            data-testid="remove-farrowing-record"
            className="flex items-center gap-2.5 rounded-xl border border-neutral-100 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-700"
          >
            <span className="grid size-8 flex-shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <PiggyBank className="size-4" aria-hidden="true" />
            </span>
            {t('fixFarrowingRecordLine', { date: fmt(farrowed), total, alive: breeding.bornAlive ?? 0 })}
          </div>
        )}

        <p className="text-sm font-semibold text-neutral-800">{t('fixFarrowingWhat')}</p>
        <div className="space-y-2">
          {/* Past Day 125 she can't still be pregnant: the choice isn't shown. */}
          {canBePregnant &&
            choice(
              'still-pregnant',
              t('fixWrongSow'),
              t('fixWrongSowHint', { sow: breeding.sowNumber, date: fmt(breeding.expectedFarrowingDate) }),
            )}
          {choice('other-date', t('removeOutcomeOtherDate'), t('fixOtherDateHint'))}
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

        {removes ? (
          <FieldNote tone="warn" testId="remove-farrowing-warns">
            <p className="text-[11px] font-bold uppercase tracking-wide">{t('fixWillRemove')}</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {farrowed && <li>{t('fixRemoveFarrowing', { date: fmt(farrowed), total })}</li>}
              {breeding.weanedOn && <li>{t('fixRemoveWeaning', { date: fmt(breeding.weanedOn) })}</li>}
            </ul>
            {doneLitterCare > 0 && (
              <>
                <p className="mt-1.5 text-[11px] font-bold uppercase tracking-wide">{t('fixStays')}</p>
                <ul className="list-disc space-y-0.5 pl-5">
                  <li>{t('fixLitterCareStays', { n: doneLitterCare })}</li>
                </ul>
              </>
            )}
          </FieldNote>
        ) : (
          <div
            data-testid="remove-farrowing-nothing"
            className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm leading-relaxed text-emerald-800"
          >
            <p className="text-[11px] font-bold uppercase tracking-wide">{t('fixNothingRemoved')}</p>
            <p>{t('fixNothingRemovedBody')}</p>
          </div>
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
              removes ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {removes ? t('fixRemoveRecord') : t('removeOutcomeFixDateButton')}
          </button>
        </div>
        {removes && (
          <p className="-mt-1 text-center text-xs text-neutral-500">
            {t(outcome === 'still-pregnant' ? 'fixAfterWrongSow' : 'fixAfterNotFarrowed')}
          </p>
        )}
      </div>
    </Modal>
  )
}
