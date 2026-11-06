import type { Sow, SowRegistrationInput, SowUpdateInput } from '../types'
import { apiRequest } from './client'

/**
 * Sow Management data access.
 *
 * Talks to the real backend (`GET/POST /api/sows`) when
 * VITE_USE_MOCK_SOW_API="false" (see web/.env). Otherwise it falls back to an
 * in-memory mock for offline UI work — no component changes required. The mock
 * deliberately avoids localStorage so it never becomes a de facto persistence
 * layer.
 */
const USE_MOCK = (import.meta.env.VITE_USE_MOCK_SOW_API ?? 'true') !== 'false'

export interface SowApi {
  list(): Promise<Sow[]>
  get(id: string): Promise<Sow>
  create(input: SowRegistrationInput): Promise<Sow>
  /** Edit fields and/or archive/restore (`archived: true|false`). */
  update(id: string, input: SowUpdateInput): Promise<Sow>
  /** `withRecords`: the Owner saw the warning and typed the code — she
   *  goes with all her records. */
  remove(id: string, options?: { withRecords?: boolean }): Promise<void>
  /** What deleting her with all her records would erase (for the warning). */
  deleteImpact(id: string): Promise<SowDeleteImpact>
}

export interface SowDeleteImpact {
  breedings: number
  farrowings: number
  healthChecks: number
  careRecords: number
  heatChecks: number
  openTasks: number
}

function toSow(input: SowRegistrationInput, id: string): Sow {
  return {
    id,
    tagId: input.tagId.trim(),
    idType: input.idType ?? null,
    looks: input.looks?.trim() ?? '',
    pen: input.pen?.trim() ?? '',
    breed: input.breed.trim(),
    weight: input.weight.trim(),
    // New registrations always start as "Open" — gestation tracking is a later slice.
    status: 'Open',
    notes: input.notes.trim(),
    previousGestationDays: input.previousGestationDays ?? null,
    createdAt: new Date().toISOString(),
  }
}

const realSowApi: SowApi = {
  async list() {
    const res = await apiRequest<{ sows: Sow[] }>('/api/sows')
    return res.sows
  },
  async get(id) {
    const res = await apiRequest<{ sow: Sow }>(`/api/sows/${id}`)
    return res.sow
  },
  async create(input) {
    const res = await apiRequest<{ sow: Sow }>('/api/sows', {
      method: 'POST',
      body: input,
    })
    return res.sow
  },
  async update(id, input) {
    const res = await apiRequest<{ sow: Sow }>(`/api/sows/${id}`, {
      method: 'PATCH',
      body: input,
    })
    return res.sow
  },
  async remove(id, options) {
    const query = options?.withRecords ? '?withRecords=true' : ''
    await apiRequest<null>(`/api/sows/${id}${query}`, { method: 'DELETE' })
  },
  async deleteImpact(id) {
    const res = await apiRequest<{ impact: SowDeleteImpact }>(`/api/sows/${id}/delete-impact`)
    return res.impact
  },
}

function createMockSowApi(): SowApi {
  const store: Sow[] = [
    {
      id: 'mock-1',
      tagId: 'SOW-001',
      breed: 'Yorkshire',
      weight: '220',
      status: 'In Gestation',
      notes: 'Calm temperament. First gilt selected for the herd.',
      previousGestationDays: null,
      createdAt: '2024-01-10T02:00:00.000Z',
    },
    {
      id: 'mock-2',
      tagId: 'SOW-002',
      breed: 'Landrace',
      weight: '195',
      status: 'Open',
      notes: '',
      previousGestationDays: 116,
      createdAt: '2024-02-05T02:00:00.000Z',
    },
    {
      id: 'mock-3',
      tagId: 'SOW-003',
      breed: 'Yorkshire',
      weight: '240',
      status: 'In Gestation',
      notes: 'Second parity.',
      previousGestationDays: null,
      createdAt: '2024-03-01T02:00:00.000Z',
    },
  ]

  return {
    async list() {
      // Simulate a network round-trip so loading states are exercised.
      await new Promise((resolve) => setTimeout(resolve, 250))
      return [...store].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async get(id) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const sow = store.find((s) => s.id === id)
      if (!sow) throw new Error('Sow not found.')
      return sow
    },
    async create(input) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      if (store.some((s) => s.tagId.toLowerCase() === input.tagId.trim().toLowerCase())) {
        throw new Error(`This Sow ID already exists. Please use a different ID.`)
      }
      const sow = toSow(input, `mock-${crypto.randomUUID()}`)
      store.unshift(sow)
      return sow
    },
    async update(id, input) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const sow = store.find((s) => s.id === id)
      if (!sow) throw new Error('Sow not found.')

      if (input.tagId !== undefined) {
        const nextTag = input.tagId.trim()
        if (
          store.some(
            (s) => s.id !== id && s.tagId.toLowerCase() === nextTag.toLowerCase(),
          )
        ) {
          throw new Error('This Sow ID already exists. Please use a different ID.')
        }
        sow.tagId = nextTag
      }
      if (input.breed !== undefined) sow.breed = input.breed.trim()
      if (input.weight !== undefined) sow.weight = input.weight.trim()
      if (input.notes !== undefined) sow.notes = input.notes.trim()
      if (input.previousGestationDays !== undefined) {
        sow.previousGestationDays = input.previousGestationDays
      }
      if (input.archived !== undefined) {
        sow.archived = input.archived
        sow.archivedAt = input.archived ? new Date().toISOString() : null
        sow.archiveReason = input.archived ? (input.archiveReason ?? null) : null
        sow.archiveNote = input.archived ? input.archiveNote?.trim() || null : null
        sow.leftOn = input.archived ? (input.leftOn ?? sow.archivedAt!.slice(0, 10)) : null
        sow.archiveWhy = input.archived ? (input.archiveWhy ?? null) : null
      }
      if (input.assignedTo !== undefined) {
        // The mock has no concept of caretakers/farms, so it applies the
        // field for UI development purposes only — it does not replicate the
        // real backend's active-caretaker/same-farm/non-archived validation.
        sow.assignedTo = input.assignedTo
      }
      return { ...sow }
    },
    async remove(id) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const idx = store.findIndex((s) => s.id === id)
      if (idx === -1) throw new Error('Sow not found.')
      store.splice(idx, 1)
    },
    async deleteImpact() {
      return { breedings: 0, farrowings: 0, healthChecks: 0, careRecords: 0, heatChecks: 0, openTasks: 0 }
    },
  }
}

export const sowApi: SowApi = USE_MOCK ? createMockSowApi() : realSowApi

export const isUsingMockSowApi = USE_MOCK
