import type {
  VaccinationRecord,
  VaccinationRecordInput,
  VaccinationRecordUpdateInput,
} from '../types'
import { apiRequest } from './client'

/**
 * Vaccination & Medication data access.
 *
 * Talks to the real backend `/api/vaccination-records` endpoints
 * (Owner-protected — the Web app is the Owner Portal; the `/mine`
 * Caretaker-self-service routes from Phase 1 are for Mobile, not used here).
 * Every request carries the Firebase ID token as a Bearer header via
 * `apiRequest`, mirroring `lib/api/healthAssessments.ts`.
 */

export interface VaccinationRecordApi {
  list(): Promise<VaccinationRecord[]>
  create(input: VaccinationRecordInput): Promise<VaccinationRecord>
  update(id: string, patch: VaccinationRecordUpdateInput): Promise<VaccinationRecord>
  complete(
    id: string,
    details?: { completedDate?: string; completedBy?: string; completionNotes?: string },
  ): Promise<VaccinationRecord>
  undo(id: string): Promise<VaccinationRecord>
  remove(id: string): Promise<void>
  /** The plans a caretaker task can be made for — one sow's, or (no sowId)
   *  the whole farm's: open, dated, the sow's current cycle, no task yet. */
  linkable(sowId?: string, taskId?: string): Promise<VaccinationRecord[]>
}

export const vaccinationRecordApi: VaccinationRecordApi = {
  async list() {
    const res = await apiRequest<{ records: VaccinationRecord[] }>('/api/vaccination-records')
    return res.records
  },
  async create(input) {
    const res = await apiRequest<{ record: VaccinationRecord }>('/api/vaccination-records', {
      method: 'POST',
      body: input,
    })
    return res.record
  },
  async update(id, patch) {
    const res = await apiRequest<{ record: VaccinationRecord }>(`/api/vaccination-records/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.record
  },
  async complete(id, details) {
    const res = await apiRequest<{ record: VaccinationRecord }>(
      `/api/vaccination-records/${id}/complete`,
      { method: 'POST', body: details },
    )
    return res.record
  },
  async undo(id) {
    const res = await apiRequest<{ record: VaccinationRecord }>(
      `/api/vaccination-records/${id}/undo`,
      { method: 'POST' },
    )
    return res.record
  },
  async remove(id) {
    await apiRequest<null>(`/api/vaccination-records/${id}`, { method: 'DELETE' })
  },
  async linkable(sowId, taskId) {
    const query = new URLSearchParams({ ...(sowId ? { sowId } : {}), ...(taskId ? { taskId } : {}) })
    const res = await apiRequest<{ records: VaccinationRecord[] }>(`/api/vaccination-records/linkable?${query}`)
    return res.records
  },
}
