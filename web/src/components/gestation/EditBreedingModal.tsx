import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate, lastFarrowingOf } from '../../lib/gestation'
import { FieldError, FieldNote } from '../ui/FormNotes'
import { REQUIRED_MARK, selectClass } from '../../lib/formStyles'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, VaccinationRecord } from '../../lib/types'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import type { OpenHeatTask, PregnancyCheck } from '../../lib/pregnancyCheck'
import { breedingEditPreview, breedingPreviewWarns } from '../../lib/editConsequences'
import { BreedingEditNotes } from './EditConsequences'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { AlertCircle } from 'lucide-react'
import { movedToast } from './movedToast'

interface EditBreedingModalProps {
  breeding: Breeding
  /** All of the owner's boars — the picker lists non-archived ones plus the
   *  breeding's current boar (even if since archived). */
  boars: Boar[]
  onClose: () => void
  onUpdated: (breeding: Breeding) => void
  /** Every breeding (incl. farrowed) — to say up front when a new date falls
   *  on or before her last farrowing. */
  breedings?: Breeding[]
}

export function EditBreedingModal({
  breeding,
  boars,
  breedings = [],
  onClose,
  onUpdated,
}: EditBreedingModalProps) {
  const { t, language } = useLanguage()
  const boarSelectId = useId()
  const [breedingDate, setBreedingDate] = useState(breeding.breedingDate)
  const attempts = breeding.breedingAttempts
  const previousAttemptDate = attempts.length > 1 ? attempts[attempts.length - 2].date : undefined
  const today = getTodayString()
  const latestBreedingDate =
    breeding.farrowingDate && breeding.farrowingDate < today ? breeding.farrowingDate : today
  const [boarId, setBoarId] = useState(breeding.boarId)
  // Saved with no boar: red under it until one is picked.
  const [boarError, setBoarError] = useState('')
  const [notes, setNotes] = useState(breeding.notes)
  const [submitting, setSubmitting] = useState(false)

  // Early warning: an active breeding can't be dated on or before her last
  // farrowing (an unchanged date is left alone, so old records still save).
  const otherLastFarrowing = breeding.completed
    ? null
    : lastFarrowingOf(breedings.filter((b) => b.id !== breeding.id), breeding.sowId)
  const canBreedFrom = otherLastFarrowing ? expectedFarrowingDate(otherLastFarrowing, 1) : null
  const dateTooEarly = Boolean(
    canBreedFrom && breedingDate && breedingDate !== breeding.breedingDate && breedingDate < canBreedFrom,
  )

  // Gestation Days is fixed — not user-editable here. A breeding keeps
  // whatever value it already has (almost always the 114-day standard);
  // editing never changes it.
  const gestationDays = breeding.gestationDays

  // Non-archived boars, plus the current boar if it isn't already in that set.
  const boarOptions = useMemo(() => {
    const options = boars.filter((b) => !b.archived)
    const current = boars.find((b) => b.id === breeding.boarId)
    if (current && current.archived) options.push(current)
    return options
  }, [boars, breeding.boarId])

  // A legacy free-text boarId that matches no boar record — keep it selectable so
  // an unrelated edit doesn't blank it.
  const unknownBoar =
    breeding.boarId && !boars.some((b) => b.id === breeding.boarId)
      ? breeding.boarId
      : ''

  // What a corrected date changes — said before saving.
  const [care, setCare] = useState<{
    records: VaccinationRecord[]
    checks: PregnancyCheck[]
    openTasks: OpenHeatTask[]
    healthDates: string[]
  } | null>(null)
  const dateChanged = Boolean(breedingDate) && breedingDate !== breeding.breedingDate
  useEffect(() => {
    if (!dateChanged || care) return
    let alive = true
    Promise.all([
      Promise.resolve().then(() => vaccinationRecordApi.list()).catch(() => []),
      Promise.resolve().then(() => pregnancyCheckApi.overview()).catch(() => ({ checks: [], openTasks: [] })),
      Promise.resolve().then(() => healthAssessmentApi.list()).catch(() => []),
    ]).then(([records, overview, assessments]) => {
      if (alive)
        setCare({
          records: records ?? [],
          checks: overview?.checks ?? [],
          openTasks: overview?.openTasks ?? [],
          healthDates: (assessments ?? []).filter((a) => a.breedingId === breeding.id).map((a) => a.assessmentDate),
        })
    })
    return () => {
      alive = false
    }
  }, [dateChanged, care, breeding.id])
  const preview =
    dateChanged && !dateTooEarly
      ? breedingEditPreview({
          breeding,
          newBreedingDate: breedingDate,
          records: care?.records ?? [],
          checks: care?.checks ?? [],
          openHeatTasks: care?.openTasks ?? [],
          healthCheckDates: care?.healthDates ?? [],
          today,
        })
      : null
  const [askSave, setAskSave] = useState(false)

  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, gestationDays)
      : breeding.expectedFarrowingDate

  async function handleSubmit(event: FormEvent | null, confirmed = false) {
    event?.preventDefault()
    if (!boarId) {
      setBoarError(t('selectBoarError'))
      return
    }
    // Something to look at (amber): ask once.
    if (!confirmed && breedingPreviewWarns(preview)) {
      setAskSave(true)
      return
    }
    setAskSave(false)

    setSubmitting(true)
    try {
      const updated = await breedingApi.update(breeding.id, {
        breedingDate,
        gestationDays,
        boarId,
        notes,
      })
      toast.success(movedToast(t, updated.moved) ?? t('breedingUpdatedMessage'))
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateBreeding'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editBreedingTitle')}>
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
          onConfirm={() => void handleSubmit(null, true)}
        />
      )}
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('sowLabel')}
          </span>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            {breeding.sowNumber} - {breeding.breed || t('unknownBreed')}
          </div>
        </div>

        <DateField
          label={t('breedingDate')}
          required
          value={breedingDate}
          onChange={setBreedingDate}
          minDate={
            canBreedFrom && (!previousAttemptDate || canBreedFrom > previousAttemptDate)
              ? canBreedFrom
              : previousAttemptDate
          }
          maxDate={latestBreedingDate}
        />
        {/* Why the date can't go earlier — said up front (red if it does). */}
        {otherLastFarrowing && canBreedFrom && (
          <FieldNote tone={dateTooEarly ? 'error' : 'info'} testId="edit-breeding-date-note">
            {t('canBreedFrom', {
              sow: breeding.sowNumber,
              date: formatDisplayDate(otherLastFarrowing, language),
              from: formatDisplayDate(canBreedFrom, language),
            })}
          </FieldNote>
        )}

        <BreedingEditNotes preview={preview} />

        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('gestationDaysLabel')}
          </span>
          <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
            <span className="text-sm text-neutral-700">
              {t('daysLeftShort', { n: gestationDays })}
            </span>
            {gestationDays === DEFAULT_GESTATION_DAYS && (
              <span className="text-xs text-neutral-500">{t('standard')}</span>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor={boarSelectId}
            className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}
          >
            {t('selectBoar')}
          </label>
          <select
            id={boarSelectId}
            required
            value={boarId}
            onChange={(e) => {
              setBoarId(e.target.value)
              setBoarError('')
            }}
            aria-invalid={boarError ? true : undefined}
            className={selectClass(boarError)}
          >
            <option value="">{t('chooseBoar')}</option>
            {boarOptions.map((boar) => (
              <option key={boar.id} value={boar.id}>
                {boar.boarNumber} — {boar.breed || t('unknownBreed')}
                {boar.archived ? ` ${t('archivedTag')}` : ''}
              </option>
            ))}
            {unknownBoar && (
              <option value={unknownBoar}>{unknownBoar}</option>
            )}
          </select>
          <FieldError error={boarError} />
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('expectedFarrowingDate')}{' '}
          <span className="font-semibold">{formatDisplayDate(efdPreview, language)}</span>
          <span className="text-emerald-600"> ({gestationDays} {t('daysAfterBreeding')})</span>
        </div>

        <ModalFooter>
          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={dateTooEarly || Boolean(preview?.block)}>
            {t('updateBreeding')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
