// Health Assessment task sows: the caretaker's own assigned sows, any stage
// (In Gestation, After Farrowing, Open, waiting for her check) — only an
// archived sow can't be assessed. Any other task: any sow.

import { describe, it, expect } from 'vitest'
import { canBeAssessed, taskSowIneligibility } from './taskSowEligibility'
import type { Sow } from './types'

const sow = (assignedTo: string | null, status: string, archived = false): Sow =>
  ({ id: 's', tagId: 'S', breed: '', weight: '', status, notes: '', archived, assignedTo, createdAt: '' }) as Sow

describe('taskSowIneligibility', () => {
  it('Health Assessment + any caretaker: any active sow of the farm, at any stage (no sow assignment)', () => {
    expect(taskSowIneligibility(sow('c1', 'In Gestation'), true, 'c1', 'gestation')).toBeNull()
    expect(taskSowIneligibility(sow('c1', 'Open'), true, 'c1', 'lactating')).toBeNull()
    expect(taskSowIneligibility(sow('c1', 'Open'), true, 'c1', 'none')).toBeNull()
    expect(taskSowIneligibility(sow('c1', 'In Gestation'), true, 'c1', 'awaiting')).toBeNull()
    expect(taskSowIneligibility(sow('c2', 'In Gestation'), true, 'c1', 'gestation')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'In Gestation'), true, 'c1', 'gestation')).toBeNull()
  })

  it('no caretaker yet: any active sow; an archived one is not available', () => {
    expect(taskSowIneligibility(sow(null, 'In Gestation'), true, '')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'Open'), true, '')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'Open', true), true, '')).toBe('healthSowNotInGestation')
  })

  it('the switch off (or another category): any sow', () => {
    expect(taskSowIneligibility(sow('c2', 'Open'), false, 'c1', 'none')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'Open'), false, '')).toBeNull()
  })

  it('canBeAssessed: any active sow, at any stage', () => {
    expect(canBeAssessed(sow('c1', 'Open'), 'lactating')).toBe(true)
    expect(canBeAssessed(sow('c1', 'Open'), 'none')).toBe(true)
    expect(canBeAssessed(sow('c1', 'Open', true), 'none')).toBe(false)
  })
})
