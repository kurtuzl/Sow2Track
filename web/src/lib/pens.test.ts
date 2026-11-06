import { describe, it, expect } from 'vitest'
import { NO_PEN, farmPens, farrowingPenOf, groupByPen, inPen, penToSave, suggestPens } from './pens'

describe('pens', () => {
  it('the farm\'s pens: each once (capitals / spaces ignored), A–Z with numbers counted', () => {
    expect(farmPens(['Pen 10', 'pen 2', 'Pen 2', '', null, 'Farrowing pen', 'Pen  2'])).toEqual(['Farrowing pen', 'Pen 10', 'pen 2'].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })))
    expect(farmPens(['Pen 10', 'Pen 2'])).toEqual(['Pen 2', 'Pen 10'])
  })

  it('typed like a farm pen: saved in its spelling; suggestions find "pen2" → Pen 2', () => {
    expect(penToSave(' pen 2 ', ['Pen 2'])).toBe('Pen 2')
    expect(penToSave('Pen 5', ['Pen 2'])).toBe('Pen 5')
    expect(suggestPens('pen2', ['Pen 2', 'Pen 10', 'Boar pen'])).toEqual(['Pen 2'])
    expect(suggestPens('', ['Pen 2'])).toEqual(['Pen 2'])
  })

  it('filter and grouping: "No pen" last; a farrowing pen picked first when moving', () => {
    expect(inPen('Pen 2', '')).toBe(true)
    expect(inPen('pen 2', 'Pen 2')).toBe(true)
    expect(inPen('', NO_PEN)).toBe(true)
    expect(inPen('Pen 2', NO_PEN)).toBe(false)
    const g = groupByPen([{ p: 'Pen 10' }, { p: '' }, { p: 'Pen 2' }, { p: 'pen 2' }], (x) => x.p)
    expect(g.map((x) => [x.pen, x.items.length])).toEqual([['Pen 2', 2], ['Pen 10', 1], ['', 1]])
    expect(farrowingPenOf(['Pen 1', 'Farrowing pen 1'])).toBe('Farrowing pen 1')
    expect(farrowingPenOf(['Pen 1'])).toBe('')
  })
})
