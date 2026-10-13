import type {
  AssessmentRecheck,
  AssessmentRecheckInput,
  AssessmentRecheckState,
  HealthAssessmentHistoryEntry,
  HealthAssessment,
  HealthAssessmentInput,
  HealthAssessmentInputV2,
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
  /** One assessment's photos (lists send only the count). */
  photos(id: string): Promise<string[]>
  list(): Promise<HealthAssessment[]>
  create(input: HealthAssessmentInput | HealthAssessmentInputV2): Promise<HealthAssessment>
  update(
    id: string,
    patch: HealthAssessmentUpdateInput,
  ): Promise<HealthAssessment>
  remove(id: string): Promise<void>
  /** Condition History for one gestation cycle — includes undone
   *  assessments (flagged), each with its task and audit trail. */
  history(breedingId: string): Promise<HealthAssessmentHistoryEntry[]>
  /** A never-bred sow's (Open-stage) assessments — they have no cycle. */
  historyForSow(sowId: string): Promise<HealthAssessmentHistoryEntry[]>
  /** Schedule recheck: the sow's open Health Assessment task, or whether
   *  this assessment can schedule one. */
  recheck(id: string): Promise<AssessmentRecheckState>
  /** Creates the follow-up Health Assessment task for her caretaker. */
  scheduleRecheck(id: string, input: AssessmentRecheckInput): Promise<AssessmentRecheck>
}

export const healthAssessmentApi: HealthAssessmentApi = {
  async photos(id) {
    const res = await apiRequest<{ photos: string[] }>(`/api/health-assessments/${id}/photos`)
    return res.photos ?? []
  },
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
  async historyForSow(sowId) {
    const res = await apiRequest<{ history: HealthAssessmentHistoryEntry[] }>(
      `/api/health-assessments/history?sowId=${encodeURIComponent(sowId)}`,
    )
    return res.history
  },
  async recheck(id) {
    const res = await apiRequest<AssessmentRecheckState>(
      `/api/health-assessments/${id}/recheck`,
    )
    return {
      recheck: res.recheck,
      canSchedule: res.canSchedule,
      reason: res.reason,
      lastDay: res.lastDay,
      today: res.today,
      caretakerName: res.caretakerName ?? null,
      canAssignToMe: res.canAssignToMe ?? false,
    }
  },
  async scheduleRecheck(id, input) {
    const res = await apiRequest<{ recheck: AssessmentRecheck }>(
      `/api/health-assessments/${id}/recheck`,
      { method: 'POST', body: input },
    )
    return res.recheck
  },
}
