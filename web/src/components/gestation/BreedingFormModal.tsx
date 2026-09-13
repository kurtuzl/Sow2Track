import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi } from '../../lib/api/breedings'
import { formatDate, getTodayString } from '../../lib/dates'
import { DEFAULT_GESTATION_DAYS, expectedFarrowingDate } from '../../lib/gestation'
import type { Boar, Breeding, Sow } from '../../lib/types'

/**
 * Selectable Gestation Days for a given sow: always the 114-day standard,
 * plus that specific sow's own previously-recorded gestation length if she
 * has one. Never another sow's value.
 */
function gestationOptionsFor(sow: Sow | null): number[] {
  if (sow?.previousGestationDays == null) return [DEFAULT_GESTATION_DAYS]
  return Array.from(
    new Set([DEFAULT_GESTATION_DAYS, sow.previousGestationDays]),
  ).sort((a, b) => a - b)
}

const SELECT_CLASS =
  'block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

interface BreedingFormModalProps {
  open: boolean
  onClose: () => void
  /** Sows with no active breeding — the only ones that can start a new cycle. */
  availableSows: Sow[]
  /** Non-archived registered boars — the breeding links to the selected boar's id. */
  availableBoars: Boar[]
  onCreated: (breeding: Breeding) => void
}

export function BreedingFormModal({
  open,
  onClose,
  availableSows,
  availableBoars,
  onCreated,
}: BreedingFormModalProps) {
  const sowSelectId = useId()
  const boarSelectId = useId()
  const gestationSelectId = useId()

  const [sowId, setSowId] = useState('')
  const [breedingDate, setBreedingDate] = useState(getTodayString())
  const [gestationDays, setGestationDays] = useState(DEFAULT_GESTATION_DAYS)
  const [boarId, setBoarId] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const noSows = availableSows.length === 0
  const noBoars = availableBoars.length === 0
  const selectedSow = availableSows.find((s) => s.id === sowId) ?? null
  const gestationOptions = gestationOptionsFor(selectedSow)
  const efdPreview =
    breedingDate && /^\d{4}-\d{2}-\d{2}$/.test(breedingDate)
      ? expectedFarrowingDate(breedingDate, gestationDays)
      : ''

  // A different sow may not offer the currently-selected value (e.g. it was
  // her previous record, not this one's) — fall back to the 114-day standard
  // rather than silently keeping an option that no longer applies.
  function handleSowChange(nextSowId: string) {
    setSowId(nextSowId)
    setGestationDays(DEFAULT_GESTATION_DAYS)
  }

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
    if (!boarId) {
      toast.error('Select a boar.')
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
              onChange={(e) => handleSowChange(e.target.value)}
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
            {gestationOptions.map((day) => (
              <option key={day} value={day}>
                {day} days
                {day === DEFAULT_GESTATION_DAYS
                  ? ' (Standard)'
                  : ' (Previous Record)'}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={boarSelectId}
            className="mb-1.5 block text-sm font-medium text-neutral-700"
          >
            Select Boar
          </label>
          {noBoars ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              No boars registered. Go to{' '}
              <span className="font-semibold">
                Sow &amp; Boar Management → Boars
              </span>{' '}
              to register a boar first.
            </div>
          ) : (
            <select
              id={boarSelectId}
              required
              value={boarId}
              onChange={(e) => setBoarId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Choose a boar</option>
              {availableBoars.map((boar) => (
                <option key={boar.id} value={boar.id}>
                  {boar.boarNumber} — {boar.breed || 'Unknown breed'}
                  {boar.weight ? ` (${boar.weight} kg)` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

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
          disabled={noSows || noBoars}
        >
          Create Breeding
        </Button>
      </form>
    </Modal>
  )
}
