import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { boarApi } from '../../lib/api/boars'
import type { Boar } from '../../lib/types'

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
  const breedId = useId()
  const [boarNumber, setBoarNumber] = useState(boar.boarNumber)
  const isKnownBreed = PREDEFINED_BREEDS.includes(boar.breed)
  const [breed, setBreed] = useState(isKnownBreed ? boar.breed : OTHER_BREED)
  const [otherBreedText, setOtherBreedText] = useState(isKnownBreed ? '' : boar.breed)
  const [weight, setWeight] = useState(boar.weight)
  const [notes, setNotes] = useState(boar.notes)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!boarNumber.trim()) {
      toast.error('Boar ID is required.')
      return
    }
    if (weight !== '' && Number(weight) <= 0) {
      toast.error('Weight must be a positive number.')
      return
    }

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    const finalBreed = breed === OTHER_BREED ? otherBreedText.trim() : breed
    if (breed === OTHER_BREED && !finalBreed) {
      toast.error('Please enter the breed.')
      return
    }

    setSubmitting(true)
    try {
      const updated = await boarApi.update(boar.id, {
        boarNumber,
        breed: finalBreed,
        weight,
        notes,
      })
      toast.success('Boar updated successfully')
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not update the boar.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit Boar">
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <TextField
          label="Boar ID"
          required
          value={boarNumber}
          onChange={(e) => setBoarNumber(e.target.value)}
          placeholder="BR-001"
        />

        <div>
          <label
            htmlFor={breedId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Breed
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
            label="Other Breed"
            required
            value={otherBreedText}
            onChange={(e) => setOtherBreedText(e.target.value)}
            placeholder="e.g. Duroc × Landrace"
          />
        )}

        <TextField
          label={
            <>
              Weight (kg){' '}
              <span className="font-normal text-neutral-500">(Optional)</span>
            </>
          }
          type="number"
          step="0.1"
          min="0.1"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="200"
        />

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional information..."
        />

        <Button type="submit" loading={submitting} fullWidth size="lg">
          Save Changes
        </Button>
      </form>
    </Modal>
  )
}
