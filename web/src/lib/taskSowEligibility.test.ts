// Health Monitoring task sows: the caretaker's own assigned sows, In
// Gestation only. Other categories: any sow.

import { describe, it, expect } from 'vitest'
import { taskSowIneligibility } from './taskSowEligibility'
import type { Sow } from './types'

const sow = (assignedTo: string | null, status: string): Sow =>
  ({ id: 's', tagId: 'S', breed: '', weight: '', status, notes: '', archived: false, assignedTo, createdAt: '' }) as Sow

describe('taskSowIneligibility', () => {
  it('Health Monitoring + caretaker: only their In Gestation sows', () => {
    expect(taskSowIneligibility(sow('c1', 'In Gestation'), 'health-monitoring', 'c1')).toBeNull()
    expect(taskSowIneligibility(sow('c1', 'Open'), 'health-monitoring', 'c1')).toBe('healthSowNotInGestation')
    expect(taskSowIneligibility(sow('c2', 'In Gestation'), 'health-monitoring', 'c1')).toBe('sowNotThisCaretaker')
    expect(taskSowIneligibility(sow(null, 'In Gestation'), 'health-monitoring', 'c1')).toBe('sowNotThisCaretaker')
  })

  it('Health Monitoring without a caretaker: the gestation rule still applies', () => {
    expect(taskSowIneligibility(sow(null, 'In Gestation'), 'health-monitoring', '')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'Open'), 'health-monitoring', '')).toBe('healthSowNotInGestation')
  })

  it('other categories: any sow', () => {
    expect(taskSowIneligibility(sow('c2', 'Open'), 'cleaning', 'c1')).toBeNull()
    expect(taskSowIneligibility(sow(null, 'Open'), 'general', '')).toBeNull()
  })
})
