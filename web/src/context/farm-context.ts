import { createContext } from 'react'
import type { Farm, FarmInput, FarmUpdateInput } from '../lib/types'

export interface FarmContextValue {
  /** Every farm the Owner owns (active + archived), newest first. */
  farms: Farm[]
  /** Active farms only — what the switcher lists. */
  activeFarms: Farm[]
  /** The currently-selected farm id (server-authoritative). */
  currentFarmId: string | null
  currentFarm: Farm | null
  status: 'loading' | 'ready' | 'error'
  error: string | null
  /** Re-load farms + selection from the backend. */
  refresh: () => Promise<void>
  /** Change the active farm; farm-scoped data re-fetches automatically. */
  switchFarm: (farmId: string) => Promise<void>
  createFarm: (input: FarmInput) => Promise<Farm>
  updateFarm: (id: string, patch: FarmUpdateInput) => Promise<void>
  archiveFarm: (id: string) => Promise<void>
  restoreFarm: (id: string) => Promise<void>
  /** Permanently delete an empty farm — archiving first is not required.
   *  Rejects (with a message to show the Owner) if the farm still has
   *  records. */
  deleteFarm: (id: string) => Promise<void>
}

export const FarmContext = createContext<FarmContextValue | null>(null)
