import { describe, it, expect } from 'vitest'
import { heatTaskOpenUntil, heatWindowEntries } from './heatCalendar'
import { addDays, type PregnancyCheck } from './pregnancyCheck'

const BRED = '2026-09-21'
const day = (n: number) => addDays(BRED, n)
const breeding = (over: Record<string, unknown> = {}) => ({
  id: 'b1', sowId: 's1', sowNumber: 'BELLA', breedingDate: BRED, completed: false, pregnancyStatus: 'pending', ...over,
})
const check = (n: number, result: PregnancyCheck['result']): PregnancyCheck => ({
  id: `c${n}`, breedingId: 'b1', sowId: 's1', attemptDate: BRED, checkDate: day(n), day: n,
  method: 'boar', result, notes: '', checkedByUid: null, checkedByRole: 'Owner', checkedByName: 'Kurt', createdAt: '',
})

describe('heatWindowEntries — the calendar\'s heat check windows', () => {
  it('a bred sow waiting: each window once (the calendar draws it over its days)', () => {
    const out = heatWindowEntries([breeding()], [], new Set(), day(10))
    expect(out.map((e) => [e.round, e.state, e.date, e.from, e.to])).toEqual([
      [1, 'upcoming', day(18), day(18), day(24)],
      [2, 'upcoming', day(38), day(38), day(45)],
    ])
  })

  it('a late Heat Check task: still time while her window is open, then truly overdue', () => {
    const task = { sowId: 's1', completed: false }
    expect(heatTaskOpenUntil(task, [breeding()], [], day(22))).toBe(day(24))
    expect(heatTaskOpenUntil(task, [breeding()], [], day(30))).toBeNull()
    expect(heatTaskOpenUntil({ ...task, completed: true }, [breeding()], [], day(22))).toBeNull()
  })

  it('in her window: "due"; past it unchecked: "missed" on the last day', () => {
    expect(heatWindowEntries([breeding()], [], new Set(), day(20))[0].state).toBe('due')
    const late = heatWindowEntries([breeding()], [], new Set(), day(26))[0]
    expect([late.state, late.date]).toEqual(['missed', day(24)])
  })

  it('a recorded check shows done on its day, with what was found', () => {
    const [first, second] = heatWindowEntries([breeding()], [check(21, 'no-heat')], new Set(), day(22))
    expect([first.state, first.date, first.doneKey, first.doneDay]).toEqual(['done', day(21), 'heatRowNoHeat', 21])
    expect(second.state).toBe('upcoming')
  })

  it('a sow with an open Heat Check task: the task shows instead (no duplicate)', () => {
    const out = heatWindowEntries([breeding()], [check(21, 'no-heat')], new Set(['s1']), day(22))
    expect(out.map((e) => e.state)).toEqual(['done'])
  })

  it('after the decision: only her recorded checks stay; farrowed: nothing', () => {
    const unsuccessful = heatWindowEntries(
      [breeding({ pregnancyStatus: 'unsuccessful' })], [check(20, 'heat')], new Set(), day(30),
    )
    expect(unsuccessful.map((e) => [e.state, e.bad])).toEqual([['done', true]])
    expect(heatWindowEntries([breeding({ completed: true })], [check(20, 'no-heat')], new Set(), day(30))).toEqual([])
  })
})
