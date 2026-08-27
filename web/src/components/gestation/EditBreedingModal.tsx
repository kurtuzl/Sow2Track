import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDate } from '../../lib/dates'
import {
  DEFAULT_GESTATION_DAYS,
  GESTATION_DAY_OPTIONS,
  expectedFarrowingDate,
} from '../../lib/gestation'
import type { Breeding } from '../../lib/types'

const SELECT_CLASS =
  'block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

interface EditBreedingModalProps {
  breeding: Breeding
  onClose: () => void
  onUpdated: (breeding: Breeding) => void
}

export function EditBreedingModal({
  breeding,
  onClose,
  onUpdated,
}: EditBreedingModalProps) {
  const gestationSelectId = useId()
  const [breedingDate, setBreedingDate] = useState(breeding.breedingDate)
  const [gestationDays, setGestationDays] = useState(breeding.gestationDays)
  const [boarId, setBoarId] = useState(breeding.boarId)
  const [notes, setNotes] = useState(breeding.notes)
  const [submitting, setSubmitting] = useState(false)

  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, gestationDays)
      : breeding.expectedFarrowingDate

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!boarId.trim()) {
      toast.error('Boar ID is required.')
      return
    }

    setSubmitting(true)
    try {
      const updated = await breedingApi.update(breeding.id, {
        breedingDate,
        gestationDays,
        boarId,
        notes,
      })
      toast.success('Breeding updated.')
      onUpdated(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not update the breeding.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit Breeding">
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">
            Sow
          </span>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            {breeding.sowNumber} - {breeding.breed || 'Unknown breed'}
          </div>
        </div>

        <DateField
          label="Breeding Date"
          required
          value={breedingDate}
          onChange={setBreedingDate}
        />

        <div>
          <label
            htmlFor={gestationSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Gestation Days
          </label>
          <select
            id={gestationSelectId}
            value={gestationDays}
            onChange={(e) => setGestationDays(Number(e.target.value))}
            className={SELECT_CLASS}
          >
            {GESTATION_DAY_OPTIONS.map((day) => (
              <option key={day} value={day}>
                {day} days{day === DEFAULT_GESTATION_DAYS ? ' (default)' : ''}
              </option>
            ))}
          </select>
        </div>

        <TextField
          label="Boar ID"
          required
          value={boarId}
          onChange={(e) => setBoarId(e.target.value)}
          placeholder="BOAR-001"
        />

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional information..."
        />

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Expected farrowing date:{' '}
          <span className="font-semibold">{formatDate(efdPreview)}</span>
          <span className="text-emerald-600"> ({gestationDays} days after breeding)</span>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          Update Breeding
        </Button>
      </form>
    </Modal>
  )
}
