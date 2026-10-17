import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { sowApi } from '../../lib/api/sows'
import { useLanguage } from '../../hooks/useLanguage'
import type { Sow } from '../../lib/types'
import { StillNeeded } from '../ui/FormNotes'
import { useTakenIds } from '../../hooks/useTakenIds'
import { IdentificationFields } from './IdentificationFields'
import type { IdType } from '../../lib/identification'

// "Crossbred / Hybrid" is deliberately NOT a predefined option — a crossbred
// or hybrid animal is entered via "Other" (e.g. "Duroc × Landrace").
const OTHER_BREED = 'Other'
const BREEDS = [
  'Landrace',
  'Large White / Yorkshire',
  'Duroc',
  'Pietrain',
  'Hampshire',
  'Berkshire',
  'Philippine Native Pig',
  OTHER_BREED,
]
// Existing sows registered before this option list changed (e.g. a plain
// "Yorkshire" or "Large White") won't exact-match any entry here — that's
// expected, not a bug. They fall into "Other" below so the original value is
// never lost.
const PREDEFINED_BREEDS = BREEDS.slice(0, -1)
const MIN_GESTATION_DAYS = 105
const MAX_GESTATION_DAYS = 125
const STANDARD_GESTATION_DAYS = 114

interface EditSowModalProps {
  sow: Sow
  onClose: () => void
  onUpdated: (sow: Sow) => void
}

// Mirrors the Figma Make `EditSowModal` — same fields as Add Sow, minus the
// Register Single/Multiple toggle. Reuses the shared <Modal> shell.
export function EditSowModal({ sow, onClose, onUpdated }: EditSowModalProps) {
  const { t } = useLanguage()
  const breedId = useId()
  const previousGestationId = useId()
  const [tagId, setTagId] = useState(sow.tagId)
  const [idType, setIdType] = useState<IdType | null>(sow.idType ?? null)
  const [looks, setLooks] = useState(sow.looks ?? '')
  const [pen, setPen] = useState(sow.pen ?? '')
  const takenIds = useTakenIds('sow', sow.id)
  const isKnownBreed = PREDEFINED_BREEDS.includes(sow.breed)
  const [breed, setBreed] = useState(isKnownBreed ? sow.breed : OTHER_BREED)
  const [otherBreedText, setOtherBreedText] = useState(isKnownBreed ? '' : sow.breed)
  const [weight, setWeight] = useState(sow.weight)
  const [notes, setNotes] = useState(sow.notes)
  const [hasPreviousGestation, setHasPreviousGestation] = useState(
    sow.previousGestationDays != null,
  )
  const [previousGestationDaysText, setPreviousGestationDaysText] = useState(
    sow.previousGestationDays != null ? String(sow.previousGestationDays) : '',
  )
  const [submitting, setSubmitting] = useState(false)

  function toggleHasPreviousGestation(checked: boolean) {
    setHasPreviousGestation(checked)
    if (!checked) setPreviousGestationDaysText('')
  }

  // Typed "previous gestation days" outside 105–125 — said under the field.
  const previousGestationBad =
    hasPreviousGestation &&
    previousGestationDaysText.trim() !== '' &&
    (() => {
      const days = Number(previousGestationDaysText)
      return !Number.isInteger(days) || days < MIN_GESTATION_DAYS || days > MAX_GESTATION_DAYS
    })()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!tagId.trim()) {
      toast.error(t('sowIdRequired'))
      return
    }

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const finalBreed = breed === OTHER_BREED ? otherBreedText.trim() : breed
    if (breed === OTHER_BREED && !finalBreed) {
      toast.error(t('pleaseEnterBreed'))
      return
    }

    let previousGestationDays: number | null = null
    if (hasPreviousGestation) {
      const days = Number(previousGestationDaysText)
      if (
        !previousGestationDaysText.trim() ||
        !Number.isInteger(days) ||
        days < MIN_GESTATION_DAYS ||
        days > MAX_GESTATION_DAYS
      ) {
        toast.error(
          t('previousGestationDaysRange', {
            min: MIN_GESTATION_DAYS,
            max: MAX_GESTATION_DAYS,
          }),
        )
        return
      }
      previousGestationDays = days
    }

    setSubmitting(true)
    try {
      const updated = await sowApi.update(sow.id, {
        tagId,
        // Not set yet stays not set (registered before this was asked).
        ...(idType ? { idType, looks: idType === 'name' ? looks.trim() : '' } : {}),
        pen: pen.trim(),
        breed: finalBreed,
        weight,
        notes,
        previousGestationDays,
      })
      toast.success(t('sowUpdatedSuccess'))
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateSow'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editSow')}>
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <IdentificationFields
          kind="sow"
          editing
          idType={idType}
          onIdType={setIdType}
          idValue={tagId}
          onIdValue={setTagId}
          idError={tagId.trim() && takenIds.has(tagId.trim().toLowerCase()) ? t('idAlreadyUsed', { id: tagId.trim() }) : undefined}
          looks={looks}
          onLooks={setLooks}
          pen={pen}
          onPen={setPen}
        />

        <div>
          <label
            htmlFor={breedId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            {t('breed')}
          </label>
          <select
            id={breedId}
            required
            value={breed}
            onChange={(e) => setBreed(e.target.value)}
            className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {BREEDS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        {breed === OTHER_BREED && (
          <TextField
            label={t('otherBreed')}
            required
            value={otherBreedText}
            onChange={(e) => setOtherBreedText(e.target.value)}
            placeholder={t('enterBreedName')}
          />
        )}

        <TextField
          label={
            <>
              {t('weightKg')}{' '}
              <span className="font-normal text-neutral-500">({t('optional')})</span>
            </>
          }
          type="number"
          step="0.1"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="150"
        />

        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-neutral-700">
              {t('standardGestation')}
            </span>
            <span className="text-sm text-neutral-500">
              {t('daysLeftShort', { n: STANDARD_GESTATION_DAYS })}
            </span>
          </div>

          <label className="mt-3 flex items-center gap-2">
            <input
              type="checkbox"
              checked={hasPreviousGestation}
              onChange={(e) => toggleHasPreviousGestation(e.target.checked)}
              className="size-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span className="text-sm font-medium text-neutral-700">
              {t('hasPreviousGestation')}
            </span>
          </label>

          {hasPreviousGestation && (
            <div className="mt-3">
              <TextField
                id={previousGestationId}
                label={t('previousGestationDays')}
                type="number"
                inputMode="numeric"
                min={MIN_GESTATION_DAYS}
                max={MAX_GESTATION_DAYS}
                value={previousGestationDaysText}
                onChange={(e) => setPreviousGestationDaysText(e.target.value)}
                placeholder="116"
                error={previousGestationBad ? t('previousGestationDaysRange', { min: MIN_GESTATION_DAYS, max: MAX_GESTATION_DAYS }) : undefined}
              />
            </div>
          )}
        </div>

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('notesPlaceholder')}
        />

        <ModalFooter>
          <StillNeeded
            items={[
              ...(tagId.trim() ? [] : [t('sowIdLabel')]),
              ...(breed === OTHER_BREED && !otherBreedText.trim() ? [t('otherBreed')] : []),
              ...(hasPreviousGestation && !previousGestationDaysText.trim() ? [t('previousGestationDays')] : []),
            ]}
          />
          <Button
            type="submit"
            loading={submitting}
            fullWidth
            size="lg"
            disabled={
              !tagId.trim() ||
              takenIds.has(tagId.trim().toLowerCase()) ||
              (breed === OTHER_BREED && !otherBreedText.trim()) ||
              (hasPreviousGestation && (!previousGestationDaysText.trim() || previousGestationBad))
            }
          >
            {t('updateSow')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
