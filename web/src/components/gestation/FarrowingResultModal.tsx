import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, PiggyBank, Syringe } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi, type FarrowingResultInput } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { BIG_LITTER, MAX_LITTER, daysBetweenDates, expectedFarrowingDate, farrowingDayIssue } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { CATEGORY_STYLES } from '../sowCondition/vaccination/categoryStyles'
import { farrowingDaySuggestions } from '../../lib/vaccinationRecommendations'
import { FieldNote, StillNeeded } from '../ui/FormNotes'
import { useFormCheck } from '../../hooks/useFormCheck'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { sowApi } from '../../lib/api/sows'
import { idCheckCardOf } from '../../lib/identification'
import type { Sow } from '../../lib/types'
import { farrowingEditPreview, farrowingPreviewWarns, nextBreedingAfter } from '../../lib/editConsequences'
import { FarrowingEditNotes } from './EditConsequences'
import { movedToast } from './movedToast'

interface FarrowingResultModalProps {
  breeding: Breeding
  /** Edit an already-recorded result instead of completing the gestation. */
  editMode?: boolean
  /** When recording from the Calendar's farrowing event, the farrowing date
   *  is always "today" (the event the Owner is actually completing right
   *  now) and is shown as a fixed value, not an editable date field — never
   *  combined with `editMode`, which Calendar never sets. */
  lockDateToToday?: boolean
  /** This cycle's open Farrowing Day plan (e.g. Antibiotic Injection). The
   *  form always asks what was given at farrowing: these planned items plus
   *  the suggested ones not planned — ticked ones are recorded done on the
   *  farrowing date. */
  farrowingDayPlan?: VaccinationRecord[]
  onClose: () => void
  onSaved: (breeding: Breeding) => void
  /** A new record's message has Undo: the record is removed (still
   *  pregnant), the care ticked at farrowing back to planned. */
  onUndone?: (breeding: Breeding) => void
  /** Edit mode, her latest cycle only: a quiet "Remove this record" link. */
  onRemove?: () => void
}

// Figma Make `FarrowingResultModal`: farrowing date + litter counts with a live
// "born alive + stillborn + mummified = total born" check, then Notes.
export function FarrowingResultModal({
  breeding,
  editMode = false,
  lockDateToToday = false,
  farrowingDayPlan = [],
  onClose,
  onSaved,
  onUndone,
  onRemove,
}: FarrowingResultModalProps) {
  const { t, language } = useLanguage()
  const [farrowingDate, setFarrowingDate] = useState(
    editMode && breeding.farrowingDate ? breeding.farrowingDate : getTodayString(),
  )
  const [totalBorn, setTotalBorn] = useState(
    editMode && breeding.totalBorn != null ? String(breeding.totalBorn) : '',
  )
  const [bornAlive, setBornAlive] = useState(
    editMode && breeding.bornAlive != null ? String(breeding.bornAlive) : '',
  )
  const [stillborn, setStillborn] = useState(
    editMode && breeding.stillborn != null ? String(breeding.stillborn) : '',
  )
  const [mummified, setMummified] = useState(
    editMode && breeding.mummified != null ? String(breeding.mummified) : '',
  )
  const [notes, setNotes] = useState(
    editMode && breeding.farrowingNotes ? breeding.farrowingNotes : '',
  )
  const [submitting, setSubmitting] = useState(false)
  const [givenIds, setGivenIds] = useState<string[]>([])
  const [givenNames, setGivenNames] = useState<string[]>([])
  // Always asked on a new farrowing: what was planned, plus the suggested
  // care that wasn't (never pre-ticked).
  const suggestions = farrowingDaySuggestions(farrowingDayPlan)
  const showPlan = !editMode && farrowingDayPlan.length + suggestions.length > 0
  const givenCount = givenIds.length + givenNames.length

  function toggleGiven(id: string) {
    setGivenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  function toggleGivenName(name: string) {
    setGivenNames((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]))
  }

  const total = parseInt(totalBorn, 10) || 0
  const alive = parseInt(bornAlive, 10) || 0
  const still = parseInt(stillborn, 10) || 0
  const mumm = parseInt(mummified, 10) || 0
  const allEntered =
    totalBorn !== '' && bornAlive !== '' && stillborn !== '' && mummified !== ''
  const sum = alive + still + mumm
  const sumMismatch = allEntered && sum !== total
  // What needs fixing — red on its field once Save is pressed. A count that
  // doesn't add up, or a day out of range, already says so right away.
  const check = useFormCheck()
  const countProblem = (v: string) =>
    v.trim() === '' ? t('enterNumberOrZero') : !/^\d+$/.test(v.trim()) && t('enterWholeNumber')
  const problems = {
    date: !farrowingDate && t('pickFarrowingDate'),
    totalBorn: countProblem(totalBorn),
    bornAlive: countProblem(bornAlive),
    stillborn: countProblem(stillborn),
    mummified: countProblem(mummified),
  }

  // Real-farm limits: Day 105–125 (an unchanged date on an edit is left
  // alone), 1–30 piglets. Shown here and Save waits until it's fixed.
  const dayIssue =
    farrowingDate && (!editMode || farrowingDate !== breeding.farrowingDate)
      ? farrowingDayIssue(breeding.breedingDate, farrowingDate)
      : null
  const limitError = dayIssue
    ? t(dayIssue.kind === 'early' ? 'farrowTooEarly' : 'farrowTooLate', { n: dayIssue.day })
    : allEntered && total === 0
      ? t('noPigletsAtAll')
      : total > MAX_LITTER
        ? t('litterTooBig', { n: total })
        : null
  // 26–30 piglets: asked once before saving.
  const [bigLitterAsk, setBigLitterAsk] = useState(false)

  // Editing the farrowing date: what moves with it (said before saving),
  // and it can't reach into her next cycle.
  const dateChanged = editMode && Boolean(breeding.farrowingDate) && farrowingDate !== breeding.farrowingDate
  const [care, setCare] = useState<{ records: VaccinationRecord[]; breedings: Breeding[]; sows: Sow[] } | null>(null)
  useEffect(() => {
    if (care) return
    let alive = true
    Promise.all([
      Promise.resolve().then(() => vaccinationRecordApi.list()).catch(() => []),
      Promise.resolve().then(() => breedingApi.list()).catch(() => []),
      // Her ID (ear tag / ear notch / name + looks) and pen — what to look at.
      editMode ? Promise.resolve([] as Sow[]) : Promise.resolve().then(() => sowApi.list()).catch(() => [] as Sow[]),
    ]).then(([records, breedings, sows]) => {
      if (alive) setCare({ records: records ?? [], breedings: breedings ?? [], sows: sows ?? [] })
    })
    return () => {
      alive = false
    }
  }, [care, editMode])
  const nextBreeding = care ? nextBreedingAfter(care.breedings, breeding) : null
  const overlapError =
    dateChanged && nextBreeding && farrowingDate >= nextBreeding
      ? t('editNextBreeding', { date: formatDisplayDate(nextBreeding, language) })
      : // Her litter was weaned: the farrowing came before it (said up front).
        dateChanged && breeding.weanedOn && farrowingDate >= breeding.weanedOn
        ? t('farrowBeforeWeaning', { date: formatDisplayDate(breeding.weanedOn, language) })
        : null

  // The calendar only offers allowed days: Day 105–125 after breeding, not
  // in the future, before her weaning and her next breeding.
  const today = getTodayString()
  const dayBefore = (d: string) => expectedFarrowingDate(d, -1)
  const latest = [
    today,
    expectedFarrowingDate(breeding.breedingDate, 125),
    ...(editMode && breeding.weanedOn ? [dayBefore(breeding.weanedOn)] : []),
    ...(nextBreeding ? [dayBefore(nextBreeding)] : []),
  ].sort()[0]
  const earliest = expectedFarrowingDate(breeding.breedingDate, 105)
  const limitsFit = earliest <= latest

  // Farrowed: is this really her? Other sows due within 3 days of this date.
  const dueAround = editMode
    ? []
    : (care?.breedings ?? []).filter(
        (b) =>
          b.id !== breeding.id &&
          !b.completed &&
          b.pregnancyStatus === 'confirmed' &&
          Math.abs(daysBetweenDates(b.expectedFarrowingDate, farrowingDate)) <= 3,
      )
  const [askConfirmSave, setAskConfirmSave] = useState(false)
  // Is this really her? What to look at on the pig, the farm's own way.
  const sow = care?.sows.find((s) => s.id === breeding.sowId) ?? null
  const idCard = idCheckCardOf(sow)
  const idSmall = [
    idCard.looks,
    breeding.breed ?? '',
    sow?.pen?.trim() ? t('idCheckPen', { pen: sow.pen.trim() }) : '',
  ].filter(Boolean).join(' · ')
  // Her day on the farrowing date, against her due day: early or late → ask.
  const dueDay = breeding.gestationDays || 114
  const farrowDay = farrowingDate ? daysBetweenDates(breeding.breedingDate, farrowingDate) : dueDay
  const daysOff = farrowDay - dueDay
  const offWarn =
    daysOff < -3
      ? t('farrowEarlyWarn', { day: farrowDay, n: -daysOff })
      : daysOff > 3
        ? t('farrowLateWarn', { day: farrowDay, n: daysOff })
        : null
  const preview =
    dateChanged && !dayIssue && !overlapError
      ? farrowingEditPreview({ breeding, newFarrowingDate: farrowingDate, records: care?.records ?? [], today: getTodayString() })
      : null
  const [askSave, setAskSave] = useState(false)

  async function handleSubmit(event: FormEvent | null, bigLitterOk = false, editOk = false, sowOk = false) {
    event?.preventDefault()
    if (!check.passes(Object.values(problems))) return
    if (limitError || overlapError) return
    // Something to look at (amber): ask once.
    if (!editOk && farrowingPreviewWarns(preview)) {
      setAskSave(true)
      return
    }
    setAskSave(false)
    if (total > BIG_LITTER && !bigLitterOk) {
      setBigLitterAsk(true)
      return
    }
    setBigLitterAsk(false)
    if (sumMismatch) {
      toast.error(t('farrowingCountsMismatch', { total, sum }))
      return
    }
    // A new farrowing: one last look — is this the right sow?
    if (!editMode && !sowOk) {
      setAskConfirmSave(true)
      return
    }
    setAskConfirmSave(false)

    const input: FarrowingResultInput = {
      farrowingDate,
      totalBorn: total,
      bornAlive: alive,
      stillborn: still,
      mummified: mumm,
      notes: notes.trim(),
      ...(showPlan && givenIds.length > 0 ? { completeVaccinationIds: givenIds } : {}),
      ...(showPlan && givenNames.length > 0 ? { recordGivenNames: givenNames } : {}),
    }
    setSubmitting(true)
    try {
      const saved = editMode
        ? await breedingApi.updateFarrowing(breeding.id, input)
        : await breedingApi.farrow(breeding.id, input)
      if (editMode) {
        toast.success(movedToast(t, saved.moved) ?? t('farrowingRecordUpdated'))
      } else {
        // Undo: the record goes (she's still pregnant), care ticked back.
        toast.success(t('farrowingResultSavedSuccess'), {
          duration: 10000,
          action: {
            label: t('undoAction'),
            onClick: () =>
              void breedingApi
                .deleteFarrowing(saved.id, { outcome: 'still-pregnant' })
                .then((back) => {
                  toast.success(t('farrowUndone', { sow: back.sowNumber }))
                  onUndone?.(back)
                })
                .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding'))),
          },
        })
      }
      if (showPlan && givenCount > 0) {
        toast.success(t('farrowingDayPlanDoneToast', { n: givenCount }))
      }
      onSaved(saved)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveFarrowingResult'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="2xl"
      title={editMode ? t('editFarrowingRecord') : t('farrowingResult')}
      description={`${breeding.sowNumber}${breeding.breed ? ` · ${breeding.breed}` : ''}`}
    >
      {askSave && (
        <ConfirmDialog
          icon={AlertCircle}
          tone="amber"
          testId="edit-save-anyway"
          title={t('editSaveAnywayTitle')}
          message={t('editSaveAnywayBody')}
          cancelLabel={t('cancel')}
          confirmLabel={t('saveAnyway')}
          onCancel={() => setAskSave(false)}
          onConfirm={() => void handleSubmit(null, true, true)}
        />
      )}
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        {/* Farrowed: who you're recording, big and clear. */}
        {!editMode && (
          <div data-testid="farrowing-sow-card" className="rounded-xl border border-pink-100 bg-pink-50/60 px-4 py-3">
            <p className="text-lg font-bold text-neutral-900">
              {breeding.sowNumber}
              {sow?.pen?.trim() && (
                <span className="ml-2 text-sm font-medium text-neutral-500">{t('idCheckPen', { pen: sow.pen.trim() })}</span>
              )}
            </p>
            {sow?.looks?.trim() && <p className="text-sm text-neutral-700">{sow.looks.trim()}</p>}
            <p className="text-sm text-neutral-600">
              {breeding.breed ? `${breeding.breed} · ` : ''}
              {t('farrowSowLine', {
                bred: formatDisplayDate(breeding.breedingDate, language),
                day: daysBetweenDates(breeding.breedingDate, farrowingDate || today),
                due: formatDisplayDate(breeding.expectedFarrowingDate, language),
              })}
            </p>
          </div>
        )}
        {!editMode && dueAround.length > 0 && (
          <FieldNote tone="warn" testId="farrowing-also-due">
            {t('farrowAlsoDue', { list: dueAround.map((b) => b.sowNumber).join(', ') })}
          </FieldNote>
        )}
        {lockDateToToday ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('farrowingDate')}
            </label>
            <div className="flex w-full items-center rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
              {formatDisplayDate(farrowingDate, language)}
            </div>
          </div>
        ) : (
          <DateField
            label={t('farrowingDate')}
            required
            value={farrowingDate}
            onChange={setFarrowingDate}
            minDate={limitsFit ? earliest : breeding.breedingDate}
            maxDate={limitsFit ? latest : today}
            error={check.show(problems.date)}
          />
        )}
        {overlapError && (
          <FieldNote tone="error" testId="edit-farrowing-overlap">
            {overlapError}
          </FieldNote>
        )}
        <FarrowingEditNotes preview={preview} />

        <div className="grid grid-cols-2 gap-4">
          <TextField
            label={t('totalBorn')}
            type="number"
            min={0}
            required
            value={totalBorn}
            onChange={(e) => setTotalBorn(e.target.value)}
            placeholder="0"
            error={check.show(problems.totalBorn)}
          />
          <TextField
            label={t('bornAlive')}
            type="number"
            min={0}
            required
            value={bornAlive}
            onChange={(e) => setBornAlive(e.target.value)}
            placeholder="0"
            error={check.show(problems.bornAlive)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <TextField
            label={t('stillborn')}
            type="number"
            min={0}
            required
            value={stillborn}
            onChange={(e) => setStillborn(e.target.value)}
            placeholder="0"
            error={check.show(problems.stillborn)}
          />
          <TextField
            label={t('mummified')}
            type="number"
            min={0}
            required
            value={mummified}
            onChange={(e) => setMummified(e.target.value)}
            placeholder="0"
            error={check.show(problems.mummified)}
          />
        </div>

        {/* No live piglets: nothing to give piglet care to. */}
        {bornAlive !== '' && alive === 0 && (
          <p
            data-testid="no-live-piglets-note"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {t('noLivePigletsNote')}
          </p>
        )}

        {allEntered && (
          <div
            className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
              sumMismatch
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            <AlertCircle
              className={`mt-0.5 size-4 flex-shrink-0 ${
                sumMismatch ? 'text-red-500' : 'text-emerald-500'
              }`}
            />
            <span>
              {sumMismatch
                ? t('farrowingCountsMismatch', { total, sum })
                : t('farrowingSummaryLine', { alive, still, mumm, total })}
            </span>
          </div>
        )}

        {showPlan && (
          <div data-testid="farrowing-day-plan" className="rounded-xl border border-pink-100 bg-pink-50/60 p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
              <Syringe className="size-4 text-pink-500" />
              {t('farrowingDayAskTitle')}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500">{t('farrowingDayPlanHint')}</p>
            <div className="mt-3 space-y-2">
              {farrowingDayPlan.map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-pink-100 bg-white px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={givenIds.includes(r.id)}
                    onChange={() => toggleGiven(r.id)}
                    className="size-4 accent-emerald-600"
                  />
                  <span className="text-sm font-medium text-neutral-800">{r.name}</span>
                  <span className="ml-auto text-[11px] text-neutral-400">
                    {t(CATEGORY_STYLES[r.category].labelKey)} · {t('farrowingDayPlannedTag')}
                  </span>
                </label>
              ))}
              {suggestions.map((s) => (
                <label
                  key={s.name}
                  data-testid="farrowing-day-suggested"
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-pink-100 bg-white px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={givenNames.includes(s.name)}
                    onChange={() => toggleGivenName(s.name)}
                    className="size-4 accent-emerald-600"
                  />
                  <span className="text-sm font-medium text-neutral-800">{s.name}</span>
                  <span className="ml-auto text-[11px] text-neutral-400">
                    {t(CATEGORY_STYLES[s.category].labelKey)} · {t('farrowingDaySuggestedTag')}
                  </span>
                </label>
              ))}
            </div>
            {farrowingDayPlan.length > 0 && (
              <p data-testid="farrowing-day-not-ticked" className="mt-2 text-xs text-neutral-500">
                {t('farrowingDayNotTickedNote')}
              </p>
            )}
          </div>
        )}

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('additionalObservationsPlaceholder')}
        />

        {!limitError && total > BIG_LITTER && total <= MAX_LITTER && (
          <FieldNote tone="warn" testId="big-litter-note">
            {t('bigLitterNote', { n: total })}
          </FieldNote>
        )}

        {limitError && (
          <div
            data-testid="farrowing-limit-error"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 size-4 flex-shrink-0" />
            <span>{limitError}</span>
          </div>
        )}

        {bigLitterAsk && (
          <ConfirmDialog
            icon={AlertCircle}
            tone="amber"
            testId="big-litter-check"
            title={t('bigLitterTitle', { n: total })}
            message={t('bigLitterBody')}
            cancelLabel={t('cancel')}
            confirmLabel={t('saveAnyway')}
            onCancel={() => setBigLitterAsk(false)}
            onConfirm={() => void handleSubmit(null, true)}
          />
        )}

        {askConfirmSave && (
          <ConfirmDialog
            icon={PiggyBank}
            tone="emerald"
            testId="farrowing-confirm-sow"
            confirmTestId="farrowing-confirm-sow-yes"
            title={t('farrowConfirmTitle', { sow: breeding.sowNumber })}
            message={t('farrowConfirmBody', {
              date: formatDisplayDate(farrowingDate, language),
              total,
              alive,
            })}
            cancelLabel={t('cancel')}
            confirmLabel={offWarn ? t('saveAnyway') : t('saveFarrowingResult')}
            onCancel={() => setAskConfirmSave(false)}
            onConfirm={() => void handleSubmit(null, true, true, true)}
          >
            {/* What to look at on the pig, big: her tag / notches / name (and looks). */}
            <div data-testid="farrowing-id-check" className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-left">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">{t(idCard.head)}</p>
              {idCard.big && <p className="text-xl font-bold leading-tight text-neutral-900">{idCard.big}</p>}
              {idSmall && <p className="text-xs text-neutral-600">{idSmall}</p>}
            </div>
            {/* Her day count on the farrowing date, with the usual window around due. */}
            <div data-testid="farrowing-day-bar" className="mt-3 text-left">
              <div className="flex justify-between text-xs text-neutral-600">
                <span>
                  {t('farrowDayBred', { date: formatDisplayDate(breeding.breedingDate, language), day: farrowDay })}
                </span>
                <span>{t('farrowDayDue', { date: formatDisplayDate(breeding.expectedFarrowingDate, language) })}</span>
              </div>
              <div className="relative mt-1.5 h-1.5 rounded-full bg-neutral-100">
                <span
                  aria-hidden="true"
                  className="absolute -inset-y-0.5 rounded bg-emerald-600/20"
                  style={{ left: `${((dueDay - 3) / (dueDay + 11)) * 100}%`, width: `${(6 / (dueDay + 11)) * 100}%` }}
                />
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 rounded-full ${offWarn ? 'bg-amber-500' : 'bg-emerald-600'}`}
                  style={{ width: `${Math.min(100, Math.max(0, (farrowDay / (dueDay + 11)) * 100))}%` }}
                />
              </div>
            </div>
            {offWarn && (
              <p data-testid="farrowing-day-warn" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm text-amber-800">
                {offWarn}
              </p>
            )}
            {dueAround.length > 0 && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-left text-xs text-amber-800">
                {t('farrowAlsoDue', { list: dueAround.map((b) => b.sowNumber).join(', ') })}
              </p>
            )}
          </ConfirmDialog>
        )}

        <ModalFooter>
          <StillNeeded
            items={[
              ...(totalBorn === '' ? [t('totalBorn')] : []),
              ...(bornAlive === '' ? [t('bornAlive')] : []),
              ...(stillborn === '' ? [t('stillborn')] : []),
              ...(mummified === '' ? [t('mummified')] : []),
            ]}
            tried={check.tried}
          />
          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={submitting}
            disabled={Boolean(limitError) || Boolean(overlapError) || sumMismatch}
          >
            {editMode ? t('updateFarrowingRecord') : t('saveFarrowingResult')}
          </Button>
          {/* Calm grey link: no red until you're inside the window. */}
          {editMode && onRemove && (
            <p className="text-center text-xs">
              <button
                type="button"
                data-testid="remove-farrowing-link"
                onClick={onRemove}
                disabled={submitting}
                className="font-medium text-neutral-600 underline underline-offset-2 hover:text-neutral-800"
              >
                {t('fixFarrowingLink')}
              </button>
            </p>
          )}
        </ModalFooter>
      </form>
    </Modal>
  )
}
