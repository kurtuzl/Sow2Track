import type { Breeding, BreedingInput } from '../types'
import { expectedFarrowingDate } from '../gestation'
import { getManilaToday, toISODate } from '../dates'
import { apiRequest } from './client'

/**
 * Gestation / breeding data access.
 *
 * The backend `/api/breedings` endpoints are still being implemented (see the
 * Slice 2 backend proposal). Until they land, this module falls back to an
 * in-memory mock — same pattern as `lib/api/sows.ts`. Flip
 * VITE_USE_MOCK_BREEDING_API to "false" once the endpoint exists; no component
 * changes required. No localStorage: mock data never becomes a persistence
 * layer.
 */
const USE_MOCK =
  (import.meta.env.VITE_USE_MOCK_BREEDING_API ?? 'true') !== 'false'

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

export interface BreedingApi {
  list(): Promise<Breeding[]>
  create(input: BreedingInput): Promise<Breeding>
  update(id: string, patch: BreedingUpdateInput): Promise<Breeding>
  confirm(id: string): Promise<Breeding>
  markUnsuccessful(id: string): Promise<Breeding>
  rebreed(id: string, input: RebreedInput): Promise<Breeding>
  remove(id: string): Promise<void>
}

const realBreedingApi: BreedingApi = {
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
    const res = await apiRequest<{ breeding: Breeding }>(`/api/breedings/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.breeding
  },
  async confirm(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/confirm`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async markUnsuccessful(id) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/unsuccessful`,
      { method: 'POST' },
    )
    return res.breeding
  },
  async rebreed(id, input) {
    const res = await apiRequest<{ breeding: Breeding }>(
      `/api/breedings/${id}/rebreed`,
      { method: 'POST', body: input },
    )
    return res.breeding
  },
  async remove(id) {
    await apiRequest<null>(`/api/breedings/${id}`, { method: 'DELETE' })
  },
}

function daysAgoISO(days: number): string {
  const d = getManilaToday()
  d.setDate(d.getDate() - days)
  return toISODate(d)
}

function createMockBreedingApi(): BreedingApi {
  // Seeds reference the mock sows from `lib/api/sows.ts` (mock-1..mock-3).
  const store: Breeding[] = [
    {
      id: 'breeding-mock-1',
      sowId: 'mock-1',
      sowNumber: 'SOW-001',
      breed: 'Yorkshire',
      breedingDate: daysAgoISO(100),
      gestationDays: 114,
      expectedFarrowingDate: expectedFarrowingDate(daysAgoISO(100), 114),
      boarId: 'BOAR-014',
      notes: 'Natural breeding, good condition.',
      pregnancyStatus: 'confirmed',
      breedingAttempts: [
        { date: daysAgoISO(100), boarId: 'BOAR-014', result: 'confirmed' },
      ],
      completed: false,
      createdAt: new Date(Date.now() - 100 * 86_400_000).toISOString(),
    },
    {
      id: 'breeding-mock-3',
      sowId: 'mock-3',
      sowNumber: 'SOW-003',
      breed: 'Yorkshire',
      breedingDate: daysAgoISO(109),
      gestationDays: 114,
      expectedFarrowingDate: expectedFarrowingDate(daysAgoISO(109), 114),
      boarId: 'BOAR-002',
      notes: '',
      pregnancyStatus: 'confirmed',
      breedingAttempts: [
        { date: daysAgoISO(109), boarId: 'BOAR-002', result: 'confirmed' },
      ],
      completed: false,
      createdAt: new Date(Date.now() - 109 * 86_400_000).toISOString(),
    },
    {
      id: 'breeding-mock-2',
      sowId: 'mock-2',
      sowNumber: 'SOW-002',
      breed: 'Landrace',
      breedingDate: daysAgoISO(4),
      gestationDays: 114,
      expectedFarrowingDate: expectedFarrowingDate(daysAgoISO(4), 114),
      boarId: 'BOAR-007',
      notes: 'AI used.',
      pregnancyStatus: 'pending',
      breedingAttempts: [
        { date: daysAgoISO(4), boarId: 'BOAR-007', result: 'pending' },
      ],
      completed: false,
      createdAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
    },
  ]

  const delay = () => new Promise((resolve) => setTimeout(resolve, 250))

  function find(id: string): Breeding {
    const b = store.find((x) => x.id === id)
    if (!b) throw new Error('Breeding record not found.')
    return b
  }

  return {
    async list() {
      await delay()
      return [...store].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async create(input) {
      await delay()
      const hasActive = store.some((b) => b.sowId === input.sowId && !b.completed)
      if (hasActive) {
        throw new Error(
          `${input.sowNumber} already has an active breeding. Complete the current gestation before adding a new one.`,
        )
      }
      const breeding: Breeding = {
        id: `breeding-${crypto.randomUUID()}`,
        sowId: input.sowId,
        sowNumber: input.sowNumber,
        breed: input.breed,
        breedingDate: input.breedingDate,
        gestationDays: input.gestationDays,
        expectedFarrowingDate: expectedFarrowingDate(
          input.breedingDate,
          input.gestationDays,
        ),
        boarId: input.boarId.trim(),
        notes: input.notes.trim(),
        pregnancyStatus: 'pending',
        breedingAttempts: [
          {
            date: input.breedingDate,
            boarId: input.boarId.trim(),
            result: 'pending',
          },
        ],
        completed: false,
        createdAt: new Date().toISOString(),
      }
      store.unshift(breeding)
      return breeding
    },

    async update(id, patch) {
      await delay()
      const b = find(id)
      if (patch.breedingDate !== undefined) b.breedingDate = patch.breedingDate
      if (patch.gestationDays !== undefined) b.gestationDays = patch.gestationDays
      if (patch.boarId !== undefined) b.boarId = patch.boarId.trim()
      if (patch.notes !== undefined) b.notes = patch.notes.trim()
      b.expectedFarrowingDate = expectedFarrowingDate(
        b.breedingDate,
        b.gestationDays,
      )
      return { ...b }
    },

    async confirm(id) {
      await delay()
      const b = find(id)
      b.pregnancyStatus = 'confirmed'
      const last = b.breedingAttempts.at(-1)
      if (last) last.result = 'confirmed'
      return { ...b }
    },

    async markUnsuccessful(id) {
      await delay()
      const b = find(id)
      b.pregnancyStatus = 'unsuccessful'
      const last = b.breedingAttempts.at(-1)
      if (last) last.result = 'unsuccessful'
      return { ...b }
    },

    async rebreed(id, input) {
      await delay()
      const b = find(id)
      const boarId = (input.boarId ?? b.boarId).trim()
      b.breedingDate = input.breedingDate
      b.boarId = boarId
      b.pregnancyStatus = 'pending'
      b.expectedFarrowingDate = expectedFarrowingDate(
        input.breedingDate,
        b.gestationDays,
      )
      b.breedingAttempts.push({
        date: input.breedingDate,
        boarId,
        result: 'pending',
      })
      return { ...b }
    },

    async remove(id) {
      await delay()
      const idx = store.findIndex((x) => x.id === id)
      if (idx !== -1) store.splice(idx, 1)
    },
  }
}

export const breedingApi: BreedingApi = USE_MOCK
  ? createMockBreedingApi()
  : realBreedingApi

export const isUsingMockBreedingApi = USE_MOCK
