import { describe, it, expect } from 'vitest'
import { boarStatsOf } from './boarStats'
import type { Breeding } from './types'

const b = (over: Partial<Breeding>): Breeding =>
  ({
    id: 'x',
    sowId: 's',
    sowNumber: 'S',
    breedingDate: '2026-01-01',
    boarId: 'lw7',
    completed: false,
    pregnancyStatus: 'pending',
    breedingAttempts: [],
    ...over,
  }) as Breeding

describe('boarStatsOf', () => {
  it('took = got pregnant (confirmed, farrowed or lost later); waiting ones are not decided yet', () => {
    const stats = boarStatsOf(
      [
        b({ id: '1', sowId: 'a', sowNumber: 'Bella', completed: true, bornAlive: 11, breedingAttempts: [{ date: '2026-01-01', boarId: 'lw7', result: 'confirmed' }] } as Partial<Breeding>),
        b({ id: '2', sowId: 'b', sowNumber: '105', pregnancyStatus: 'unsuccessful', breedingAttempts: [{ date: '2026-09-20', boarId: 'lw7', result: 'unsuccessful' }] } as Partial<Breeding>),
        b({ id: '3', sowId: 'c', sowNumber: 'Maya', pregnancyStatus: 'unsuccessful', breedingAttempts: [{ date: '2026-06-30', boarId: 'lw7', result: 'unsuccessful', lostDate: '2026-10-27' }] } as Partial<Breeding>),
        b({ id: '4', sowId: 'd', sowNumber: 'Belen', breedingDate: '2026-10-27', breedingAttempts: [{ date: '2026-10-27', boarId: 'lw7', result: 'pending' }] } as Partial<Breeding>),
      ],
      'lw7',
    )
    expect(stats).toMatchObject({ attempts: 4, sows: 4, took: 2, lostLater: 1, decided: 3, tookPct: 67, avgBornAlive: 11, waiting: ['Belen'] })
    expect(stats.lastUsed).toEqual({ date: '2026-10-27', sowNumber: 'Belen' })
  })

  it('rebred with another boar: each attempt counts for its own boar; the litter is the last boar\'s', () => {
    const rebred = b({
      completed: true,
      bornAlive: 12,
      breedingAttempts: [
        { date: '2026-01-01', boarId: 'lw7', result: 'unsuccessful' },
        { date: '2026-01-25', boarId: 'other', result: 'confirmed' },
      ],
    } as Partial<Breeding>)
    expect(boarStatsOf([rebred], 'lw7')).toMatchObject({ attempts: 1, took: 0, decided: 1, avgBornAlive: null })
    expect(boarStatsOf([rebred], 'other')).toMatchObject({ attempts: 1, took: 1, avgBornAlive: 12 })
  })

  it('a "loss" that shows she never was pregnant (negative scan, didn\'t farrow, farrowing removed) did not take', () => {
    const lost = (id: string, lostReason: string, lostNote?: string) =>
      b({
        id,
        sowId: id,
        pregnancyStatus: 'unsuccessful',
        breedingAttempts: [{ date: '2026-08-01', boarId: 'lw7', result: 'unsuccessful', lostDate: '2026-10-01', lostReason, lostNote }],
      } as Partial<Breeding>)
    const stats = boarStatsOf(
      [
        lost('a', 'negative-scan'),
        lost('b', 'not-farrowed'),
        lost('c', 'other', "Farrowing record removed — she didn't farrow"),
        lost('d', 'returned-to-heat'),
        lost('e', 'sow-archived'),
      ],
      'lw7',
    )
    expect(stats).toMatchObject({ decided: 5, took: 2, lostLater: 2, tookPct: 40 })
  })

  it('never used: nothing to say', () => {
    expect(boarStatsOf([], 'lw7')).toMatchObject({ attempts: 0, tookPct: null, avgBornAlive: null, lastUsed: null, waiting: [] })
  })
})
