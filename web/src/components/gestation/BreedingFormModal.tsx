import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDate, getTodayString } from '../../lib/dates'
import {
  DEFAULT_GESTATION_DAYS,
  GESTATION_DAY_OPTIONS,
  expectedFarrowingDate,
} from '../../lib/gestation'
import type { Breeding, Sow } from '../../lib/types'

const SELECT_CLASS =
  'block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

interface BreedingFormModalProps {
  open: boolean
  onClose: () => void
  /** Sows with no active breeding — the only ones that can start a new cycle. */
  availableSows: Sow[]
  onCreated: (breeding: Breeding) => void
}

export function BreedingFormModal({
  open,
  onClose,
  availableSows,
  onCreated,
}: BreedingFormModalProps) {
  const sowSelectId = useId()
  const gestationSelectId = useId()

  const [sowId, setSowId] = useState('')
  const [breedingDate, setBreedingDate] = useState(getTodayString())
  const [gestationDays, setGestationDays] = useState(DEFAULT_GESTATION_DAYS)
  const [boarId, setBoarId] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const noSows = availableSows.length === 0
  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, gestationDays)
      : ''

  function reset() {
    setSowId('')
    setBreedingDate(getTodayString())
    setGestationDays(DEFAULT_GESTATION_DAYS)
    setBoarId('')
    setNotes('')
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const sow = availableSows.find((s) => s.id === sowId)
    if (!sow) {
      toast.error('Select a sow.')
      return
    }
    if (!boarId.trim()) {
      toast.error('Boar ID is required.')
      return
    }

    setSubmitting(true)
    try {
      const breeding = await breedingApi.create({
        sowId: sow.id,
        sowNumber: sow.tagId,
        breed: sow.breed,
        breedingDate,
        gestationDays,
        boarId,
        notes,
      })
      toast.success('Breeding recorded — confirm pregnancy when ready.')
      onCreated(breeding)
      reset()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not record the breeding.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Create Breeding">
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <div>
          <label
            htmlFor={sowSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Select Sow
          </label>
          {noSows ? (
            <div className="rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
              No sows available. All sows currently have an active breeding.
            </div>
          ) : (
            <select
              id={sowSelectId}
              required
              value={sowId}
              onChange={(e) => setSowId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Choose a sow</option>
              {availableSows.map((sow) => (
                <option key={sow.id} value={sow.id}>
                  {sow.tagId} - {sow.breed || 'Unknown breed'}
                </option>
              ))}
            </select>
          )}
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

        {efdPreview && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Expected farrowing date:{' '}
            <span className="font-semibold">{formatDate(efdPreview)}</span>
            <span className="text-emerald-600">
              {' '}
              ({gestationDays} days after breeding)
            </span>
          </div>
        )}

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          disabled={noSows}
        >
          Create Breeding
        </Button>
      </form>
    </Modal>
  )
}
