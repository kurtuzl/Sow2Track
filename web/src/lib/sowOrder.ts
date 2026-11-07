import type { Boar, Sow } from './types'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Sow lists in pickers: by tag, A–Z, numbers counted (2 before 10, 105
 *  before 106), capitals ignored ("lisa" with the L's). Same as Mobile. */
export const compareSowTags = (a: Sow, b: Sow): number => collator.compare(a.tagId, b.tagId)

/** Boars the same way, by their ID. */
export const compareBoarTags = (a: Boar, b: Boar): number => collator.compare(a.boarNumber, b.boarNumber)
