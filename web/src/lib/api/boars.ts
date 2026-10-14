import type { Boar, BoarRegistrationInput, BoarUpdateInput } from '../types'
import { apiRequest } from './client'

/**
 * Boar Management data access. Talks to the real backend
 * (`GET/POST/PATCH/DELETE /api/boars`, Owner-protected). Every request carries
 * the Firebase ID token as a Bearer header via `apiRequest`.
 */
export const boarApi = {
  async list(): Promise<Boar[]> {
    const res = await apiRequest<{ boars: Boar[] }>('/api/boars')
    return res.boars
  },
  async get(id: string): Promise<Boar> {
    const res = await apiRequest<{ boar: Boar }>(`/api/boars/${id}`)
    return res.boar
  },
  async create(input: BoarRegistrationInput): Promise<Boar> {
    const res = await apiRequest<{ boar: Boar }>('/api/boars', {
      method: 'POST',
      body: input,
    })
    return res.boar
  },
  async update(id: string, input: BoarUpdateInput): Promise<Boar> {
    const res = await apiRequest<{ boar: Boar }>(`/api/boars/${id}`, {
      method: 'PATCH',
      body: input,
    })
    return res.boar
  },
  /** `withRecords`: he was used in breedings and the Owner typed the code —
   *  those breedings stay on the sows and keep his number. */
  async remove(id: string, options?: { withRecords?: boolean }): Promise<void> {
    const query = options?.withRecords ? '?withRecords=true' : ''
    await apiRequest<null>(`/api/boars/${id}${query}`, { method: 'DELETE' })
  },
}
