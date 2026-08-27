import { useState } from 'react'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Pencil,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { TextField } from '../ui/TextField'
import { DateField } from '../ui/DateField'
import { formatDate, getTodayString } from '../../lib/dates'
import type { Breeding } from '../../lib/types'
import type { RebreedInput } from '../../lib/api/breedings'

interface PendingBreedingCardProps {
  breeding: Breeding
  busy: boolean
  onConfirm: () => void
  onUnsuccessful: () => void
  onRebreed: (input: RebreedInput) => void
  onEdit: () => void
  onDelete: () => void
}

// "Awaiting Confirmation" card from the Figma Make "Sow in Gestation" page:
// pending pregnancy → Confirm / Unsuccessful; unsuccessful → inline Rebreed.
export function PendingBreedingCard({
  breeding,
  busy,
  onConfirm,
  onUnsuccessful,
  onRebreed,
  onEdit,
  onDelete,
}: PendingBreedingCardProps) {
  const isUnsuccessful = breeding.pregnancyStatus === 'unsuccessful'
  const attempts = breeding.breedingAttempts.length

  const [rebreeding, setRebreeding] = useState(false)
  const [rebreedDate, setRebreedDate] = useState(getTodayString())
  const [rebreedBoar, setRebreedBoar] = useState('')

  function submitRebreed() {
    if (!rebreedDate) return
    onRebreed({ breedingDate: rebreedDate, boarId: rebreedBoar.trim() || undefined })
    setRebreeding(false)
    setRebreedDate(getTodayString())
    setRebreedBoar('')
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
        isUnsuccessful ? 'border-red-200' : 'border-amber-200'
      }`}
    >
      {/* Status banner */}
      <div
        className={`flex items-center gap-2 px-4 py-2 ${
          isUnsuccessful ? 'bg-red-50' : 'bg-amber-50'
        }`}
      >
        {isUnsuccessful ? (
          <XCircle className="size-4 flex-shrink-0 text-red-600" />
        ) : (
          <AlertCircle className="size-4 flex-shrink-0 text-amber-600" />
        )}
        <span
          className={`text-xs font-semibold ${
            isUnsuccessful ? 'text-red-700' : 'text-amber-700'
          }`}
        >
          {isUnsuccessful ? 'Breeding Unsuccessful' : 'Pending Pregnancy Confirmation'}
        </span>
        {attempts > 1 && (
          <span className="ml-auto text-xs text-neutral-500">Attempt {attempts}</span>
        )}
      </div>

      {/* Sow info */}
      <div className="px-4 pb-2 pt-3">
        <div className="flex items-start justify-between">
          <div className="min-w-0">
            <h3 className="font-semibold text-neutral-900">{breeding.sowNumber}</h3>
            <p className="text-sm text-neutral-600">{breeding.breed || '—'}</p>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit breeding"
              className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
            >
              <Pencil className="size-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete breeding"
              className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>

        <div className="mt-2 space-y-1">
          <div className="flex items-center gap-2 text-sm text-neutral-600">
            <Calendar className="size-4" />
            <span>Bred on: {formatDate(breeding.breedingDate)}</span>
          </div>
          {breeding.boarId && (
            <div className="text-sm text-neutral-500">Boar: {breeding.boarId}</div>
          )}
        </div>
      </div>

      {/* Rebreed form */}
      {isUnsuccessful && rebreeding && (
        <div className="border-t border-neutral-100 bg-neutral-50 px-4 pb-3 pt-3">
          <p className="mb-3 text-sm font-medium text-neutral-700">
            Enter new breeding details
          </p>
          <div className="space-y-3">
            <DateField
              label="New Breeding Date"
              required
              value={rebreedDate}
              onChange={setRebreedDate}
            />
            <TextField
              label="Boar ID (optional)"
              value={rebreedBoar}
              onChange={(e) => setRebreedBoar(e.target.value)}
              placeholder={breeding.boarId || 'Same as before'}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={submitRebreed}
                disabled={busy}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300"
              >
                Confirm Rebreed
              </button>
              <button
                type="button"
                onClick={() => setRebreeding(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      {!rebreeding && (
        <div className="flex gap-2 px-4 pb-4 pt-2">
          {isUnsuccessful ? (
            <button
              type="button"
              onClick={() => setRebreeding(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <RefreshCw className="size-4" />
              Rebreed Sow
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300"
              >
                <CheckCircle2 className="size-4" />
                Confirm Pregnant
              </button>
              <button
                type="button"
                onClick={onUnsuccessful}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <XCircle className="size-4" />
                Unsuccessful
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
