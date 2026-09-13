import type { Farm, FarmInput, FarmUpdateInput } from '../types'
import { apiRequest } from './client'

/**
 * Multiple-farm data access. Talks to the real backend
 * (`GET/POST/PATCH /api/farms`, `PATCH /api/users/me`). Owner-only.
 */
export const farmApi = {
  /** Every farm the caller owns (active + archived) + the selected farmId.
   *  The first call bootstraps the owner's default farm and migrates existing
   *  records. */
  async list(): Promise<{ farms: Farm[]; currentFarmId: string }> {
    const res = await apiRequest<{ farms: Farm[]; currentFarmId: string }>(
      '/api/farms',
    )
    return { farms: res.farms, currentFarmId: res.currentFarmId }
  },

  async create(input: FarmInput): Promise<Farm> {
    const res = await apiRequest<{ farm: Farm }>('/api/farms', {
      method: 'POST',
      body: input,
    })
    return res.farm
  },

  async update(id: string, patch: FarmUpdateInput): Promise<Farm> {
    const res = await apiRequest<{ farm: Farm }>(`/api/farms/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.farm
  },

  /** Set the Owner's currently-selected farm. */
  async select(farmId: string): Promise<{ farmId: string }> {
    return apiRequest<{ farmId: string }>('/api/users/me', {
      method: 'PATCH',
      body: { farmId },
    })
  },

  /** Permanently delete a farm. Archiving first is NOT required. The backend
   *  only allows this when the farm has zero remaining sows/boars/breedings/
   *  tasks/health assessments — otherwise it rejects with a message to show
   *  the Owner. */
  async remove(id: string): Promise<void> {
    await apiRequest<{ success: true }>(`/api/farms/${id}`, { method: 'DELETE' })
  },
}
