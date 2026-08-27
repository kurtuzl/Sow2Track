/**
 * Format a date as MM/DD/YYYY — matches the Figma Make prototype's
 * `formatDate` (src/app/utils/dateUtils.ts). Returns "—" for missing/invalid
 * values.
 */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'

  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'

  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}/${day}/${date.getFullYear()}`
}

/** A Date whose local fields are "now" in the Philippines (UTC+8). */
export function getManilaNow(): Date {
  const now = new Date()
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000
  return new Date(utcMs + 8 * 3_600_000)
}

/** Philippine "today" at 00:00 — the reference point for gestation math. */
export function getManilaToday(): Date {
  const d = getManilaNow()
  d.setHours(0, 0, 0, 0)
  return d
}

/** Today as a `YYYY-MM-DD` string in Philippine time (for date inputs). */
export function getTodayString(): string {
  return toISODate(getManilaNow())
}

/** Serialise a Date's local calendar day as `YYYY-MM-DD`. */
export function toISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Parse a `YYYY-MM-DD` string to a local Date at midnight (timezone-safe). */
export function parseISODate(value: string): Date {
  return new Date(`${value}T00:00:00`)
}
