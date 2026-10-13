import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate, nursingDayOf } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Sow } from '../../lib/types'

const SELECT_CLASS =
  'block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

interface BreedingFormModalProps {
  open: boolean
  onClose: () => void
  /** Sows with no active breeding — the only ones that can start a new cycle. */
  availableSows: Sow[]
  /** Non-archived registered boars — the breeding links to the selected boar's id. */
  availableBoars: Boar[]
  onCreated: (breeding: Breeding) => void
  /** Every breeding (incl. farrowed) — to warn when she's still nursing. */
  breedings?: Breeding[]
}

export function BreedingFormModal({
  open,
  onClose,
  availableSows,
  availableBoars,
  onCreated,
  breedings = [],
}: BreedingFormModalProps) {
  const { t, language } = useLanguage()
  const sowSelectId = useId()
  const boarSelectId = useId()

  const [sowId, setSowId] = useState('')
  const [breedingDate, setBreedingDate] = useState(getTodayString())
  const [boarId, setBoarId] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // "Still nursing" warning: shown once per submit, until "Breed anyway".
  const [nursingDay, setNursingDay] = useState<number | null>(null)

  const noSows = availableSows.length === 0
  const noBoars = availableBoars.length === 0
  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, DEFAULT_GESTATION_DAYS)
      : ''

  function reset() {
    setSowId('')
    setBreedingDate(getTodayString())
    setBoarId('')
    setNotes('')
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleSubmit(event: FormEvent | null, nursingOk = false) {
    event?.preventDefault()
    const sow = availableSows.find((s) => s.id === sowId)
    if (!sow) {
      toast.error(t('selectSowError'))
      return
    }
    if (!boarId) {
      toast.error(t('selectBoarError'))
      return
    }
    // Still nursing her last litter: say so first.
    const day = nursingDayOf(breedings, sow.id, breedingDate)
    if (day !== null && !nursingOk) {
      setNursingDay(day)
      return
    }
    setNursingDay(null)

    setSubmitting(true)
    try {
      const breeding = await breedingApi.create({
        sowId: sow.id,
        sowNumber: sow.tagId,
        breed: sow.breed,
        breedingDate,
        gestationDays: DEFAULT_GESTATION_DAYS,
        boarId,
        notes,
      })
      toast.success(t('breedingRecordedMessage'))
      onCreated(breeding)
      reset()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotRecordBreeding'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const nursingSow = availableSows.find((s) => s.id === sowId)

  return (
    <Modal open={open} onClose={handleClose} title={t('createBreeding')}>
      {nursingDay !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div
            role="alertdialog"
            aria-labelledby="nursing-warn-title"
            data-testid="nursing-warning"
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-left shadow-xl"
          >
            <h3 id="nursing-warn-title" className="mb-1 font-semibold text-neutral-900">
              {t('nursingWarnTitle', { sow: nursingSow?.tagId ?? '' })}
            </h3>
            <p className="mb-4 text-sm leading-relaxed text-neutral-500">{t('nursingWarnBody', { n: nursingDay })}</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setNursingDay(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleSubmit(null, true)}
                className="flex-1 rounded-xl bg-amber-600 py-2.5 font-semibold text-white transition-colors hover:bg-amber-700"
              >
                {t('breedAnyway')}
              </button>
            </div>
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <label
            htmlFor={sowSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('selectSow')}
          </label>
          {noSows ? (
            <div className="rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
              {t('noSowsAvailable')}
            </div>
          ) : (
            <select
              id={sowSelectId}
              required
              value={sowId}
              onChange={(e) => setSowId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">{t('chooseSow')}</option>
              {availableSows.map((sow) => (
                <option key={sow.id} value={sow.id}>
                  {sow.tagId} - {sow.breed || t('unknownBreed')}
                </option>
              ))}
            </select>
          )}
        </div>

        <DateField
          label={t('breedingDate')}
          required
          value={breedingDate}
          onChange={setBreedingDate}
          maxDate={getTodayString()}
        />

        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('gestationDaysLabel')}
          </span>
          <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
            <span className="text-sm text-neutral-700">
              {t('daysLeftShort', { n: DEFAULT_GESTATION_DAYS })}
            </span>
            <span className="text-xs text-neutral-500">{t('standard')}</span>
          </div>
        </div>

        <div>
          <label
            htmlFor={boarSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('selectBoar')}
          </label>
          {noBoars ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {t('noBoarsRegisteredLong')}
            </div>
          ) : (
            <select
              id={boarSelectId}
              required
              value={boarId}
              onChange={(e) => setBoarId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">{t('chooseBoar')}</option>
              {availableBoars.map((boar) => (
                <option key={boar.id} value={boar.id}>
                  {boar.boarNumber} — {boar.breed || t('unknownBreed')}
                  {boar.weight ? ` (${boar.weight} kg)` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        {efdPreview && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {t('expectedFarrowingDate')}{' '}
            <span className="font-semibold">{formatDisplayDate(efdPreview, language)}</span>
            <span className="text-emerald-600">
              {' '}
              ({DEFAULT_GESTATION_DAYS} {t('daysAfterBreeding')})
            </span>
          </div>
        )}

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          disabled={noSows || noBoars}
        >
          {t('createBreeding')}
        </Button>
      </form>
    </Modal>
  )
}
