// Calendar event text uses each category's textClass on its pale bgClass —
// it must stay as readable as the matching filter tab (Health Monitoring was
// a too-light amber-500 on amber-50).

import { describe, it, expect } from 'vitest'
import { categoryConfig, tabClasses } from './taskCategories'

describe('category text colours', () => {
  it('Health Monitoring events use the same amber as their filter tab', () => {
    expect(categoryConfig('health-monitoring').textClass).toBe('text-amber-600')
    expect(tabClasses('health-monitoring', false)).toContain('text-amber-600')
  })

  it('no coloured category uses a lighter-than-600 text shade', () => {
    for (const key of ['farrowing', 'feeding', 'cleaning', 'health-monitoring', 'vaccine', 'medication', 'practice']) {
      const shade = Number(categoryConfig(key).textClass.match(/-(\d{3})$/)?.[1])
      expect(shade, key).toBeGreaterThanOrEqual(600)
    }
  })
})
