import { useState, type FormEvent } from 'react'
import { AlertCircle, Syringe } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi, type FarrowingResultInput } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { BIG_LITTER, MAX_LITTER, farrowingDayIssue } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding, VaccinationRecord } from '../../lib/types'
import { CATEGORY_STYLES } from '../sowCondition/vaccination/categoryStyles'
import { FieldNote, StillNeeded } from '../ui/FormNotes'

interface FarrowingResultModalProps {
  breeding: Breeding
  /** Edit an already-recorded result instead of completing the gestation. */
  editMode?: boolean
  /** When recording from the Calendar's farrowing event, the farrowing date
   *  is always "today" (the event the Owner is actually completing right
   *  now) and is shown as a fixed value, not an editable date field — never
   *  combined with `editMode`, which Calendar never sets. */
  lockDateToToday?: boolean
  /** This cycle's open Farrowing Day plan (e.g. Antibiotic Injection). When
   *  there is one, a checklist lets the user tick what was given at
   *  farrowing — those are marked done on the farrowing date. Nothing is
   *  shown when nothing was planned. */
  farrowingDayPlan?: VaccinationRecord[]
  onClose: () => void
  onSaved: (breeding: Breeding) => void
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
  const showPlan = !editMode && farrowingDayPlan.length > 0

  function toggleGiven(id: string) {
    setGivenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const total = parseInt(totalBorn, 10) || 0
  const alive = parseInt(bornAlive, 10) || 0
  const still = parseInt(stillborn, 10) || 0
  const mumm = parseInt(mummified, 10) || 0
  const allEntered =
    totalBorn !== '' && bornAlive !== '' && stillborn !== '' && mummified !== ''
  const sum = alive + still + mumm
  const sumMismatch = allEntered && sum !== total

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

  async function handleSubmit(event: FormEvent | null, bigLitterOk = false) {
    event?.preventDefault()
    if (limitError) return
    if (total > BIG_LITTER && !bigLitterOk) {
      setBigLitterAsk(true)
      return
    }
    setBigLitterAsk(false)
    if (!allEntered) {
      toast.error(t('farrowingCountsRequired'))
      return
    }
    if (sumMismatch) {
      toast.error(t('farrowingCountsMismatch', { total, sum }))
      return
    }

    const input: FarrowingResultInput = {
      farrowingDate,
      totalBorn: total,
      bornAlive: alive,
      stillborn: still,
      mummified: mumm,
      notes: notes.trim(),
      ...(showPlan && givenIds.length > 0 ? { completeVaccinationIds: givenIds } : {}),
    }
    setSubmitting(true)
    try {
      const saved = editMode
        ? await breedingApi.updateFarrowing(breeding.id, input)
        : await breedingApi.farrow(breeding.id, input)
      toast.success(
        editMode ? t('farrowingRecordUpdated') : t('farrowingResultSavedSuccess'),
      )
      if (showPlan && givenIds.length > 0) {
        toast.success(t('farrowingDayPlanDoneToast', { n: givenIds.length }))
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
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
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
            minDate={breeding.breedingDate}
            maxDate={getTodayString()}
          />
        )}

        <div className="grid grid-cols-2 gap-4">
          <TextField
            label={t('totalBorn')}
            type="number"
            min={0}
            required
            value={totalBorn}
            onChange={(e) => setTotalBorn(e.target.value)}
            placeholder="0"
          />
          <TextField
            label={t('bornAlive')}
            type="number"
            min={0}
            required
            value={bornAlive}
            onChange={(e) => setBornAlive(e.target.value)}
            placeholder="0"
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
          />
          <TextField
            label={t('mummified')}
            type="number"
            min={0}
            required
            value={mummified}
            onChange={(e) => setMummified(e.target.value)}
            placeholder="0"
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
              {t('farrowingDayPlanTitle')}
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
                  <span className="ml-auto text-[11px] text-neutral-400">{t(CATEGORY_STYLES[r.category].labelKey)}</span>
                </label>
              ))}
            </div>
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
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
            <div
              role="alertdialog"
              data-testid="big-litter-check"
              className="w-full max-w-sm rounded-2xl bg-white p-6 text-left shadow-xl"
            >
              <h3 className="mb-1 font-semibold text-neutral-900">{t('bigLitterTitle', { n: total })}</h3>
              <p className="mb-4 text-sm leading-relaxed text-neutral-500">{t('bigLitterBody')}</p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setBigLitterAsk(false)}
                  className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSubmit(null, true)}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  {t('saveAnyway')}
                </button>
              </div>
            </div>
          </div>
        )}

        <ModalFooter>
          <StillNeeded
            items={[
              ...(totalBorn === '' ? [t('totalBorn')] : []),
              ...(bornAlive === '' ? [t('bornAlive')] : []),
              ...(stillborn === '' ? [t('stillborn')] : []),
              ...(mummified === '' ? [t('mummified')] : []),
            ]}
          />
          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={submitting}
            disabled={Boolean(limitError) || !allEntered || sumMismatch}
          >
            {editMode ? t('updateFarrowingRecord') : t('saveFarrowingResult')}
          </Button>
          {editMode && onRemove && (
            <p className="text-center text-xs text-neutral-500">
              {t('removeFarrowingPrompt')}{' '}
              <button
                type="button"
                data-testid="remove-farrowing-link"
                onClick={onRemove}
                disabled={submitting}
                className="font-semibold text-red-600 hover:underline"
              >
                {t('removeFarrowingLink')}
              </button>
            </p>
          )}
        </ModalFooter>
      </form>
    </Modal>
  )
}
