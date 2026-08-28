import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { sowApi } from '../../lib/api/sows'
import type { Sow } from '../../lib/types'

const BREEDS = ['Yorkshire', 'Landrace']

interface EditSowModalProps {
  sow: Sow
  onClose: () => void
  onUpdated: (sow: Sow) => void
}

// Mirrors the Figma Make `EditSowModal` — same fields as Add Sow, minus the
// Register Single/Multiple toggle. Reuses the shared <Modal> shell.
export function EditSowModal({ sow, onClose, onUpdated }: EditSowModalProps) {
  const breedId = useId()
  const [tagId, setTagId] = useState(sow.tagId)
  const [breed, setBreed] = useState(sow.breed || 'Yorkshire')
  const [weight, setWeight] = useState(sow.weight)
  const [notes, setNotes] = useState(sow.notes)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!tagId.trim()) {
      toast.error('Sow ID is required.')
      return
    }

    setSubmitting(true)
    try {
      const updated = await sowApi.update(sow.id, { tagId, breed, weight, notes })
      toast.success('Sow updated successfully')
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not update the sow.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit Sow">
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <TextField
          label="Sow ID"
          required
          value={tagId}
          onChange={(e) => setTagId(e.target.value)}
          placeholder="SOW-001"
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

        <TextField
          label={
            <>
              Weight (kg){' '}
              <span className="font-normal text-neutral-500">(Optional)</span>
            </>
          }
          type="number"
          step="0.1"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="150"
        />

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional information..."
        />

        <Button type="submit" loading={submitting} fullWidth size="lg">
          Update Sow
        </Button>
      </form>
    </Modal>
  )
}
