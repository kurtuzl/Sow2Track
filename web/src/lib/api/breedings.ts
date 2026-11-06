import type { LostReason, Breeding, BreedingInput, LitterEndReason, LitterEndWhy, LitterTakenTo } from '../types'
import { apiRequest } from './client'

/** How her litter ended: the day and what happened; how many weaned
 *  (weaned); why and the typed note (all died / gone early); where to,
 *  which sow and why (taken from her, archiving). */
export interface LitterEndInput {
  weanedOn: string
  reason: LitterEndReason
  weanedCount?: number | null
  takenTo?: LitterTakenTo | null
  takenSowId?: string | null
  why?: LitterEndWhy | null
  note?: string | null
  /** Out of the farrowing pen: the pen she goes back to (optional). */
  backPen?: string
}

/**
 * Gestation / breeding data access.
 *
 * Talks to the real backend `/api/breedings` endpoints (Owner-protected). Every
 * request carries the Firebase ID token as a Bearer header via `apiRequest`.
 */

/** Why the Owner marked her not pregnant. */
export type NotPregnantReason = 'heat-seen' | 'other'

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

/** Litter result captured by the Farrowing Result modal. */
export interface FarrowingResultInput {
  farrowingDate: string
  totalBorn: number
  bornAlive: number
  stillborn: number
  mummified: number
  notes: string
  /** Farrowing-day plan records given at farrowing — marked done on the
   *  farrowing date in the same save (new farrowing only). */
  completeVaccinationIds?: string[]
  /** Suggested farrowing-day care (not planned) ticked as given — recorded
   *  done on the farrowing date (new farrowing only). */
  recordGivenNames?: string[]
}

export interface BreedingApi {
  list(): Promise<Breeding[]>
  create(input: BreedingInput): Promise<Breeding>
  update(id: string, patch: BreedingUpdateInput): Promise<Breeding>
  confirm(id: string): Promise<Breeding>
  /** "Not pregnant" — with why (heat seen / other). */
  markUnsuccessful(id: string, reason?: NotPregnantReason): Promise<Breeding>
  /** Undo "Not pregnant" — back to Awaiting Check. */
  undoUnsuccessful(id: string): Promise<Breeding>
  /** Undo "Confirm Pregnant" — back to Awaiting Check; the plans it made go. */
  undoConfirm(id: string): Promise<Breeding>
  /** Undo "Pregnancy lost" — pregnant again, her plans and tasks back. */
  undoLost(id: string): Promise<Breeding>
  /** A confirmed pregnancy lost before farrowing — kept as a failed breeding. */
  markLost(id: string, input: { lostDate: string; reason: LostReason; note?: string; backPen?: string }): Promise<Breeding>
  rebreed(id: string, input: RebreedInput): Promise<Breeding>
  /** Record the farrowing result and complete the gestation. */
  farrow(id: string, input: FarrowingResultInput): Promise<Breeding>
  /** Edit an existing farrowing record (keeps the breeding completed). */
  updateFarrowing(id: string, input: FarrowingResultInput): Promise<Breeding>
  /** Her litter's weaning (also when her piglets died or were moved): she
   *  can be bred again. */
  wean(id: string, input: LitterEndInput): Promise<Breeding>
  /** Remove her litter's end (a mistake): nursing again, Weaning plan back. */
  clearWean(id: string): Promise<Breeding>
  /** Her weaned piglets were sold (`sold`), or not after all: their plans
   *  left are not needed / back. */
  setPigletsSold(id: string, sold: boolean): Promise<void>
  /** Remove the farrowing record and reopen the gestation. */
  /** Remove a farrowing record: she's still pregnant (back to In Gestation,
   *  up to Day 125), or she didn't farrow (Needs Rebreeding from lostDate). */
  deleteFarrowing(
    id: string,
    what?: { outcome: 'still-pregnant' } | { outcome: 'not-farrowed'; lostDate: string },
  ): Promise<Breeding>
  /** Hand this pregnancy's farrowing to the sow's caretaker, or take it back (null). */
  setFarrowingHandler(id: string, caretakerId: string | null): Promise<Breeding>
  /** `withRecords`: "Delete this cycle" — the Owner typed the code; it goes
   *  with its farrowing, heat checks, health checks and care. */
  remove(id: string, options?: { withRecords?: boolean }): Promise<void>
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
    const res = await apiRequest<{ breeding: Breeding; moved?: Breeding['moved'] }>(`/api/breedings/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.moved ? { ...res.breeding, moved: res.moved } : res.breeding
  },
  async confirm(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/confirm`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async markUnsuccessful(id, reason) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/unsuccessful`,
      { method: 'POST', body: reason ? { reason } : undefined },
    )
    return res.breeding
  },
  async undoUnsuccessful(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/undo-unsuccessful`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async undoConfirm(id) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/undo-confirm`, { method: 'POST' })
    return res.breeding
  },
  async undoLost(id) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/undo-lost`, { method: 'POST' })
    return res.breeding
  },
  async markLost(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/lost`, {
      method: 'POST',
      body: input,
    })
    return res.breeding
  },
  async rebreed(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/rebreed`,
      { method: 'POST', body: input },
    )
    return res.breeding
  },
  async farrow(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/farrow`,
      { method: 'POST', body: input },
    )
    return res.breeding
  },
  async updateFarrowing(id, input) {
    const res = await apiRequest<{ breeding: Breeding; moved?: Breeding['moved'] }>(`/api/breedings/${id}`, {
      method: 'PATCH',
      body: {
        farrowingDate: input.farrowingDate,
        totalBorn: input.totalBorn,
        bornAlive: input.bornAlive,
        stillborn: input.stillborn,
        mummified: input.mummified,
        farrowingNotes: input.notes,
      },
    })
    return res.breeding
  },
  async clearWean(id) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/wean`, { method: 'DELETE' })
    return res.breeding
  },
  async setPigletsSold(id, sold) {
    await apiRequest(`/api/breedings/${id}/piglets-sold`, { method: sold ? 'POST' : 'DELETE' })
  },
  async wean(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/wean`, {
      method: 'POST',
      body: input,
    })
    return res.breeding
  },
  async deleteFarrowing(id, what) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/farrow`,
      { method: 'DELETE', body: what },
    )
    return res.breeding
  },
  async setFarrowingHandler(id, caretakerId) {
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}/farrowing-handler`, {
      method: 'POST',
      body: { caretakerId },
    })
    return res.breeding
  },
  async remove(id, options) {
    const query = options?.withRecords ? '?withRecords=true' : ''
    await apiRequest<null>(`/api/breedings/${id}${query}`, { method: 'DELETE' })
  },
}
