// Cycle numbers follow the sow's own timeline: the current (unfinished)
// cycle is always the newest; finished ones by breeding date, then farrowing
// date, then when they were entered.

import { describe, it, expect } from 'vitest'
import { cycleNumbersOf } from './cycles'
import type { Breeding } from './types'

const cycle = (id: string, over: Partial<Breeding>): Breeding =>
  ({
    id,
    sowId: 's1',
    breedingDate: '2026-01-01',
    farrowingDate: '2026-04-25',
    completed: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }) as Breeding

describe('cycleNumbersOf', () => {
  it('goes by breeding date, not by when a cycle was entered', () => {
    const numbers = cycleNumbersOf([
      cycle('entered-first', { breedingDate: '2026-06-01', createdAt: '2026-06-02T00:00:00.000Z' }),
      cycle('entered-later', { breedingDate: '2026-01-01', createdAt: '2026-09-01T00:00:00.000Z' }),
    ])
    expect(numbers).toEqual({ 'entered-later': 1, 'entered-first': 2 })
  })

  it('the current (unfinished) cycle is always the newest, whatever its breeding date', () => {
    const numbers = cycleNumbersOf([
      cycle('current', { breedingDate: '2026-02-01', completed: false, farrowingDate: null }),
      cycle('finished', { breedingDate: '2026-08-01' }),
    ])
    expect(numbers).toEqual({ finished: 1, current: 2 })
  })

  it('same breeding date: farrowing date, then entry time', () => {
    const numbers = cycleNumbersOf([
      cycle('b', { breedingDate: '2026-05-22', farrowingDate: '2026-09-14', createdAt: '2026-05-22T08:00:00.000Z' }),
      cycle('a', { breedingDate: '2026-05-22', farrowingDate: '2026-09-10', createdAt: '2026-05-23T08:00:00.000Z' }),
      cycle('c', { breedingDate: '2026-05-22', farrowingDate: '2026-09-14', createdAt: '2026-05-24T08:00:00.000Z' }),
    ])
    expect(numbers).toEqual({ a: 1, b: 2, c: 3 })
  })
})
