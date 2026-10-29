import { AlertTriangle, CalendarDays } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi, type LitterEndInput } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { daysBetween } from '../../lib/vaccinationTimeline'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate, lastFarrowingOf } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Sow } from '../../lib/types'
import { LitterEndWindow } from './LitterEndWindow'
import { FieldError, FieldNote, StillNeeded } from '../ui/FormNotes'
import { REQUIRED_MARK, selectClass } from '../../lib/formStyles'
import { useFormCheck } from '../../hooks/useFormCheck'
import { breedBlockOf } from '../../lib/litterCare'
import { heatAfterLitter } from '../../lib/litterEnd'

interface BreedingFormModalProps {
  open: boolean
  onClose: () => void
  /** Sows with no active breeding — the only ones that can start a new cycle. */
  availableSows: Sow[]
  /** Non-archived registered boars — the breeding links to the selected boar's id. */
  availableBoars: Boar[]
  onCreated: (breeding: Breeding) => void
  /** Every breeding (incl. farrowed) — to know when she's still nursing. */
  breedings?: Breeding[]
  /** Her litter's weaning recorded here (the farrowed breeding, updated). */
  onBreedingUpdated?: (breeding: Breeding) => void
  /** Opens with this sow already picked ("Breed her" after her piglets were
   *  recorded). The page remounts the form (key) to apply it. */
  initialSowId?: string
}

export function BreedingFormModal({
  open,
  onClose,
  availableSows,
  availableBoars,
  onCreated,
  breedings = [],
  onBreedingUpdated,
  initialSowId,
}: BreedingFormModalProps) {
  const { t, language } = useLanguage()
  const sowSelectId = useId()
  const boarSelectId = useId()

  const [sowId, setSowId] = useState(initialSowId ?? '')
  const [breedingDate, setBreedingDate] = useState(getTodayString())
  const [boarId, setBoarId] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // "Record how her litter ended" (her piglets still nursing): the window, and saving.
  const [litterWindow, setLitterWindow] = useState(false)
  const [weaning, setWeaning] = useState(false)

  const today = getTodayString()
  const pickedSow = availableSows.find((s) => s.id === sowId)
  const lastFarrowing = sowId ? lastFarrowingOf(breedings, sowId) : null
  const canBreedFrom = lastFarrowing ? expectedFarrowingDate(lastFarrowing, 1) : null
  const dateTooEarly = Boolean(canBreedFrom && breedingDate && breedingDate < canBreedFrom)
  // One cycle at a time: she's bred only after her litter is weaned (or 37
  // days after farrowing). Same rule as the server.
  const block = pickedSow ? breedBlockOf(breedings, pickedSow.id, breedingDate || today) : null
  const litter = block?.litter ?? null
  const weanedLitter = pickedSow
    ? breedings
        .filter((b) => b.sowId === pickedSow.id && b.farrowingDate)
        .sort((x, y) => (x.farrowingDate! < y.farrowingDate! ? 1 : -1))[0]
    : undefined
  const weanedOnDate = weanedLitter?.weanedOn ?? null
  // Her heat after her piglets were done (weaned / all died / gone — or, 0
  // born alive, the day she farrowed), until she's bred again: nursed 21+
  // days → her heat comes 4–7 days after; less → bred at her first heat she
  // may give a smaller litter, many farmers wait for her second (a warning
  // only).
  const litterEndedOn =
    weanedLitter?.weanedOn ?? (weanedLitter?.bornAlive === 0 ? weanedLitter.farrowingDate! : null)
  const nursedDays =
    litterEndedOn && weanedLitter?.farrowingDate ? Math.max(0, daysBetween(weanedLitter.farrowingDate, litterEndedOn)) : null
  const bredSince =
    nursedDays !== null &&
    breedings.some((b) => b.sowId === weanedLitter!.sowId && b.breedingDate > weanedLitter!.farrowingDate!)
  const heat =
    nursedDays !== null && !bredSince
      ? heatAfterLitter(litterEndedOn!, nursedDays, (iso) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, ''))
      : null
  // The earliest breeding date: after her farrowing, and on or after her weaning.
  const minBreedDate = [canBreedFrom, weanedOnDate].filter(Boolean).sort().pop() ?? undefined
  /** The note under Breeding Date: a date too early (the only hard rule), or
   *  — no date yet — from when she can be bred. */
  const dateNote =
    !pickedSow || !canBreedFrom || !lastFarrowing || block
      ? null
      : dateTooEarly
        ? t('breedDateMustBeAfter', {
            date: formatDisplayDate(lastFarrowing, language),
            from: formatDisplayDate(canBreedFrom, language),
          })
        : weanedOnDate
          ? t('breedWeanedOn', { date: formatDisplayDate(weanedOnDate, language) })
          : // No live piglets: her second-heat tip says when, not "the day after".
            !breedingDate && weanedLitter?.bornAlive !== 0
            ? t('canBreedFrom', {
                sow: pickedSow.tagId,
                date: formatDisplayDate(lastFarrowing, language),
                from: formatDisplayDate(canBreedFrom, language),
              })
            : null
  // Still nursing: she can't be bred — the form shows only that.
  const nursingBlock = Boolean(pickedSow && block?.reason === 'STILL_NURSING' && litter?.farrowingDate)
  const missing = [
    ...(sowId ? [] : [t('sow')]),
    ...(breedingDate ? [] : [t('breedingDate')]),
    ...(boarId ? [] : [t('boar')]),
  ]
  // What needs fixing — red on its field once Save is pressed. A date
  // that's too early already says so under it.
  const check = useFormCheck()
  const problems = {
    sow: !sowId && t('selectSowError'),
    date: !breedingDate && t('pickBreedingDate'),
    boar: !boarId && t('selectBoarError'),
    early: dateTooEarly && t('pickBreedingDate'),
  }

  // Picking a sow whose last farrowing rules out the date: start it empty
  // (e.g. she farrowed today — no date can be right yet).
  function pickSow(id: string) {
    setSowId(id)
    const last = id ? lastFarrowingOf(breedings, id) : null
    if (last && breedingDate && breedingDate <= last) setBreedingDate('')
  }

  async function recordWeaning(input: LitterEndInput) {
    if (!litter) return false
    setWeaning(true)
    try {
      const updated = await breedingApi.wean(litter.id, input)
      toast.success(t('litterEndRecorded'))
      onBreedingUpdated?.(updated)
      // Bred on or after her weaning.
      if (breedingDate && breedingDate < input.weanedOn) setBreedingDate(input.weanedOn)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      return false
    } finally {
      setWeaning(false)
    }
  }

  // The sow list in two groups — ready, and still nursing (she can be picked
  // to record her weaning) — each sow with where she is now.
  const shortDate = (iso: string) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, '')
  const nursingNow = (sow: Sow) => breedBlockOf(breedings, sow.id, today)?.reason === 'STILL_NURSING'
  function sowState(sow: Sow) {
    const mine = breedings.filter((b) => b.sowId === sow.id)
    if (mine.length === 0) return t('breedSowNeverBred')
    const last = mine
      .filter((b) => b.farrowingDate)
      .sort((x, y) => (x.farrowingDate! < y.farrowingDate! ? 1 : -1))[0]
    if (!last) return null
    if (nursingNow(sow)) return t('breedSowNursing', { n: daysBetween(last.farrowingDate!, today) })
    const bredAfter = mine.some((b) => b.breedingDate > last.farrowingDate!)
    return last.weanedOn && !bredAfter ? t('breedSowWeaned', { date: shortDate(last.weanedOn) }) : null
  }
  const sowOption = (sow: Sow) => {
    const state = sowState(sow)
    return (
      <option key={sow.id} value={sow.id}>
        {sow.tagId} · {sow.breed || t('unknownBreed')}
        {state ? ` · ${state}` : ''}
      </option>
    )
  }
  const readySows = availableSows.filter((s) => !nursingNow(s))
  const nursingSows = availableSows.filter(nursingNow)

  const noSows = availableSows.length === 0
  const noBoars = availableBoars.length === 0
  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, DEFAULT_GESTATION_DAYS)
      : ''

  function reset() {
    check.reset()
    setSowId('')
    setBreedingDate(getTodayString())
    setBoarId('')
    setNotes('')
    setLitterWindow(false)
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleSubmit(event: FormEvent | null) {
    event?.preventDefault()
    if (!check.passes(Object.values(problems))) return
    const sow = availableSows.find((s) => s.id === sowId)
    if (!sow) return
    // Two cycles can't overlap: bred after her last farrowing…
    const lastFarrowing = lastFarrowingOf(breedings, sow.id)
    if (lastFarrowing && breedingDate <= lastFarrowing) {
      toast.error(t('breedingAfterFarrowing', { date: formatDisplayDate(lastFarrowing, language) }))
      return
    }
    // …and after her litter is weaned.
    if (breedBlockOf(breedings, sow.id, breedingDate)) return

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

  return (
    <Modal open={open} onClose={handleClose} title={t('createBreeding')}>
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <label
            htmlFor={sowSelectId}
            className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}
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
              aria-invalid={check.show(problems.sow) ? true : undefined}
              className={selectClass(check.show(problems.sow))}
            >
              <option value="">{t('chooseSow')}</option>
              {readySows.length > 0 && (
                <optgroup label={t('breedGroupReady', { n: readySows.length })}>{readySows.map(sowOption)}</optgroup>
              )}
              {nursingSows.length > 0 && (
                <optgroup label={t('breedGroupNursing', { n: nursingSows.length })}>
                  {nursingSows.map(sowOption)}
                </optgroup>
              )}
            </select>
          )}
          <FieldError error={check.show(problems.sow)} />
        </div>

        {/* Her piglets are still nursing: she can't be bred (one cycle at a
            time) — the rule, not a to-do. Already weaned (or the piglets died
            / were moved)? It can be recorded here — not on the day they're
            born. */}
        {pickedSow && nursingBlock && litter?.farrowingDate ? (
          <div
            data-testid="breed-still-nursing"
            role="alert"
            className="space-y-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 flex-shrink-0 text-red-600" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {litter.farrowingDate >= today
                    ? t('breedBlockedBornToday', {
                        sow: pickedSow.tagId,
                        date: formatDisplayDate(litter.farrowingDate, language),
                      })
                    : t('breedBlockedNursing', { sow: pickedSow.tagId, n: daysBetween(litter.farrowingDate, today) })}
                </p>
                <p>{t('breedOnlyAfterWeaning')}</p>
              </div>
            </div>
            {/* Her litter ended already (weaned, died, taken from her)? Record it here. */}
            <div
              data-testid="breed-weaning-record"
              className="space-y-2 rounded-lg border border-neutral-200 bg-white px-3 py-3 text-neutral-700"
            >
              <p className="text-xs">{t('breedRecordWeaningIfDone')}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLitterWindow(true)}
                loading={weaning}
                data-testid="breed-record-weaning"
              >
                {t('breedRecordLitterEnd')}
              </Button>
            </div>
            {litterWindow && (
              <LitterEndWindow
                breeding={litter}
                sowTag={pickedSow.tagId}
                busy={weaning}
                onClose={() => setLitterWindow(false)}
                onSave={recordWeaning}
              />
            )}
          </div>
        ) : canBreedFrom && canBreedFrom > today ? (
          // She farrowed today: no date can be right yet (on/before her
          // farrowing, or in the future) — say from when, not an empty calendar.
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
            maxDate={today}
            minDate={minBreedDate}
            error={check.show(problems.date)}
          />
        )}
        {dateNote && (
          <FieldNote tone={dateTooEarly ? 'error' : 'info'} testId="breeding-date-note">
            {dateNote}
          </FieldNote>
        )}
        {/* Breed her by her heat signs [51] — no days or dates; just weaned,
            her heat usually comes soon [52]. */}
        {pickedSow && !block && (
          <FieldNote tone="tip" testId="breed-heat-soon">
            {heat && weanedOnDate ? `${t('breedHeatAfterWeaning')} ${t('breedHeatSoon')}` : t('breedHeatSoon')}
          </FieldNote>
        )}
        {block?.reason === 'BEFORE_WEANING' && weanedOnDate && (
          <FieldNote tone="error" testId="breed-before-weaning">
            {t('breedBeforeWeaning', { date: formatDisplayDate(weanedOnDate, language) })}
          </FieldNote>
        )}

        {!nursingBlock && (
        <>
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
            className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}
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
              aria-invalid={check.show(problems.boar) ? true : undefined}
              className={selectClass(check.show(problems.boar))}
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
          <FieldError error={check.show(problems.boar)} />
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        {efdPreview && !block && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {t('expectedFarrowingDate')}{' '}
            <span className="font-semibold">{formatDisplayDate(efdPreview, language)}</span>
            <span className="text-emerald-600">
              {' '}
              ({DEFAULT_GESTATION_DAYS} {t('daysAfterBreeding')})
            </span>
          </div>
        )}

        </>
        )}

        <ModalFooter>
          {!nursingBlock && <StillNeeded items={missing} tried={check.tried} />}
          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={submitting}
            disabled={noSows || noBoars || Boolean(block) || Boolean(canBreedFrom && canBreedFrom > today)}
          >
            {t('createBreeding')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
