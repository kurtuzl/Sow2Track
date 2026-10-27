// Bred again while nursing: a litter's care belongs to the litter, not the
// cycle — hers and the piglets' stay on Tasks, open, until weaning. Flushing
// isn't needed (she's bred). Once its Weaning is marked done, what's left is
// "ended" (only to Record as done); after weaning, the leftovers leave Tasks.

import { describe, it, expect } from 'vitest'
import { ownerPlanWork } from './ownerWork'
import { addDaysToDate } from './vaccinationTimeline'
import { getTodayString } from './dates'
import type { Breeding, Sow, VaccinationRecord } from './types'

const today = getTodayString()
const sow = { id: 's1', tagId: 'YEANR', archived: false } as Sow
const litter = (daysAgo: number): Breeding =>
  ({
    id: 'bL', sowId: 's1', sowNumber: 'YEANR', breedingDate: addDaysToDate(today, -114 - daysAgo),
    expectedFarrowingDate: addDaysToDate(today, -daysAgo), farrowingDate: addDaysToDate(today, -daysAgo),
    pregnancyStatus: 'confirmed', completed: true,
  }) as Breeding
const rebred = { id: 'bN', sowId: 's1', breedingDate: addDaysToDate(today, -2), expectedFarrowingDate: addDaysToDate(today, 112), pregnancyStatus: 'pending', completed: false } as Breeding
const plan = (id: string, type: 'sow' | 'piglet', key: string, extra: Partial<VaccinationRecord> = {}): VaccinationRecord =>
  ({ id, sowId: 's1', breedingId: 'bL', type, timingKey: key, name: id, category: 'vaccine', scheduledDate: addDaysToDate(today, -3), completed: false, ...extra }) as VaccinationRecord

describe('ownerPlanWork after she is bred again while nursing', () => {
  it("before weaning: her own after-farrowing care and her piglets' care are both open (overdue)", () => {
    const work = ownerPlanWork([plan('own', 'sow', '2w-af'), plan('pig', 'piglet', 'd21')], [sow], [litter(20), rebred], today)
    expect(work.find((w) => w.id === 'plan-own')).toMatchObject({ state: 'overdue', writable: true })
    expect(work.find((w) => w.id === 'plan-pig')).toMatchObject({ state: 'overdue', writable: true })
  })

  it('Flushing: not needed once she is bred — not on Tasks', () => {
    const work = ownerPlanWork([plan('flush', 'sow', '35d-af', { category: 'practice' })], [sow], [litter(20), rebred], today)
    expect(work).toEqual([])
  })

  it("Weaning marked done: her litter's care still goes on until Day 37 (weaned piglets still get their shots)", () => {
    const weaning = plan('wean', 'sow', '30d-af', { name: 'Weaning', category: 'practice', completed: true, completedDate: today })
    const work = ownerPlanWork([weaning, plan('own', 'sow', '2w-af'), plan('pig', 'piglet', 'd21')], [sow], [litter(20), rebred], today)
    expect(work.find((w) => w.id === 'plan-own')?.writable).toBe(true)
    expect(work.find((w) => w.id === 'plan-pig')?.writable).toBe(true)
  })

  it('a plan that is not needed any more (piglets sold…) is never on Tasks', () => {
    const work = ownerPlanWork([plan('pig', 'piglet', 'd21', { notNeededReason: 'piglets-sold' })], [sow], [litter(20), rebred], today)
    expect(work).toEqual([])
  })

  it('after weaning: both leave Tasks', () => {
    const work = ownerPlanWork([plan('own', 'sow', '2w-af'), plan('pig', 'piglet', 'd21')], [sow], [litter(40), rebred], today)
    expect(work).toEqual([])
  })
})
