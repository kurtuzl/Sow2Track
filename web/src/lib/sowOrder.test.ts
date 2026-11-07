import { describe, it, expect } from 'vitest'
import { compareBoarTags, compareSowTags } from './sowOrder'
import type { Sow } from './types'

const sow = (tagId: string) => ({ tagId }) as Sow

describe('compareSowTags', () => {
  it('A–Z, numbers counted, capitals ignored', () => {
    const tags = ['TEST-CHECK-LATE', '10', 'lisa', '2', 'FINAL SOW', '106', 'Jennie', '105', 'Sow 10', 'Sow 9']
    expect(tags.map(sow).sort(compareSowTags).map((s) => s.tagId)).toEqual([
      '2', '10', '105', '106', 'FINAL SOW', 'Jennie', 'lisa', 'Sow 9', 'Sow 10', 'TEST-CHECK-LATE',
    ])
  })
})

describe('compareBoarTags', () => {
  it('boars the same way: numbers counted, then names', () => {
    const boars = ['B-10', 'Max', 'B-2', '001'].map((boarNumber) => ({ boarNumber }) as import('./types').Boar)
    expect(boars.sort(compareBoarTags).map((b) => b.boarNumber)).toEqual(['001', 'B-2', 'B-10', 'Max'])
  })
})
