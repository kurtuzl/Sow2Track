// A farm's pens — typed on each sow and boar ("Pen / cage"). Same pen = same
// letters, ignoring capitals and spaces ("pen 2" = "Pen 2"). Same as Mobile.

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** How two pens are matched: no capitals, single spaces. */
export const penKey = (pen: string | null | undefined): string => (pen ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/** A–Z, numbers counted (Pen 2 before Pen 10). */
export const comparePens = (a: string, b: string): number => collator.compare(a, b)

/** The farm's pens, each once (its first spelling), sorted. */
export function farmPens(pens: (string | null | undefined)[]): string[] {
  const byKey = new Map<string, string>()
  for (const p of pens) {
    const k = penKey(p)
    if (k && !byKey.has(k)) byKey.set(k, p!.trim())
  }
  return [...byKey.values()].sort(comparePens)
}

/** The farm's own spelling of [typed], when it is one of its pens. */
export const samePen = (typed: string, pens: string[]): string | null => pens.find((p) => penKey(p) === penKey(typed)) ?? null

/** A typed pen saved in the farm's own spelling ("pen 2" → "Pen 2"). */
export const penToSave = (typed: string, pens: string[]): string => samePen(typed, pens) ?? typed.trim()

/** Pens to suggest while typing: all of them, or those that look like it
 *  ("pen2" finds "Pen 2"). */
export function suggestPens(typed: string, pens: string[]): string[] {
  const loose = (s: string) => penKey(s).replace(/[^a-z0-9]/g, '')
  const q = loose(typed)
  return q ? pens.filter((p) => loose(p).includes(q)) : pens
}

/** The pen filter: '' = all pens, NO_PEN = sows with none, else that pen. */
export const NO_PEN = '__none'
export const inPen = (pen: string | null | undefined, filter: string): boolean =>
  !filter || (filter === NO_PEN ? !penKey(pen) : penKey(pen) === penKey(filter))

/** Items grouped by pen, pens sorted, "no pen" (name '') last. */
export function groupByPen<T>(items: T[], penOf: (item: T) => string | null | undefined): { pen: string; items: T[] }[] {
  const groups = new Map<string, { pen: string; items: T[] }>()
  for (const item of items) {
    const raw = (penOf(item) ?? '').trim()
    const k = penKey(raw)
    if (!groups.has(k)) groups.set(k, { pen: raw, items: [] })
    groups.get(k)!.items.push(item)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : comparePens(a, b)))
    .map(([, g]) => g)
}

/** "Which pen is she in now?" when she's moved to farrow: a farrowing pen
 *  if the farm has one, else '' (keep her pen). */
export const farrowingPenOf = (pens: string[]): string =>
  pens.find((p) => /farrow|paanakan|panganganak/i.test(p)) ?? ''

// Per-device conveniences (work without storage).
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not saved: it just starts as before next time.
  }
}
const GROUP_KEY = 'sow2track.groupByPen'
/** "Group by pen" — on unless switched off on this device. */
export const groupByPenOn = (): boolean => read(GROUP_KEY) !== 'off'
export const setGroupByPenOn = (on: boolean) => write(GROUP_KEY, on ? 'on' : 'off')
/** The Pen filter of one page, remembered on this device. */
export const savedPenFilter = (page: string): string => read(`sow2track.penFilter.${page}`) ?? ''
export const savePenFilter = (page: string, value: string) => write(`sow2track.penFilter.${page}`, value)
