import { describe, expect, it } from 'vitest'
import { MAX_IN_A_ROW, nextFreeId, nextFreeNumbers, numbersInRow, plusOne } from './nextId'

describe('next number', () => {
  it('adds 1 to the number at the end, keeping its zeros', () => {
    expect(plusOne('S-041')).toBe('S-042')
    expect(plusOne('45-7')).toBe('45-8')
    expect(plusOne('099')).toBe('100')
    expect(plusOne('A12')).toBe('A13')
    expect(plusOne('Bebang')).toBe('')
  })

  it('skips numbers already used, and says which', () => {
    const used = new Set(['s-042', 's-043'])
    expect(nextFreeId('S-041', (x) => used.has(x))).toEqual({ id: 'S-044', skipped: ['S-042', 'S-043'] })
    expect(nextFreeId('Luna', () => false)).toEqual({ id: '', skipped: [] })
  })
})

describe('numbers in a row', () => {
  it('001 to 100: 100 numbers with their zeros', () => {
    const { numbers, problem } = numbersInRow('001', '100')
    expect(problem).toBeNull()
    expect(numbers).toHaveLength(100)
    expect(numbers.slice(0, 2)).toEqual(['001', '002'])
    expect(numbers.at(-1)).toBe('100')
  })

  it('says what is wrong: not numbers, backwards, too many', () => {
    expect(numbersInRow('S-1', '10').problem).toBe('notNumbers')
    expect(numbersInRow('10', '5').problem).toBe('backwards')
    expect(numbersInRow('1', String(MAX_IN_A_ROW + 1)).problem).toBe('tooMany')
    expect(numbersInRow('', '').problem).toBeNull()
  })

  it('"Add 101 and 102": the next free ones after the last', () => {
    const used = new Set(['101'])
    expect(nextFreeNumbers('100', 2, (x) => used.has(x))).toEqual(['102', '103'])
  })
})
