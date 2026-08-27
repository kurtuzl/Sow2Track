import type { Sow, SowRegistrationInput } from '../types'
import { apiRequest } from './client'

/**
 * Sow Management data access.
 *
 * The real backend (backend/ folder) does not expose /api/sows yet. Until it
 * does, this module falls back to an in-memory mock so the UI can be built and
 * demoed. Flip VITE_USE_MOCK_SOW_API to "false" once the endpoint lands — no
 * component changes required. This deliberately avoids localStorage so mock
 * data never becomes a de facto persistence layer.
 */
const USE_MOCK = (import.meta.env.VITE_USE_MOCK_SOW_API ?? 'true') !== 'false'

export interface SowApi {
  list(): Promise<Sow[]>
  get(id: string): Promise<Sow>
  create(input: SowRegistrationInput): Promise<Sow>
}

function toSow(input: SowRegistrationInput, id: string): Sow {
  return {
    id,
    tagId: input.tagId.trim(),
    breed: input.breed.trim(),
    weight: input.weight.trim(),
    // New registrations always start as "Open" — gestation tracking is a later slice.
    status: 'Open',
    notes: input.notes.trim(),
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
      createdAt: '2024-01-10T02:00:00.000Z',
    },
    {
      id: 'mock-2',
      tagId: 'SOW-002',
      breed: 'Landrace',
      weight: '195',
      status: 'Open',
      notes: '',
      createdAt: '2024-02-05T02:00:00.000Z',
    },
    {
      id: 'mock-3',
      tagId: 'SOW-003',
      breed: 'Yorkshire',
      weight: '240',
      status: 'In Gestation',
      notes: 'Second parity.',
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
  }
}

export const sowApi: SowApi = USE_MOCK ? createMockSowApi() : realSowApi

export const isUsingMockSowApi = USE_MOCK
