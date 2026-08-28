import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi, type FarrowingResultInput } from '../../lib/api/breedings'
import { getTodayString } from '../../lib/dates'
import type { Breeding } from '../../lib/types'

interface FarrowingResultModalProps {
  breeding: Breeding
  /** Edit an already-recorded result instead of completing the gestation. */
  editMode?: boolean
  onClose: () => void
  onSaved: (breeding: Breeding) => void
}

// Figma Make `FarrowingResultModal`: farrowing date + litter counts with a live
// "born alive + stillborn + mummified = total born" check, then Notes.
export function FarrowingResultModal({
  breeding,
  editMode = false,
  onClose,
  onSaved,
}: FarrowingResultModalProps) {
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

  const total = parseInt(totalBorn, 10) || 0
  const alive = parseInt(bornAlive, 10) || 0
  const still = parseInt(stillborn, 10) || 0
  const mumm = parseInt(mummified, 10) || 0
  const allEntered =
    totalBorn !== '' && bornAlive !== '' && stillborn !== '' && mummified !== ''
  const sum = alive + still + mumm
  const sumMismatch = allEntered && sum !== total

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!allEntered) {
      toast.error('Enter Total Born, Born Alive, Stillborn and Mummified.')
      return
    }
    if (sumMismatch) {
      toast.error(
        `Total Born (${total}) must equal Born Alive + Stillborn + Mummified (${sum}).`,
      )
      return
    }

    const input: FarrowingResultInput = {
      farrowingDate,
      totalBorn: total,
      bornAlive: alive,
      stillborn: still,
      mummified: mumm,
      notes: notes.trim(),
    }
    setSubmitting(true)
    try {
      const saved = editMode
        ? await breedingApi.updateFarrowing(breeding.id, input)
        : await breedingApi.farrow(breeding.id, input)
      toast.success(
        editMode
          ? 'Farrowing record updated.'
          : 'Farrowing result saved successfully.',
      )
      onSaved(saved)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Could not save the farrowing result.',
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
      title={editMode ? 'Edit Farrowing Record' : 'Farrowing Result'}
      description={`${breeding.sowNumber}${breeding.breed ? ` · ${breeding.breed}` : ''}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
        <DateField
          label="Farrowing Date"
          required
          value={farrowingDate}
          onChange={setFarrowingDate}
        />

        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Total Born"
            type="number"
            min={0}
            required
            value={totalBorn}
            onChange={(e) => setTotalBorn(e.target.value)}
            placeholder="0"
          />
          <TextField
            label="Born Alive"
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
            label="Stillborn"
            type="number"
            min={0}
            required
            value={stillborn}
            onChange={(e) => setStillborn(e.target.value)}
            placeholder="0"
          />
          <TextField
            label="Mummified"
            type="number"
            min={0}
            required
            value={mummified}
            onChange={(e) => setMummified(e.target.value)}
            placeholder="0"
          />
        </div>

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
                ? `Total Born (${total}) must equal Born Alive + Stillborn + Mummified (${sum}).`
                : `${alive} alive + ${still} stillborn + ${mumm} mummified = ${total} total`}
            </span>
          </div>
        )}

        <TextArea
          label="Notes (Optional)"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional observations..."
        />

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {editMode ? 'Update Farrowing Record' : 'Save Farrowing Result'}
        </Button>
      </form>
    </Modal>
  )
}
