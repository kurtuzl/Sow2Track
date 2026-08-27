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
