// Calendar event text uses each category's textClass on its pale bgClass —
// it must stay as readable as the matching filter tab (Health Monitoring was
// a too-light amber-500 on amber-50).

import { describe, it, expect } from 'vitest'
import { categoryConfig, tabClasses } from './taskCategories'

describe('category text colours', () => {
  it('Heat Check is yellow, Health Assessment deep green (#047857), Expected Farrowing green, Farm Task cyan; chips have a border in that colour', () => {
    expect(categoryConfig('heat-check').textClass).toBe('text-amber-700')
    expect(categoryConfig('health-monitoring').dotClass).toBe('bg-emerald-700')
    expect(categoryConfig('expected-farrowing').dotClass).toBe('bg-emerald-500')
    expect(categoryConfig('general').textClass).toBe('text-cyan-700')
    expect(tabClasses('heat-check', false)).toContain('border-amber-200')
    expect(tabClasses('farm', true)).toContain('bg-cyan-600')
  })

  it('no coloured category uses a lighter-than-600 text shade', () => {
    for (const key of ['feeding', 'cleaning', 'health-monitoring', 'vaccine', 'medication', 'practice']) {
      const shade = Number(categoryConfig(key).textClass.match(/-(\d{3})$/)?.[1])
      expect(shade, key).toBeGreaterThanOrEqual(600)
    }
  })

  it('every everyday kind — General, Cleaning, Feeding, old Farrowing — reads as Farm Task', () => {
    for (const key of ['general', 'cleaning', 'feeding', 'farrowing', 'assisted-farrowing']) {
      expect(categoryConfig(key).labelKey, key).toBe('kindFarmTask')
    }
  })
})
