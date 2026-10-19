import { describe, expect, it } from 'vitest'
import type { Breeding, Sow } from './types'
import { farmPerformance, noLitterReasons, periodStart, sowRanking } from './sowAnalytics'
import { attentionItems, sowsByStage } from './dashboard'

const TODAY = '2026-10-20'

const sow = (id: string, tagId: string): Sow => ({ id, tagId, breed: 'Landrace', weight: '', status: 'Open', notes: '', archived: false }) as Sow

const litter = (id: string, sowId: string, farrowingDate: string, bornAlive: number, days = 114): Breeding =>
  ({
    id, sowId, sowNumber: sowId, breed: '', boarId: 'boar-1', notes: '', gestationDays: 114,
    breedingDate: '2026-06-01', expectedFarrowingDate: farrowingDate, pregnancyStatus: 'confirmed',
    breedingAttempts: [{ date: '2026-06-01', boarId: 'boar-1', result: 'confirmed' }],
    completed: true, farrowingDate, totalBorn: bornAlive + 1, bornAlive, stillborn: 1, mummified: 0,
    actualGestationDays: days, createdAt: '2026-06-01',
  }) as Breeding

describe('Sow Analytics', () => {
  it('periods start where people expect', () => {
    expect(periodStart('month', TODAY)).toBe('2026-10-01')
    expect(periodStart('quarter', TODAY)).toBe('2026-08-01')
    expect(periodStart('year', TODAY)).toBe('2026-01-01')
  })

  it('farm performance counts only litters in the period', () => {
    const b = [litter('a', 's1', '2026-10-05', 12), litter('b', 's2', '2026-10-10', 9, 108), litter('c', 's1', '2026-03-01', 10)]
    const month = farmPerformance(b, 'month', TODAY)
    expect(month.farrowings).toBe(2)
    expect(month.avgBornAlive).toBe(10.5)
    expect(month.gestation).toEqual({ early: 1, normal: 1, late: 0 })
    expect(farmPerformance(b, 'year', TODAY).farrowings).toBe(3)
  })

  it('"Not pregnant" and "Pregnancy lost" are counted apart', () => {
    const notPregnant = {
      ...litter('x', 's3', '', 0), completed: false, farrowingDate: null, pregnancyStatus: 'unsuccessful',
      breedingAttempts: [{ date: '2026-10-01', boarId: 'boar-1', result: 'unsuccessful', reason: 'heat-seen' }],
    } as unknown as Breeding
    const lost = {
      ...notPregnant, id: 'y',
      breedingAttempts: [{ date: '2026-08-01', boarId: 'boar-1', result: 'unsuccessful', lostDate: '2026-10-02', lostReason: 'aborted' }],
    } as unknown as Breeding
    const r = noLitterReasons([notPregnant, lost], 'month', TODAY)
    expect(r.notPregnantHeat).toBe(1)
    expect(r.aborted).toBe(1)
  })

  it('ranks best first and flags Top / Watch', () => {
    const rows = sowRanking(
      [sow('s1', 'BELLA'), sow('s2', '115')],
      [litter('a', 's1', '2026-05-01', 12), litter('b', 's1', '2026-10-01', 11), litter('c', 's2', '2026-09-01', 5)],
    )
    expect(rows.map((r) => [r.sow.tagId, r.flag])).toEqual([
      ['BELLA', 'top'],
      ['115', 'watch'],
    ])
    expect(rows[1].watchWhy).toEqual(['low-litters'])
  })
})

describe('Dashboard', () => {
  it('an overdue farrowing is late; sows are grouped by stage', () => {
    const due = {
      ...litter('d', 's1', '', 0), completed: false, farrowingDate: null, breedingDate: '2026-06-20',
      expectedFarrowingDate: '2026-10-12', pregnancyStatus: 'confirmed',
    } as unknown as Breeding
    const items = attentionItems({
      today: TODAY, sows: [sow('s1', 'BELLA'), sow('s2', 'OPEN')], breedings: [due], checks: [],
      ownerTasks: [], caretakerTasks: [], caretakers: [], assessments: [], records: [],
    })
    expect(items.map((i) => [i.area, i.tone, i.what.key])).toEqual([['breeding', 'late', 'dashFarrowOverdue']])
    expect(sowsByStage([sow('s1', 'BELLA'), sow('s2', 'OPEN')], [due], TODAY)).toMatchObject({ gestation: 1, open: 1 })
  })
})
