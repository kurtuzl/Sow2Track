import type { VaxSowOption } from '../components/sowCondition/vaccination/VaxSowPicker'

const STAGE_ORDER = { gestation: 0, lactating: 1, nursing: 2, none: 3 } as const

/**
 * Select Sow order — the sow that needs you soonest first:
 *   1. care to do: most overdue first, then most due soon;
 *   2. then by stage (In Gestation, After Farrowing, Not in Gestation);
 *   3. then the nearest event: the highest day first (closest to farrowing /
 *      weaning); sows with no day, by tag.
 * The page opens on the first one. Same as Mobile.
 */
export function compareVaxSows(a: VaxSowOption, b: VaxSowOption): number {
  return (
    b.overdue - a.overdue ||
    b.dueSoon - a.dueSoon ||
    STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] ||
    (b.day ?? -1) - (a.day ?? -1) ||
    a.tagId.localeCompare(b.tagId)
  )
}

// The sow you were on in Vaccination & Care, for this browser session —
// a per-viewer convenience only (works without it).
const LAST_VAX_SOW_KEY = 'sow2track.vaxLastSow'
export function lastVaxSow(): string | null {
  try {
    return sessionStorage.getItem(LAST_VAX_SOW_KEY)
  } catch {
    return null
  }
}
export function rememberVaxSow(sowId: string): void {
  try {
    sessionStorage.setItem(LAST_VAX_SOW_KEY, sowId)
  } catch {
    // ignore — just not remembered
  }
}
