import { useCallback, useEffect, useMemo, useState } from 'react'
import { PiggyBank, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { BreedingFormModal } from '../../components/gestation/BreedingFormModal'
import { EditBreedingModal } from '../../components/gestation/EditBreedingModal'
import { GestationCard } from '../../components/gestation/GestationCard'
import { PendingBreedingCard } from '../../components/gestation/PendingBreedingCard'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { breedingApi, type RebreedInput } from '../../lib/api/breedings'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { daysUntilFarrowing } from '../../lib/gestation'
import type { Boar, Breeding, Sow } from '../../lib/types'

export function GestationPage() {
  const [sows, setSows] = useState<Sow[]>([])
  const [boars, setBoars] = useState<Boar[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Breeding | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [sowList, boarList, breedingList] = await Promise.all([
        sowApi.list(),
        boarApi.list(),
        breedingApi.list(),
      ])
      setSows(sowList)
      setBoars(boarList)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not load gestation data.',
      )
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  const activeBreedings = useMemo(
    () => breedings.filter((b) => !b.completed),
    [breedings],
  )
  const pending = useMemo(
    () =>
      activeBreedings.filter(
        (b) =>
          b.pregnancyStatus === 'pending' || b.pregnancyStatus === 'unsuccessful',
      ),
    [activeBreedings],
  )
  const confirmed = useMemo(
    () => activeBreedings.filter((b) => b.pregnancyStatus === 'confirmed'),
    [activeBreedings],
  )

  const counts = useMemo(() => {
    let near = 0
    let overdue = 0
    for (const b of confirmed) {
      const d = daysUntilFarrowing(b.expectedFarrowingDate)
      if (d < 0) overdue++
      else if (d <= 7) near++
    }
    return { inGestation: confirmed.length, near, overdue }
  }, [confirmed])

  const availableSows = useMemo(
    () =>
      sows.filter(
        (s) =>
          !s.archived && !activeBreedings.some((b) => b.sowId === s.id),
      ),
    [sows, activeBreedings],
  )

  const availableBoars = useMemo(
    () => boars.filter((b) => !b.archived),
    [boars],
  )

  function retry() {
    setStatus('loading')
    void loadData()
  }

  function handleCreated(breeding: Breeding) {
    setBreedings((prev) => [breeding, ...prev])
    setCreateOpen(false)
  }

  function handleUpdated(breeding: Breeding) {
    setBreedings((prev) => prev.map((b) => (b.id === breeding.id ? breeding : b)))
    setEditing(null)
  }

  function handleFarrowed(updated: Breeding) {
    // The farrowing result is saved on the same breeding record. Once completed,
    // it drops out of `activeBreedings` → the sow leaves "Sows in Gestation" and
    // the counts update. The result is viewed in Sow Details → Reproductive
    // History, so there is no "Farrowed" section here.
    setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
    setFarrowingFor(null)
    // Recording a farrowing recalculates the sow's previousGestationDays on the
    // backend — refresh sows so Create/Edit Breeding's Gestation Days dropdown
    // picks up the new value instead of the stale one from initial page load.
    // Best-effort: the farrowing itself already succeeded, so a refresh failure
    // here shouldn't surface as an error to the user.
    void sowApi.list().then(setSows).catch(() => {})
  }

  async function runAction(
    id: string,
    fn: () => Promise<Breeding>,
    successMessage: string,
  ) {
    setBusyId(id)
    try {
      const updated = await fn()
      setBreedings((prev) => prev.map((b) => (b.id === id ? updated : b)))
      toast.success(successMessage)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not update the breeding.',
      )
    } finally {
      setBusyId(null)
    }
  }

  function handleConfirm(id: string) {
    void runAction(
      id,
      () => breedingApi.confirm(id),
      'Pregnancy confirmed — gestation tracking started.',
    )
  }

  function handleUnsuccessful(id: string) {
    void runAction(
      id,
      () => breedingApi.markUnsuccessful(id),
      'Breeding marked as unsuccessful.',
    )
  }

  function handleRebreed(id: string, input: RebreedInput) {
    void runAction(
      id,
      () => breedingApi.rebreed(id, input),
      'Rebreeding recorded — confirm pregnancy when ready.',
    )
  }

  async function handleDelete() {
    if (!deletingId) return
    const id = deletingId
    setBusyId(id)
    try {
      await breedingApi.remove(id)
      setBreedings((prev) => prev.filter((b) => b.id !== id))
      toast.success('Breeding record deleted.')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not delete the breeding.',
      )
    } finally {
      setBusyId(null)
      setDeletingId(null)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">Sow in Gestation</h1>
            <p className="mt-1 text-sm text-neutral-500">
              Monitor active pregnancies and upcoming farrowings
            </p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New Breeding
          </Button>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <div className="text-2xl font-bold text-emerald-700">
              {counts.inGestation}
            </div>
            <div className="mt-1 text-sm text-emerald-600">In Gestation</div>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
            <div className="text-2xl font-bold text-amber-700">{counts.near}</div>
            <div className="mt-1 text-sm text-amber-600">Near Farrowing</div>
          </div>
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4">
            <div className="text-2xl font-bold text-red-700">{counts.overdue}</div>
            <div className="mt-1 text-sm text-red-600">Overdue</div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="space-y-6 px-8 py-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            Loading gestation records…
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {pending.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-semibold text-neutral-900">
                  Awaiting Confirmation
                </h2>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {pending.map((breeding) => (
                    <PendingBreedingCard
                      key={breeding.id}
                      breeding={breeding}
                      busy={busyId === breeding.id}
                      onConfirm={() => handleConfirm(breeding.id)}
                      onUnsuccessful={() => handleUnsuccessful(breeding.id)}
                      onRebreed={(input) => handleRebreed(breeding.id, input)}
                      onEdit={() => setEditing(breeding)}
                      onDelete={() => setDeletingId(breeding.id)}
                      availableBoars={availableBoars}
                    />
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-3 text-lg font-semibold text-neutral-900">
                Sows in Gestation
              </h2>
              {confirmed.length === 0 ? (
                <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center shadow-sm">
                  <PiggyBank className="mx-auto mb-3 size-12 text-neutral-300" />
                  <p className="font-semibold text-neutral-900">No Active Gestations</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    Record a breeding to start tracking a gestation.
                  </p>
                  <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
                    <Plus className="size-4" />
                    New Breeding
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {confirmed.map((breeding) => (
                    <GestationCard
                      key={breeding.id}
                      breeding={breeding}
                      onEdit={() => setEditing(breeding)}
                      onDelete={() => setDeletingId(breeding.id)}
                      onFarrowed={() => setFarrowingFor(breeding)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <BreedingFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        availableSows={availableSows}
        availableBoars={availableBoars}
        onCreated={handleCreated}
      />

      {editing && (
        <EditBreedingModal
          breeding={editing}
          boars={boars}
          sows={sows}
          onClose={() => setEditing(null)}
          onUpdated={handleUpdated}
        />
      )}

      {farrowingFor && (
        <FarrowingResultModal
          breeding={farrowingFor}
          onClose={() => setFarrowingFor(null)}
          onSaved={handleFarrowed}
        />
      )}

      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="mb-1 font-semibold text-neutral-900">
              Delete this breeding record?
            </h3>
            <p className="text-sm leading-relaxed text-neutral-500">
              This breeding record and its gestation tracking will be permanently
              removed.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busyId === deletingId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
