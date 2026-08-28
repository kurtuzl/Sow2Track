import { useCallback, useEffect, useMemo, useState } from 'react'
import { Circle, PiggyBank, Plus, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { SowCard } from '../../components/sows/SowCard'
import { SowStatCard } from '../../components/sows/SowStatCard'
import { isUsingMockSowApi, sowApi } from '../../lib/api/sows'
import type { Sow } from '../../lib/types'
import { SowRegistrationForm } from './SowRegistrationForm'

export function SowManagementPage() {
  const [sows, setSows] = useState<Sow[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const loadSows = useCallback(async () => {
    try {
      const data = await sowApi.list()
      // Archived sows are hidden from active Sow Management (see Sow Details →
      // Archive). They keep all their records and can be restored.
      setSows(data.filter((sow) => !sow.archived))
      setStatus('ready')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not load sows.',
      )
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // Fetch the herd once on mount. loadSows only calls setState after an
    // awaited request resolves, so this does not cause cascading renders.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSows()
  }, [loadSows])

  function retry() {
    setStatus('loading')
    void loadSows()
  }

  function handleCreated(sow: Sow) {
    // Show the new sow immediately, then refresh from GET /api/sows so the list
    // reflects the server's authoritative state.
    setSows((prev) => [sow, ...prev])
    setModalOpen(false)
    void loadSows()
  }

  const counts = useMemo(() => {
    const c = { inGestation: 0, open: 0 }
    for (const sow of sows) {
      if (sow.status === 'In Gestation') c.inGestation++
      else if (sow.status === 'Open') c.open++
    }
    return c
  }, [sows])

  const filteredSows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return sows
    return sows.filter(
      (sow) =>
        sow.tagId.toLowerCase().includes(q) || sow.breed.toLowerCase().includes(q),
    )
  }, [sows, searchQuery])

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-6 pb-6 pt-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">Sow Management</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {sows.length} {sows.length === 1 ? 'sow' : 'sows'} active
            </p>
          </div>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="size-4" />
            Add Sow
          </Button>
        </div>

        {/* Statistics cards */}
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <SowStatCard
            icon={PiggyBank}
            label="In Gestation"
            value={counts.inGestation}
            caption="Active pregnancies"
            tone="emerald"
          />
          <SowStatCard
            icon={Circle}
            label="Open"
            value={counts.open}
            caption="Ready for breeding"
            tone="blue"
          />
          <SowStatCard
            icon={PiggyBank}
            label="Total Active"
            value={sows.length}
            caption="All active sows"
            tone="neutral"
            className="hidden lg:block"
          />
        </div>

        {/* Search bar */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by sow number or breed..."
            className="w-full rounded-xl border border-neutral-300 py-3 pl-12 pr-4 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {isUsingMockSowApi && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Showing sample data. The <code>/api/sows</code> backend endpoint is not
            available yet, so new registrations are kept in memory for this session
            only.
          </p>
        )}

        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            Loading sows…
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

        {status === 'ready' && sows.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-neutral-900">No sows registered yet</p>
            <p className="mt-1 text-sm text-neutral-500">
              Register your first sow to start tracking your herd.
            </p>
            <Button size="sm" className="mt-4" onClick={() => setModalOpen(true)}>
              <Plus className="size-4" />
              Add Sow
            </Button>
          </div>
        )}

        {status === 'ready' && sows.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {filteredSows.map((sow) => (
                <SowCard key={sow.id} sow={sow} />
              ))}
            </div>
            {filteredSows.length === 0 && (
              <div className="py-12 text-center">
                <p className="text-neutral-500">No sows found matching your search</p>
              </div>
            )}
          </>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Sow">
        <SowRegistrationForm onCreated={handleCreated} />
      </Modal>
    </div>
  )
}
