import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  Building2,
  Check,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import { useFarm } from '../../hooks/useFarm'
import { AddFarmModal } from '../../components/farms/AddFarmModal'
import { EditFarmModal } from '../../components/farms/EditFarmModal'
import type { Farm } from '../../lib/types'

// Minimal Settings page — only the "Farm Management" section from the Figma
// Make Settings screen. (Account / preferences / support are out of scope for
// the Multiple Farms feature.)
export function SettingsPage() {
  const [searchParams] = useSearchParams()
  const { farms, currentFarmId, switchFarm, archiveFarm, restoreFarm } = useFarm()

  const [showAdd, setShowAdd] = useState(() => searchParams.get('tab') === 'farms')
  const [editing, setEditing] = useState<Farm | null>(null)
  const [archivingId, setArchivingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSwitch(id: string) {
    try {
      await switchFarm(id)
      toast.success('Farm switched.')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not switch farms.',
      )
    }
  }

  async function handleArchive() {
    if (!archivingId) return
    setBusy(true)
    try {
      await archiveFarm(archivingId)
      toast.success('Farm archived')
      setArchivingId(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not archive the farm.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleRestore(id: string) {
    try {
      await restoreFarm(id)
      toast.success('Farm restored')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not restore the farm.',
      )
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="px-8 py-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-neutral-900">Settings</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage your account and app preferences
          </p>
        </div>

        <div className="max-w-xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Farm Management
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 transition-colors hover:text-emerald-700"
            >
              <Plus className="size-3.5" />
              Add Farm
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm">
            {farms.length === 0 ? (
              <div className="p-6 text-center text-sm text-neutral-400">
                No farms yet.
              </div>
            ) : (
              farms.map((farm, idx) => (
                <div
                  key={farm.id}
                  className={`flex items-center gap-3 p-4 ${
                    idx !== farms.length - 1 ? 'border-b border-neutral-100' : ''
                  } ${farm.status === 'archived' ? 'opacity-50' : ''}`}
                >
                  <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
                    <Building2 className="size-5 text-emerald-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-neutral-900">
                        {farm.name}
                      </span>
                      {farm.id === currentFarmId && (
                        <span className="flex flex-shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Check className="size-2.5" /> Active
                        </span>
                      )}
                      {farm.status === 'archived' && (
                        <span className="flex-shrink-0 rounded-full border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-400">
                          Archived
                        </span>
                      )}
                    </div>
                    {farm.location && (
                      <div className="mt-0.5 flex items-center gap-1">
                        <MapPin className="size-3 text-neutral-400" />
                        <span className="truncate text-xs text-neutral-500">
                          {farm.location}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1">
                    {farm.status === 'active' && farm.id !== currentFarmId && (
                      <button
                        type="button"
                        onClick={() => void handleSwitch(farm.id)}
                        className="rounded-lg border border-emerald-300 px-2.5 py-1.5 text-xs font-medium text-emerald-600 transition-colors hover:bg-emerald-50"
                      >
                        Switch
                      </button>
                    )}
                    {farm.status === 'archived' && (
                      <button
                        type="button"
                        onClick={() => void handleRestore(farm.id)}
                        title="Restore farm"
                        className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
                      >
                        <RotateCcw className="size-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditing(farm)}
                      title="Edit farm"
                      className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                    >
                      <Pencil className="size-4" />
                    </button>
                    {farm.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => setArchivingId(farm.id)}
                        title="Archive farm"
                        className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-amber-50 hover:text-amber-600"
                      >
                        <Archive className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showAdd && <AddFarmModal onClose={() => setShowAdd(false)} />}
      {editing && (
        <EditFarmModal farm={editing} onClose={() => setEditing(null)} />
      )}

      {archivingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100">
                <AlertCircle className="size-5 text-amber-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  Archive this farm?
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  The farm will be archived and hidden from the farm switcher. Its
                  data is preserved and can be restored later.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setArchivingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleArchive}
                disabled={busy}
                className="flex-1 rounded-xl bg-amber-600 py-3 font-semibold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Archive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
