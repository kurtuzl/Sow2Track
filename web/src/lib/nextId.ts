/**
 * Register Multiple: the next ear tag / ear notch number, and "Numbers in a
 * row" (001 to 100). Same as Mobile (core/next_id.dart).
 */

/** Adds 1 to the number at the end, keeping its zeros: S-041 → S-042,
 *  45-7 → 45-8, 099 → 100. No number at the end (a name): ''. */
export function plusOne(id: string): string {
  const m = id.trim().match(/^(.*?)(\d+)$/)
  if (!m) return ''
  return m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0')
}

/** The next number that's free — used ones skipped (and listed, so the
 *  form can say why). `used` takes a lower-cased ID. */
export function nextFreeId(id: string, used: (lowerId: string) => boolean): { id: string; skipped: string[] } {
  const skipped: string[] = []
  let next = plusOne(id)
  while (next && used(next.toLowerCase()) && skipped.length < 200) {
    skipped.push(next)
    next = plusOne(next)
  }
  return { id: next, skipped }
}

/** At most this many in one "Numbers in a row". */
export const MAX_IN_A_ROW = 200

/** "From 001 To 100" → 001, 002 … 100 (zeros kept, as long as the longer
 *  of the two). Not numbers, To before From or too many: an empty list and
 *  why. */
export function numbersInRow(from: string, to: string): { numbers: string[]; problem: 'notNumbers' | 'backwards' | 'tooMany' | null } {
  const a = from.trim()
  const b = to.trim()
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return { numbers: [], problem: a && b ? 'notNumbers' : null }
  const lo = Number(a)
  const hi = Number(b)
  if (hi < lo) return { numbers: [], problem: 'backwards' }
  if (hi - lo + 1 > MAX_IN_A_ROW) return { numbers: [], problem: 'tooMany' }
  const width = Math.max(a.length, b.length)
  return { numbers: Array.from({ length: hi - lo + 1 }, (_, i) => String(lo + i).padStart(width, '0')), problem: null }
}

/** The next `count` free numbers after `last` (for "+ Add 101 and 102"). */
export function nextFreeNumbers(last: string, count: number, used: (lowerId: string) => boolean): string[] {
  const out: string[] = []
  let n = last
  while (out.length < count && out.length < MAX_IN_A_ROW) {
    n = plusOne(n)
    if (!n) break
    if (!used(n.toLowerCase())) out.push(n)
  }
  return out
}
