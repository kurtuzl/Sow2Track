import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../hooks/useAuth'
import { farmApi } from '../lib/api/farms'
import { setActiveFarmId } from '../lib/api/client'
import { ApiError } from '../lib/api/client'
import type { Farm, FarmInput, FarmUpdateInput } from '../lib/types'
import { FarmContext, type FarmContextValue } from './farm-context'

// Per-account hint so the very first requests after a reload already carry a
// farm header. The backend remains authoritative (users/{uid}.farmId).
const hintKey = (uid: string) => `sow2track_farm_${uid}`

export function FarmProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid ?? null

  const [farms, setFarms] = useState<Farm[]>([])
  const [currentFarmId, setCurrentFarmId] = useState<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const loadedForUid = useRef<string | null>(null)

  const applyCurrent = useCallback((farmId: string | null, forUid: string | null) => {
    setCurrentFarmId(farmId)
    setActiveFarmId(farmId)
    if (forUid && farmId) {
      try {
        localStorage.setItem(hintKey(forUid), farmId)
      } catch {
        /* private mode / storage disabled — the server value still applies */
      }
    }
  }, [])

  const load = useCallback(async () => {
    if (!uid) return
    setStatus((s) => (s === 'ready' ? s : 'loading'))
    try {
      const { farms: list, currentFarmId: selected } = await farmApi.list()
      setFarms(list)
      applyCurrent(selected, uid)
      setError(null)
      setStatus('ready')
      loadedForUid.current = uid
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your farms.',
      )
      setStatus('error')
    }
  }, [uid, applyCurrent])

  // FarmProvider only mounts inside <ProtectedRoute>, so a user is always
  // present. Load once per signed-in account; seed the request header from the
  // stored hint first so requests fired before the list resolves are already
  // farm-scoped. Clear the header when the provider unmounts (sign-out).
  useEffect(() => {
    if (!uid || loadedForUid.current === uid) return
    try {
      const hint = localStorage.getItem(hintKey(uid))
      if (hint) setActiveFarmId(hint)
    } catch {
      /* ignore */
    }
    void load()
  }, [uid, load])

  useEffect(() => {
    return () => setActiveFarmId(null)
  }, [])

  const switchFarm = useCallback(
    async (farmId: string) => {
      if (!uid || farmId === currentFarmId) return
      const previous = currentFarmId
      applyCurrent(farmId, uid) // optimistic — data pages re-fetch immediately
      try {
        await farmApi.select(farmId)
      } catch (err) {
        applyCurrent(previous, uid) // revert on failure
        throw err
      }
    },
    [uid, currentFarmId, applyCurrent],
  )

  const createFarm = useCallback(
    async (input: FarmInput) => {
      const farm = await farmApi.create(input)
      await load()
      return farm
    },
    [load],
  )

  const updateFarm = useCallback(
    async (id: string, patch: FarmUpdateInput) => {
      await farmApi.update(id, patch)
      await load()
    },
    [load],
  )

  const archiveFarm = useCallback(
    async (id: string) => {
      await farmApi.update(id, { status: 'archived' })
      await load()
    },
    [load],
  )

  const restoreFarm = useCallback(
    async (id: string) => {
      await farmApi.update(id, { status: 'active' })
      await load()
    },
    [load],
  )

  const deleteFarm = useCallback(
    async (id: string) => {
      await farmApi.remove(id)
      await load()
    },
    [load],
  )

  const value = useMemo<FarmContextValue>(() => {
    const activeFarms = farms.filter((f) => f.status === 'active')
    return {
      farms,
      activeFarms,
      currentFarmId,
      currentFarm: farms.find((f) => f.id === currentFarmId) ?? null,
      status,
      error,
      refresh: load,
      switchFarm,
      createFarm,
      updateFarm,
      archiveFarm,
      restoreFarm,
      deleteFarm,
    }
  }, [
    farms,
    currentFarmId,
    status,
    error,
    load,
    switchFarm,
    createFarm,
    updateFarm,
    archiveFarm,
    restoreFarm,
    deleteFarm,
  ])

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>
}
