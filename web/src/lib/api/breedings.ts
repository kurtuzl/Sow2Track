import type { Breeding, BreedingInput } from '../types'
import { apiRequest } from './client'

/**
 * Gestation / breeding data access.
 *
 * Talks to the real backend `/api/breedings` endpoints (Owner-protected). Every
 * request carries the Firebase ID token as a Bearer header via `apiRequest`.
 */

export interface BreedingUpdateInput {
  breedingDate?: string
  gestationDays?: number
  boarId?: string
  notes?: string
}

export interface RebreedInput {
  breedingDate: string
  boarId?: string
}

export interface BreedingApi {
  list(): Promise<Breeding[]>
  create(input: BreedingInput): Promise<Breeding>
  update(id: string, patch: BreedingUpdateInput): Promise<Breeding>
  confirm(id: string): Promise<Breeding>
  markUnsuccessful(id: string): Promise<Breeding>
  rebreed(id: string, input: RebreedInput): Promise<Breeding>
  remove(id: string): Promise<void>
}

export const breedingApi: BreedingApi = {
  async list() {
    const res = await apiRequest<{ breedings: Breeding[] }>('/api/breedings')
    return res.breedings
  },
  async create(input) {
    const res = await apiRequest<{ breeding: Breeding }>('/api/breedings', {
      method: 'POST',
      body: input,
    })
    return res.breeding
  },
  async update(id, patch) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.breeding
  },
  async confirm(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/confirm`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async markUnsuccessful(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/unsuccessful`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async rebreed(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/rebreed`,
      { method: 'POST', body: input },
    )
    return res.breeding
  },
  async remove(id) {
    await apiRequest<null>(`/api/breedings/${id}`, { method: 'DELETE' })
  },
}
