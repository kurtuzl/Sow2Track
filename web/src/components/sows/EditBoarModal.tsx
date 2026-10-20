import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { boarApi } from '../../lib/api/boars'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar } from '../../lib/types'
import { StillNeeded } from '../ui/FormNotes'
import { useFormCheck } from '../../hooks/useFormCheck'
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
// Existing boars registered before this option list changed (e.g. a plain
// "Yorkshire" or "Large White") won't exact-match any entry here — that's
// expected, not a bug. They fall into "Other" below so the original value is
// never lost.
const PREDEFINED_BREEDS = BREEDS.slice(0, -1)

interface EditBoarModalProps {
  boar: Boar
  onClose: () => void
  onUpdated: (boar: Boar) => void
}

// Mirrors the Figma Make `EditBoarModal` — same fields as Add Boar, minus the
// Register Single/Multiple toggle. Reuses the shared <Modal> shell.
export function EditBoarModal({ boar, onClose, onUpdated }: EditBoarModalProps) {
  const { t } = useLanguage()
  const breedId = useId()
  const [boarNumber, setBoarNumber] = useState(boar.boarNumber)
  const [idType, setIdType] = useState<IdType | null>(boar.idType ?? null)
  const [looks, setLooks] = useState(boar.looks ?? '')
  const [pen, setPen] = useState(boar.pen ?? '')
  const isKnownBreed = PREDEFINED_BREEDS.includes(boar.breed)
  const [breed, setBreed] = useState(isKnownBreed ? boar.breed : OTHER_BREED)
  const [otherBreedText, setOtherBreedText] = useState(isKnownBreed ? '' : boar.breed)
  const [weight, setWeight] = useState(boar.weight)
  const takenIds = useTakenIds('boar', boar.id)
  const idTaken = Boolean(boarNumber.trim()) && takenIds.has(boarNumber.trim().toLowerCase())
  const weightBad = weight !== '' && Number(weight) <= 0
  // What needs fixing — red on its field once Save is pressed (a used ID
  // is red right away).
  const check = useFormCheck()
  const problems = {
    boarNumber: !boarNumber.trim() ? t('boarIdRequired') : idTaken && t('idAlreadyUsed', { id: boarNumber.trim() }),
    otherBreed: breed === OTHER_BREED && !otherBreedText.trim() && t('pleaseEnterBreed'),
    weight: weightBad && t('weightPositive'),
  }
  const [notes, setNotes] = useState(boar.notes)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!check.passes(Object.values(problems))) return
    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const finalBreed = breed === OTHER_BREED ? otherBreedText.trim() : breed

    setSubmitting(true)
    try {
      const updated = await boarApi.update(boar.id, {
        boarNumber,
        // Not set yet stays not set (registered before this was asked).
        ...(idType ? { idType, looks: idType === 'name' ? looks.trim() : '' } : {}),
        pen: pen.trim(),
        breed: finalBreed,
        weight,
        notes,
      })
      toast.success(t('boarUpdatedSuccess'))
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateBoar'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('editBoar')}>
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <IdentificationFields
          kind="boar"
          editing
          idType={idType}
          onIdType={setIdType}
          idValue={boarNumber}
          onIdValue={setBoarNumber}
          idError={idTaken ? t('idAlreadyUsed', { id: boarNumber.trim() }) : check.show(problems.boarNumber)}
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
            error={check.show(problems.otherBreed)}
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
          min="0.1"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="200"
          error={check.show(problems.weight)}
        />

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
              ...(boarNumber.trim() ? [] : [t('boarId')]),
              ...(breed === OTHER_BREED && !otherBreedText.trim() ? [t('otherBreed')] : []),
            ]}
            tried={check.tried}
          />
          <Button type="submit" loading={submitting} fullWidth size="lg">
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
