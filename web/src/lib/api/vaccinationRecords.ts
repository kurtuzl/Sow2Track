import type {
  PreviousPlan,
  PreviousPlanItem,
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
    /** pen: "Transfer to Farrowing Pen" — the pen she is in now (optional). */
    details?: { completedDate?: string; completedBy?: string; completionNotes?: string; pen?: string },
  ): Promise<VaccinationRecord>
  undo(id: string): Promise<VaccinationRecord>
  remove(id: string): Promise<void>
  /** The plans a caretaker task can be made for — one sow's, or (no sowId)
   *  the whole farm's: open, dated, the sow's current cycle, no task yet. */
  linkable(sowId?: string, taskId?: string): Promise<VaccinationRecord[]>
  /** Sows pregnant again, each with what was planned for her last farrowed cycle. */
  previousPlans(): Promise<PreviousPlan[]>
  /** Plans the ticked items from her last cycle on this pregnancy. */
  applyPreviousPlan(
    breedingId: string,
    items: PreviousPlanItem[],
  ): Promise<{ records: VaccinationRecord[]; skipped: number }>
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
  async previousPlans() {
    const res = await apiRequest<{ plans: PreviousPlan[] }>('/api/vaccination-records/previous-plans')
    return res.plans
  },
  async applyPreviousPlan(breedingId, items) {
    const res = await apiRequest<{ records: VaccinationRecord[]; skipped: number }>(
      `/api/vaccination-records/previous-plans/${breedingId}`,
      {
        method: 'POST',
        body: { items: items.map(({ type, timingKey, name }) => ({ type, timingKey, name })) },
      },
    )
    return { records: res.records, skipped: res.skipped }
  },
  async linkable(sowId, taskId) {
    const query = new URLSearchParams({ ...(sowId ? { sowId } : {}), ...(taskId ? { taskId } : {}) })
    const res = await apiRequest<{ records: VaccinationRecord[] }>(`/api/vaccination-records/linkable?${query}`)
    return res.records
  },
}
