import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { breedingApi, type FarrowingResultInput } from '../../lib/api/breedings'
import { formatDate, getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding } from '../../lib/types'

interface FarrowingResultModalProps {
  breeding: Breeding
  /** Edit an already-recorded result instead of completing the gestation. */
  editMode?: boolean
  /** When recording from the Calendar's farrowing event, the farrowing date
   *  is always "today" (the event the Owner is actually completing right
   *  now) and is shown as a fixed value, not an editable date field — never
   *  combined with `editMode`, which Calendar never sets. */
  lockDateToToday?: boolean
  onClose: () => void
  onSaved: (breeding: Breeding) => void
}

// Figma Make `FarrowingResultModal`: farrowing date + litter counts with a live
// "born alive + stillborn + mummified = total born" check, then Notes.
export function FarrowingResultModal({
  breeding,
  editMode = false,
  lockDateToToday = false,
  onClose,
  onSaved,
}: FarrowingResultModalProps) {
  const { t } = useLanguage()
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
    }
    setSubmitting(true)
    try {
      const saved = editMode
        ? await breedingApi.updateFarrowing(breeding.id, input)
        : await breedingApi.farrow(breeding.id, input)
      toast.success(
        editMode ? t('farrowingRecordUpdated') : t('farrowingResultSavedSuccess'),
      )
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
              {formatDate(farrowingDate)}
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

        <TextArea
          label={`${t('notes')} (${t('optional')})`}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('additionalObservationsPlaceholder')}
        />

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {editMode ? t('updateFarrowingRecord') : t('saveFarrowingResult')}
        </Button>
      </form>
    </Modal>
  )
}
