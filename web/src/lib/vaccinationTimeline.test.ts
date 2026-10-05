import { describe, it, expect } from 'vitest'
import {
  daysBetween,
  addDaysToDate,
  recordDisplayDate,
  recordUrgency,
  canUsePigletView,
  mostRecentFarrowingOf,
  findTodayColKey,
  groupColsByPhase,
  computeGestationInfo,
  computePigletAgeInfo,
  SOW_COLS,
  PIGLET_COLS,
} from './vaccinationTimeline'

describe('daysBetween', () => {
  it('is positive when b is after a', () => {
    expect(daysBetween('2026-01-01', '2026-01-05')).toBe(4)
  })
  it('is negative when b is before a', () => {
    expect(daysBetween('2026-01-05', '2026-01-01')).toBe(-4)
  })
  it('is zero for the same date', () => {
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0)
  })
})

describe('addDaysToDate', () => {
  it('adds positive days, rolling the month/year forward', () => {
    expect(addDaysToDate('2026-01-28', 5)).toBe('2026-02-02')
  })
  it('adds negative days, rolling backward', () => {
    expect(addDaysToDate('2026-02-02', -5)).toBe('2026-01-28')
  })
  it('is the exact inverse of daysBetween', () => {
    expect(addDaysToDate('2026-04-25', -28)).toBe('2026-03-28')
  })
})

describe('recordDisplayDate', () => {
  it('prefers scheduledDate', () => {
    expect(recordDisplayDate({ scheduledDate: '2026-04-01', completedDate: '2026-04-02' })).toBe(
      '2026-04-01',
    )
  })
  it('falls back to completedDate for an ad-hoc record with no scheduledDate', () => {
    expect(recordDisplayDate({ scheduledDate: null, completedDate: '2026-04-02' })).toBe('2026-04-02')
  })
  it('is null when neither is set', () => {
    expect(recordDisplayDate({ scheduledDate: null, completedDate: null })).toBe(null)
  })
})

describe('recordUrgency', () => {
  const today = '2026-04-10'
  it('is "completed" regardless of date once completed', () => {
    expect(recordUrgency({ completed: true, scheduledDate: '2026-01-01' }, today)).toBe('completed')
  })
  it('is "planned" when there is no scheduledDate', () => {
    expect(recordUrgency({ completed: false, scheduledDate: null }, today)).toBe('planned')
  })
  it('is "overdue" for a past scheduledDate', () => {
    expect(recordUrgency({ completed: false, scheduledDate: '2026-04-09' }, today)).toBe('overdue')
  })
  it('is "dueSoon" within the next 3 days (inclusive)', () => {
    expect(recordUrgency({ completed: false, scheduledDate: '2026-04-10' }, today)).toBe('dueSoon')
    expect(recordUrgency({ completed: false, scheduledDate: '2026-04-13' }, today)).toBe('dueSoon')
  })
  it('is "planned" for a scheduledDate further than 3 days out', () => {
    expect(recordUrgency({ completed: false, scheduledDate: '2026-04-14' }, today)).toBe('planned')
  })
})

describe('canUsePigletView — piglet records require a breeding/litter cycle', () => {
  it('is false when there is no breeding at all', () => {
    expect(canUsePigletView(null)).toBe(false)
  })
  it('is false for an active (not yet completed) breeding', () => {
    expect(canUsePigletView({ completed: false, farrowingDate: null })).toBe(false)
  })
  it('is false for a completed breeding missing a farrowingDate (data edge case)', () => {
    expect(canUsePigletView({ completed: true, farrowingDate: null })).toBe(false)
  })
  it('is true only once the breeding is completed AND has a farrowingDate', () => {
    expect(canUsePigletView({ completed: true, farrowingDate: '2026-03-01' })).toBe(true)
  })
})

describe('mostRecentFarrowingOf', () => {
  it('returns null when nothing has farrowed', () => {
    expect(mostRecentFarrowingOf([{ completed: false, farrowingDate: null }])).toBe(null)
  })
  it('picks the latest farrowingDate among multiple completed cycles', () => {
    const older = { id: 'b1', completed: true, farrowingDate: '2025-01-01' }
    const newer = { id: 'b2', completed: true, farrowingDate: '2026-01-01' }
    expect(mostRecentFarrowingOf([older, newer])).toEqual(newer)
  })
  it('ignores active (not completed) breedings even if they have no farrowingDate to compare', () => {
    const active = { id: 'b3', completed: false, farrowingDate: null }
    const done = { id: 'b4', completed: true, farrowingDate: '2026-01-01' }
    expect(mostRecentFarrowingOf([active, done])).toEqual(done)
  })
})

describe('SOW_COLS / PIGLET_COLS — fixed timeline slots', () => {
  it('has exactly 11 sow columns spanning -28..+33 days', () => {
    expect(SOW_COLS.length).toBe(11)
    expect(SOW_COLS[0].offsetDays).toBe(-28)
    expect(SOW_COLS[SOW_COLS.length - 1].offsetDays).toBe(33)
  })
  it('has exactly 10 piglet columns spanning 0..37 days', () => {
    expect(PIGLET_COLS.length).toBe(10)
    expect(PIGLET_COLS[0].offsetDays).toBe(0)
    expect(PIGLET_COLS[PIGLET_COLS.length - 1].offsetDays).toBe(37)
  })
  it('every column key is unique within its own set', () => {
    expect(new Set(SOW_COLS.map((c) => c.key)).size).toBe(SOW_COLS.length)
    expect(new Set(PIGLET_COLS.map((c) => c.key)).size).toBe(PIGLET_COLS.length)
  })
})

describe('findTodayColKey', () => {
  it('picks the farrowing-day column when today IS the reference date', () => {
    expect(findTodayColKey(SOW_COLS, '2026-04-25', '2026-04-25')).toBe('farrowing')
  })
  it('picks the nearest before-farrowing column', () => {
    // 2026-03-28 is exactly 28 days before 2026-04-25 -> "4w-bf".
    expect(findTodayColKey(SOW_COLS, '2026-04-25', '2026-03-28')).toBe('4w-bf')
  })
  it('picks the nearest after-farrowing column', () => {
    // 2026-05-02 is exactly 7 days after 2026-04-25 -> "1w-af".
    expect(findTodayColKey(SOW_COLS, '2026-04-25', '2026-05-02')).toBe('1w-af')
  })
  it('works for the piglet column set relative to the farrowing date', () => {
    expect(findTodayColKey(PIGLET_COLS, '2026-04-25', '2026-04-25')).toBe('birth')
    expect(findTodayColKey(PIGLET_COLS, '2026-04-25', '2026-05-09')).toBe('d14')
  })
})

describe('groupColsByPhase', () => {
  it('collapses the 11 sow columns into 3 phase runs', () => {
    expect(groupColsByPhase(SOW_COLS)).toEqual([
      { phase: 'before', count: 5 },
      { phase: 'farrowing', count: 1 },
      { phase: 'after', count: 5 },
    ])
  })
  it('collapses the 10 piglet columns into 4 phase runs', () => {
    expect(groupColsByPhase(PIGLET_COLS)).toEqual([
      { phase: 'birth', count: 1 },
      { phase: 'early', count: 3 },
      { phase: 'mid', count: 2 },
      { phase: 'late', count: 4 },
    ])
  })
})

describe('computeGestationInfo', () => {
  const breeding = { breedingDate: '2026-01-01', expectedFarrowingDate: '2026-04-25', gestationDays: 114 }

  it('reports "before" phase while there is time left to farrowing', () => {
    const info = computeGestationInfo(breeding, false, '2026-04-01')
    expect(info.phase).toBe('before')
    expect(info.daysToFarrowing).toBe(24)
    expect(info.gestationDay).toBe(90)
  })
  it('reports "farrowing" phase exactly on the expected date', () => {
    const info = computeGestationInfo(breeding, false, '2026-04-25')
    expect(info.phase).toBe('farrowing')
    expect(info.daysToFarrowing).toBe(0)
  })
  it('reports "overdue" phase once past the expected date', () => {
    const info = computeGestationInfo(breeding, false, '2026-04-30')
    expect(info.phase).toBe('overdue')
    expect(info.daysToFarrowing).toBe(-5)
  })
  it('reports "completed" with no daysToFarrowing when viewing history', () => {
    const info = computeGestationInfo(breeding, true, '2026-05-01')
    expect(info.phase).toBe('completed')
    expect(info.daysToFarrowing).toBe(null)
  })
  it('clamps progress to 100 and gestationDay to >= 0', () => {
    const future = computeGestationInfo(breeding, true, '2025-12-01')
    expect(future.gestationDay).toBe(0)
    const overdueFar = computeGestationInfo(breeding, false, '2026-06-01')
    expect(overdueFar.progress).toBeLessThanOrEqual(100)
  })
})

describe('computePigletAgeInfo', () => {
  it('computes age in days/weeks since farrowing', () => {
    expect(computePigletAgeInfo('2026-04-01', '2026-04-15')).toEqual({ ageInDays: 14, ageInWeeks: 2 })
  })
  it('clamps to zero before the farrowing date (data edge case)', () => {
    expect(computePigletAgeInfo('2026-04-15', '2026-04-01')).toEqual({ ageInDays: 0, ageInWeeks: 0 })
  })
})
