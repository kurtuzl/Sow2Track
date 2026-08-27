import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Plus,
  XCircle,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { BreedingFormModal } from '../../components/gestation/BreedingFormModal'
import { breedingApi } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { formatDate } from '../../lib/dates'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import type { Breeding, Sow } from '../../lib/types'

function cycleBadge(breeding: Breeding): { label: string; cls: string } {
  if (breeding.completed) return { label: 'Completed', cls: 'bg-neutral-100 text-neutral-600' }
  if (breeding.pregnancyStatus === 'pending')
    return { label: 'Pending Confirmation', cls: 'bg-amber-50 text-amber-700' }
  if (breeding.pregnancyStatus === 'unsuccessful')
    return { label: 'Unsuccessful', cls: 'bg-red-50 text-red-700' }
  return { label: 'In Gestation', cls: 'bg-emerald-50 text-emerald-700' }
}

export function SowDetailsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const [sow, setSow] = useState<Sow | null>(null)
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [createOpen, setCreateOpen] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const [sowData, breedingList] = await Promise.all([
        sowApi.get(id),
        breedingApi.list(),
      ])
      setSow(sowData)
      setBreedings(
        breedingList
          .filter((b) => b.sowId === id)
          .sort(
            (a, b) =>
              new Date(b.breedingDate).getTime() -
              new Date(a.breedingDate).getTime(),
          ),
      )
      setStatus('ready')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not load this sow.',
      )
      setStatus('error')
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  const activeBreeding = useMemo(
    () => breedings.find((b) => !b.completed),
    [breedings],
  )
  const derivedStatus =
    activeBreeding?.pregnancyStatus === 'confirmed' ? 'In Gestation' : 'Open'
  const totalFarrowings = breedings.filter((b) => b.completed).length

  function handleCreated(breeding: Breeding) {
    setBreedings((prev) =>
      [breeding, ...prev].sort(
        (a, b) =>
          new Date(b.breedingDate).getTime() - new Date(a.breedingDate).getTime(),
      ),
    )
    setCreateOpen(false)
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-full items-center justify-center bg-neutral-50">
        <span
          aria-hidden="true"
          className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
        />
      </div>
    )
  }

  if (status === 'error' || !sow) {
    return (
      <div className="min-h-full bg-neutral-50 px-8 py-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>Back</span>
        </button>
        <p className="text-neutral-500">{errorMessage || 'Sow not found.'}</p>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>Back</span>
        </button>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-neutral-900">{sow.tagId}</h1>
            <p className="mt-1 text-neutral-600">{sow.breed || '—'}</p>
          </div>
          {!activeBreeding && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Record Breeding
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-6 px-8 py-6">
        {/* Sow Information */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">Sow Information</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 text-sm text-neutral-500">Registration Date</div>
              <div className="font-medium text-neutral-900">
                {formatDate(sow.createdAt)}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">Weight</div>
              <div className="font-medium text-neutral-900">
                {sow.weight ? `${sow.weight} kg` : '—'}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">Status</div>
              <div className="font-medium text-neutral-900">{derivedStatus}</div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">Total Farrowings</div>
              <div className="font-medium text-neutral-900">{totalFarrowings}</div>
            </div>
          </div>
          {sow.notes && (
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <div className="mb-1 text-sm text-neutral-500">Notes</div>
              <div className="text-neutral-900">{sow.notes}</div>
            </div>
          )}
        </div>

        {/* Reproductive History */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">Reproductive History</h2>
          {breedings.length === 0 ? (
            <p className="text-sm text-neutral-500">No reproductive history recorded</p>
          ) : (
            <div className="space-y-3">
              {breedings.map((breeding, idx) => {
                const cycleNumber = breedings.length - idx
                const badge = cycleBadge(breeding)
                const isActive = !breeding.completed
                const day = gestationDay(breeding.breedingDate)
                const progress = gestationProgress(day, breeding.gestationDays)

                return (
                  <div
                    key={breeding.id}
                    className={`rounded-xl border p-4 ${
                      isActive
                        ? 'border-neutral-200 bg-white'
                        : 'border-neutral-100 bg-neutral-50/60'
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-neutral-700">
                        Cycle #{cycleNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-xs text-neutral-500">Breeding Date</div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDate(breeding.breedingDate)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-neutral-500">
                          Expected Farrowing
                        </div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDate(breeding.expectedFarrowingDate)}
                        </div>
                      </div>
                    </div>

                    {isActive && breeding.pregnancyStatus === 'confirmed' && (
                      <div className="mb-3">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-xs text-neutral-600">
                            Day {day} of {breeding.gestationDays}
                          </span>
                          <span className="text-xs font-semibold text-emerald-600">
                            {progress}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                          <div
                            className="h-full bg-emerald-600 transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {breeding.breedingAttempts.length > 1 && (
                      <div className="mb-3 rounded-xl border border-neutral-100 bg-neutral-50 p-3">
                        <div className="mb-2 text-xs font-semibold text-neutral-600">
                          Breeding Attempts
                        </div>
                        <div className="space-y-1.5">
                          {breeding.breedingAttempts.map((attempt, i) => (
                            <div key={i} className="flex items-center gap-2 text-xs">
                              {attempt.result === 'confirmed' ? (
                                <CheckCircle2 className="size-3.5 flex-shrink-0 text-emerald-600" />
                              ) : attempt.result === 'unsuccessful' ? (
                                <XCircle className="size-3.5 flex-shrink-0 text-red-500" />
                              ) : (
                                <Clock className="size-3.5 flex-shrink-0 text-amber-500" />
                              )}
                              <span className="text-neutral-700">
                                Attempt {i + 1}: {formatDate(attempt.date)}
                                {attempt.boarId ? ` — ${attempt.boarId}` : ''}
                              </span>
                              <span
                                className={`ml-auto font-medium capitalize ${
                                  attempt.result === 'confirmed'
                                    ? 'text-emerald-600'
                                    : attempt.result === 'unsuccessful'
                                      ? 'text-red-500'
                                      : 'text-amber-600'
                                }`}
                              >
                                {attempt.result}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {breeding.notes && (
                      <div className="border-t border-neutral-100 pt-2">
                        <div className="mb-0.5 text-xs text-neutral-500">Notes</div>
                        <div className="text-sm text-neutral-800">{breeding.notes}</div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <BreedingFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        availableSows={sow ? [sow] : []}
        onCreated={handleCreated}
      />
    </div>
  )
}
