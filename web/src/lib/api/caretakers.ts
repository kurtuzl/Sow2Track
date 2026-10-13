import type { Caretaker } from '../types'
import { apiRequest } from './client'

/**
 * Caretaker data access (Owner-only).
 *
 * Talks to the real backend `/api/caretakers` endpoints, mirroring the
 * pattern in `lib/api/tasks.ts`. Every request carries the Firebase ID token
 * as a Bearer header via `apiRequest`, farm-scoped through the existing
 * `X-Farm-Id` header convention (`setActiveFarmId`).
 */

export interface CaretakerApi {
  list(): Promise<Caretaker[]>
  invite(email: string): Promise<Caretaker>
  resend(id: string): Promise<Caretaker>
  /** Care Planning switch (Caretaker Details → Responsibilities). */
  setCarePermission(id: string, canManageCare: boolean): Promise<Caretaker>
  setPregnancyPermission(id: string, canDecidePregnancy: boolean): Promise<Caretaker>
  remove(id: string): Promise<void>
  /** Owner declines a pending leave request — the caretaker stays active.
   *  Approving a request is deliberately not a separate call: it reuses
   *  `remove` above (`DELETE /api/caretakers/:id`), the same as the backend. */
  declineLeaveRequest(id: string): Promise<Caretaker>
}

export const caretakerApi: CaretakerApi = {
  async list() {
    const res = await apiRequest<{ caretakers: Caretaker[] }>('/api/caretakers')
    return res.caretakers
  },
  async invite(email) {
    const res = await apiRequest<{ caretaker: Caretaker }>('/api/caretakers', {
      method: 'POST',
      body: { email },
    })
    return res.caretaker
  },
  async setCarePermission(id, canManageCare) {
    const res = await apiRequest<{ caretaker: Caretaker }>(`/api/caretakers/${id}/care-permission`, {
      method: 'PATCH',
      body: { canManageCare },
    })
    return res.caretaker
  },
  async setPregnancyPermission(id, canDecidePregnancy) {
    const res = await apiRequest<{ caretaker: Caretaker }>(`/api/caretakers/${id}/pregnancy-permission`, {
      method: 'PATCH',
      body: { canDecidePregnancy },
    })
    return res.caretaker
  },
  async resend(id) {
    const res = await apiRequest<{ caretaker: Caretaker }>(`/api/caretakers/${id}/resend`, {
      method: 'POST',
    })
    return res.caretaker
  },
  async remove(id) {
    await apiRequest<null>(`/api/caretakers/${id}`, { method: 'DELETE' })
  },
  async declineLeaveRequest(id) {
    const res = await apiRequest<{ caretaker: Caretaker }>(
      `/api/caretakers/${id}/leave/decline`,
      { method: 'POST' },
    )
    return res.caretaker
  },
}
