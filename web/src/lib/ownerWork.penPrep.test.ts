// Her pen cleaning belongs to whoever farrows her: with a caretaker id, only
// the pen jobs of sows that caretaker farrows (their work, as on their phone);
// without one (the Owner's Tasks page), not those of a sow a caretaker farrows.

import { describe, it, expect } from 'vitest'
import { ownerPlanWork } from './ownerWork'
import { PEN_CLEANING, addDaysToDate } from './vaccinationTimeline'
import { getTodayString } from './dates'
import type { Breeding, Sow, VaccinationRecord } from './types'

const today = getTodayString()
const sow = { id: 's1', tagId: 'YEANR', archived: false } as Sow
const due = addDaysToDate(today, 9)
const cycle = (farrowingCaretakerId: string | null): Breeding =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'YEANR', breedingDate: addDaysToDate(today, -105),
    expectedFarrowingDate: due, pregnancyStatus: 'confirmed', completed: false, farrowingCaretakerId,
  }) as Breeding
const penCleaning = {
  id: 'pen', sowId: 's1', breedingId: 'b1', type: 'sow', timingKey: PEN_CLEANING.timingKey, name: PEN_CLEANING.name,
  category: 'practice', scheduledDate: addDaysToDate(due, -PEN_CLEANING.daysBefore), completed: false,
} as VaccinationRecord

describe('ownerPlanWork — pen jobs go to whoever farrows her', () => {
  it('handed to Kurtaker: on his list, not on the Owner’s', () => {
    expect(ownerPlanWork([penCleaning], [sow], [cycle('c1')], today, 'c1').map((w) => w.id)).toEqual(['plan-pen'])
    expect(ownerPlanWork([penCleaning], [sow], [cycle('c1')], today)).toEqual([])
  })

  it('handed to someone else, or the Owner farrows her: not on Kurtaker’s list', () => {
    expect(ownerPlanWork([penCleaning], [sow], [cycle('c2')], today, 'c1')).toEqual([])
    expect(ownerPlanWork([penCleaning], [sow], [cycle(null)], today, 'c1')).toEqual([])
    expect(ownerPlanWork([penCleaning], [sow], [cycle(null)], today).map((w) => w.id)).toEqual(['plan-pen'])
  })
})
