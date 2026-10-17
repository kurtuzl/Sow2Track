// What a corrected breeding / farrowing date changes — shown on the edit form
// before saving. Same rules as the server.

import { describe, it, expect } from 'vitest'
import {
  breedingEditPreview,
  breedingPreviewWarns,
  farrowingEditPreview,
  farrowingPreviewWarns,
  nextBreedingAfter,
} from './editConsequences'
import { addDaysToDate } from './vaccinationTimeline'
import { getTodayString } from './dates'
import type { Breeding, VaccinationRecord } from './types'
import type { PregnancyCheck } from './pregnancyCheck'

const today = getTodayString()
const plus = (n: number) => addDaysToDate(today, n)
const breeding = (over: Partial<Breeding> = {}): Breeding =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'S', breedingDate: plus(-30), gestationDays: 114,
    expectedFarrowingDate: plus(84), pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], ...over,
  }) as Breeding
const rec = (over: Partial<VaccinationRecord>): VaccinationRecord =>
  ({ id: 'r', breedingId: 'b1', sowId: 's1', type: 'sow', name: 'PRRS', timingKey: '2w-bf', scheduledDate: plus(70), completed: false, ...over }) as VaccinationRecord

describe('breedingEditPreview', () => {
  it('3 days earlier: farrowing, plans, tasks and heat check tasks move; nothing to warn', () => {
    const p = breedingEditPreview({
      breeding: breeding(),
      newBreedingDate: plus(-33),
      records: [rec({}), rec({ id: 'r2', task: { id: 't', completed: false } as never })],
      checks: [],
      openHeatTasks: [{ taskId: 'h', sowId: 's1', assignedTo: null, assigneeName: null, dueDate: plus(1) }],
      today,
    })!
    expect(p.days).toBe(-3)
    expect(p.efdTo).toBe(plus(81))
    expect(p.plansMoving).toBe(2)
    expect(p.tasksMoving).toBe(1)
    expect(p.heatTasksMoving).toBe(1)
    expect(breedingPreviewWarns(p)).toBe(false)
  })

  it('warns: a plan pushed into the past, a recorded heat check changing its day', () => {
    const p = breedingEditPreview({
      breeding: breeding(),
      newBreedingDate: plus(-40),
      records: [rec({ scheduledDate: plus(5) })],
      checks: [{ breedingId: 'b1', attemptDate: plus(-30), day: 20 } as PregnancyCheck],
      openHeatTasks: [],
      today,
    })!
    expect(p.pastPlans).toEqual([{ name: 'PRRS', date: plus(-5) }])
    expect(p.checkDays).toEqual([30]) // bred 10 days earlier: that check was on Day 30
    expect(breedingPreviewWarns(p)).toBe(true)
  })
})

describe('farrowingEditPreview', () => {
  const farrowed = breeding({ completed: true, farrowingDate: plus(-10), expectedFarrowingDate: plus(-10) })

  it('weaning and litter care move; done care before the new date is flagged', () => {
    const p = farrowingEditPreview({
      breeding: farrowed,
      newFarrowingDate: plus(-8),
      records: [
        rec({ type: 'piglet', timingKey: 'd14', scheduledDate: plus(4) }),
        rec({ id: 'd', type: 'piglet', timingKey: 'd3', completed: true, completedDate: plus(-9) }),
      ],
      today,
    })!
    // Her planned weaning (30 days after) moves with it.
    expect(p.weaningTo).toBe(plus(22))
    expect(p.plansMoving).toBe(1)
    expect(p.doneBefore).toBe(1)
    expect(farrowingPreviewWarns(p)).toBe(true)
  })

  it('her next breeding: the farrowing date must be before it', () => {
    expect(nextBreedingAfter([farrowed, breeding({ id: 'b2', breedingDate: plus(-2) })], farrowed)).toBe(plus(-2))
  })
})
