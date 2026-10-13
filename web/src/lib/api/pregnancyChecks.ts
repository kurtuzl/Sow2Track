import type { OpenHeatTask, PregnancyCheck, PregnancyCheckInput } from '../pregnancyCheck'
import { apiRequest } from './client'

/** Heat checks / scans for breedings waiting for their pregnancy check
 *  (Owner). Recording one never changes the breeding — Confirm / Unsuccessful
 *  stay the Owner's decision. */
export interface PregnancyCheckApi {
  list(): Promise<PregnancyCheck[]>
  /** The checks plus each sow's open Heat Check task. */
  overview(): Promise<{ checks: PregnancyCheck[]; openTasks: OpenHeatTask[] }>
  record(breedingId: string, input: PregnancyCheckInput): Promise<PregnancyCheck>
  remove(id: string): Promise<void>
}

export const pregnancyCheckApi: PregnancyCheckApi = {
  async list() {
    return (await pregnancyCheckApi.overview()).checks
  },
  async overview() {
    const res = await apiRequest<{ checks: PregnancyCheck[]; openTasks?: OpenHeatTask[] }>('/api/breedings/pregnancy-checks')
    return { checks: res.checks, openTasks: res.openTasks ?? [] }
  },
  async record(breedingId, input) {
    const res = await apiRequest<{ check: PregnancyCheck }>(`/api/breedings/${breedingId}/pregnancy-checks`, {
      method: 'POST',
      body: input,
    })
    return res.check
  },
  async remove(id) {
    await apiRequest(`/api/breedings/pregnancy-checks/${id}`, { method: 'DELETE' })
  },
}
