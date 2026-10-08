import type {
  HealthAssessmentHistoryEntry,
  HealthAssessment,
  HealthAssessmentInput,
  HealthAssessmentUpdateInput,
} from '../types'
import { apiRequest } from './client'

/**
 * Health-assessment data access.
 *
 * Talks to the real backend `/api/health-assessments` endpoints
 * (Owner-protected). Every request carries the Firebase ID token as a Bearer
 * header via `apiRequest`, mirroring `lib/api/tasks.ts`.
 */

export interface HealthAssessmentApi {
  list(): Promise<HealthAssessment[]>
  create(input: HealthAssessmentInput): Promise<HealthAssessment>
  update(
    id: string,
    patch: HealthAssessmentUpdateInput,
  ): Promise<HealthAssessment>
  remove(id: string): Promise<void>
  /** Condition History for one gestation cycle — includes undone
   *  assessments (flagged), each with its task and audit trail. */
  history(breedingId: string): Promise<HealthAssessmentHistoryEntry[]>
}

export const healthAssessmentApi: HealthAssessmentApi = {
  async list() {
    const res = await apiRequest<{ assessments: HealthAssessment[] }>(
      '/api/health-assessments',
    )
    return res.assessments
  },
  async create(input) {
    const res = await apiRequest<{ assessment: HealthAssessment }>(
      '/api/health-assessments',
      { method: 'POST', body: input },
    )
    return res.assessment
  },
  async update(id, patch) {
    const res = await apiRequest<{ assessment: HealthAssessment }>(
      `/api/health-assessments/${id}`,
      { method: 'PATCH', body: patch },
    )
    return res.assessment
  },
  async remove(id) {
    await apiRequest<null>(`/api/health-assessments/${id}`, { method: 'DELETE' })
  },
  async history(breedingId) {
    const res = await apiRequest<{ history: HealthAssessmentHistoryEntry[] }>(
      `/api/health-assessments/history?breedingId=${encodeURIComponent(breedingId)}`,
    )
    return res.history
  },
}
