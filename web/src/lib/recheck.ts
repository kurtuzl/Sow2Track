import type { RiskLevel } from './types'

/** Quick choices for when the recheck is due, in days from today. */
export const RECHECK_PRESET_DAYS = [1, 3, 7] as const

/** `YYYY-MM-DD` plus `n` days (calendar arithmetic in UTC, no time zone drift). */
export function addDaysISO(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Needs Attention: check again tomorrow; Monitor: in 3 days — never past
 *  the last allowed day (weaning). */
export function defaultRecheckDate(riskLevel: RiskLevel, today: string, lastDay: string | null): string {
  const date = addDaysISO(today, riskLevel === 'high' ? 1 : 3)
  return lastDay && date > lastDay ? lastDay : date
}
