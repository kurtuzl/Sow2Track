import { AlertCircle, CalendarDays } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate, daysBetween, LACTATION_WINDOW_DAYS } from '../../lib/vaccinationTimeline'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate, lastFarrowingOf, nursingDayOf } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Sow } from '../../lib/types'
import { FieldNote, StillNeeded } from '../ui/FormNotes'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { litterCareOnBreeding } from '../../lib/litterCare'
import type { VaccinationRecord } from '../../lib/types'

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

  // Early warnings for the picked sow + date (before Create, not after).
  const pickedSow = availableSows.find((s) => s.id === sowId)
  const lastFarrowing = sowId ? lastFarrowingOf(breedings, sowId) : null
  const canBreedFrom = lastFarrowing ? expectedFarrowingDate(lastFarrowing, 1) : null
  const dateTooEarly = Boolean(canBreedFrom && breedingDate && breedingDate < canBreedFrom)
  const nursingNow = pickedSow && breedingDate && !dateTooEarly ? nursingDayOf(breedings, pickedSow.id, breedingDate) : null
  // The usual time to breed her again: Day 25–35 after farrowing.
  const usualFrom = lastFarrowing ? formatDisplayDate(addDaysToDate(lastFarrowing, 25), language) : ''
  const usualTo = lastFarrowing ? formatDisplayDate(addDaysToDate(lastFarrowing, 35), language) : ''
  const today = getTodayString()
  const stillNursingToday = Boolean(lastFarrowing && daysBetween(lastFarrowing, today) <= LACTATION_WINDOW_DAYS)
  /** The note under Breeding Date: a date too early (the only hard rule), or
   *  — no date yet — when it usually makes sense to breed her. */
  const dateNote = !pickedSow || !canBreedFrom || !lastFarrowing
    ? null
    : dateTooEarly
      ? t('breedDateMustBeAfter', {
          date: formatDisplayDate(lastFarrowing, language),
          from: formatDisplayDate(canBreedFrom, language),
        })
      : !breedingDate
        ? stillNursingToday
          ? `${t(lastFarrowing === today ? 'breedFarrowedToday' : lastFarrowing === addDaysToDate(today, -1) ? 'breedFarrowedYesterday' : 'breedFarrowedOn', {
              sow: pickedSow.tagId,
              date: formatDisplayDate(lastFarrowing, language),
            })} ${t(
              // The earliest date isn't here yet (she farrowed today):
              // breeding dates can't be in the future.
              canBreedFrom > today ? 'breedUsualWindowFuture' : 'breedUsualWindow',
              { from: usualFrom, to: usualTo, earliest: formatDisplayDate(canBreedFrom, language) },
            )}`
          : t('canBreedFrom', {
              sow: pickedSow.tagId,
              date: formatDisplayDate(lastFarrowing, language),
              from: formatDisplayDate(canBreedFrom, language),
            })
        : null
  // Her last litter still nursing on that date (≤ 37 days): what care is
  // still open — said before saving, never blocking.
  const [vaxRecords, setVaxRecords] = useState<VaccinationRecord[] | null>(null)
  const nursingLitter =
    pickedSow && breedingDate && !dateTooEarly
      ? litterCareOnBreeding(breedings, vaxRecords ?? [], pickedSow.id, breedingDate)
      : null
  const wantsCare = Boolean(nursingLitter) && vaxRecords === null
  useEffect(() => {
    if (!wantsCare) return
    let alive = true
    Promise.resolve()
      .then(() => vaccinationRecordApi.list())
      .then((list) => alive && setVaxRecords(list ?? []))
      .catch(() => alive && setVaxRecords([]))
    return () => {
      alive = false
    }
  }, [wantsCare])
  const careLines = nursingLitter && (nursingLitter.pigletOpen > 0 || nursingLitter.sowOpen > 0) && (
    <div data-testid="breed-open-care" className="mt-2 space-y-1">
      <p className="font-semibold">{t('breedIfNow')}</p>
      <ul className="list-disc space-y-0.5 pl-5">
        {nursingLitter.pigletOpen > 0 && (
          <li>{t('breedPigletCareOpen', { date: formatDisplayDate(nursingLitter.weaning, language), n: nursingLitter.pigletOpen })}</li>
        )}
        {nursingLitter.sowOpen > 0 && <li>{t('breedSowCareCloses', { n: nursingLitter.sowOpen })}</li>}
      </ul>
    </div>
  )
  const missing = [
    ...(sowId ? [] : [t('sow')]),
    ...(breedingDate ? [] : [t('breedingDate')]),
    ...(boarId ? [] : [t('boar')]),
  ]

  // Picking a sow whose last farrowing rules out the date: start it empty
  // (e.g. she farrowed today — no date can be right yet).
  function pickSow(id: string) {
    setSowId(id)
    const last = id ? lastFarrowingOf(breedings, id) : null
    if (last && breedingDate && breedingDate <= last) setBreedingDate('')
  }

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
    // Two cycles can't overlap: bred after her last farrowing.
    const lastFarrowing = lastFarrowingOf(breedings, sow.id)
    if (lastFarrowing && breedingDate <= lastFarrowing) {
      toast.error(t('breedingAfterFarrowing', { date: formatDisplayDate(lastFarrowing, language) }))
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
        <ConfirmDialog
          icon={AlertCircle}
          tone="amber"
          testId="nursing-warning"
          title={t('nursingWarnTitle', { sow: nursingSow?.tagId ?? '' })}
          message={
            <>
              {t('nursingWarnBody', { n: nursingDay, from: usualFrom, to: usualTo })}
              {careLines}
            </>
          }
          cancelLabel={t('cancel')}
          confirmLabel={t('breedAnyway')}
          onCancel={() => setNursingDay(null)}
          onConfirm={() => void handleSubmit(null, true)}
        />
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
              onChange={(e) => pickSow(e.target.value)}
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

        {/* She farrowed today: no date can be right yet (on/before her
            farrowing, or in the future) — say from when, not an empty calendar. */}
        {canBreedFrom && canBreedFrom > getTodayString() ? (
          <div>
            <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('breedingDate')}</span>
            <div
              data-testid="breeding-date-unavailable"
              aria-disabled="true"
              className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-100 px-4 py-3 text-sm text-neutral-500"
            >
              {t('breedDateAvailableFrom', { date: formatDisplayDate(canBreedFrom, language) })}
              <CalendarDays className="size-4 text-neutral-400" aria-hidden="true" />
            </div>
          </div>
        ) : (
          <DateField
            label={t('breedingDate')}
            required
            value={breedingDate}
            onChange={setBreedingDate}
            maxDate={getTodayString()}
            minDate={canBreedFrom ?? undefined}
          />
        )}
        {dateNote && (
          <FieldNote tone={dateTooEarly ? 'error' : stillNursingToday ? 'tip' : 'info'} testId="breeding-date-note">
            {dateNote}
          </FieldNote>
        )}
        {nursingNow !== null && (
          <FieldNote tone="warn" testId="nursing-note">
            {t('nursingWarnBody', { n: nursingNow, from: usualFrom, to: usualTo })}
            {careLines}
          </FieldNote>
        )}
        {/* Day 21–37: a normal time to breed again — only a calm note, when
            her litter still has care open. */}
        {nursingNow === null && careLines && (
          <FieldNote tone="tip" testId="litter-care-note">
            {careLines}
          </FieldNote>
        )}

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

        <ModalFooter>
          <StillNeeded items={missing} />
          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={submitting}
            disabled={noSows || noBoars || missing.length > 0 || dateTooEarly}
          >
            {t('createBreeding')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
