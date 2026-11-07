// The app language for displayed dates — kept in sync by LanguageProvider,
// so every formatDate() call follows English / Tagalog without each caller
// passing it.
let dateDisplayLanguage: 'en' | 'tl' = 'en'
export function setDateDisplayLanguage(language: 'en' | 'tl') {
  dateDisplayLanguage = language
}
/** The app language for displayed dates and timeline words. */
export function getDateDisplayLanguage(): 'en' | 'tl' {
  return dateDisplayLanguage
}

/**
 * Format a date for display: "Dec 25, 2026" (month name, so it can't be
 * misread as day/month), in the app language. Accepts `YYYY-MM-DD` or an
 * ISO timestamp (its local calendar day). Returns "—" for missing/invalid
 * values. Date INPUTS keep their own MM/DD/YYYY entry mask.
 */
export function formatDate(value: string | null | undefined): string {
  return formatDisplayDate(value, dateDisplayLanguage)
}

/** A Date's time-of-day as 12-hour clock with AM/PM, e.g. "2:05 PM". Shared
 *  by every place that shows a notification/activity timestamp's time (not
 *  just its date), so the whole app uses one consistent clock format. */
export function formatTime12h(date: Date): string {
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const period = date.getHours() >= 12 ? 'PM' : 'AM'
  const hours12 = date.getHours() % 12 || 12
  return `${hours12}:${minutes} ${period}`
}

/** A stored "HH:mm" time string (task.dueTime's own wire format — never a
 *  full Date/ISO) as 12-hour clock with AM/PM, e.g. "09:00" -> "9:00 AM",
 *  "00:00" -> "12:00 AM". Returns `value` unchanged if it isn't "HH:mm". */
export function formatTimeString12h(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) return value
  const hours = Number(match[1])
  const minutes = match[2]
  const period = hours >= 12 ? 'PM' : 'AM'
  const hours12 = hours % 12 || 12
  return `${hours12}:${minutes} ${period}`
}

/** A Date's calendar date in long form, e.g. "October 5, 2026". Used by the
 *  Dashboard header's prominent date display. */
export function formatLongDate(date: Date): string {
  if (dateDisplayLanguage === 'tl') {
    return `${FILIPINO_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
  }
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

// Full names in Tagalog (the top bar's date; same as the phone's Home).
const FILIPINO_MONTHS = ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre']
const FILIPINO_DAYS = ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado']

/** A `YYYY-MM-DD` date's short month + day, e.g. "Sep 25" — no year, for a
 *  concise inline helper (a date-range hint) where the year is implied by
 *  context. Returns "—" for a missing/invalid value, matching `formatDate`. */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '—'
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** A Date's weekday name, e.g. "Monday". Pairs with `formatLongDate` on the
 *  Dashboard header. */
export function formatWeekday(date: Date): string {
  if (dateDisplayLanguage === 'tl') return FILIPINO_DAYS[date.getDay()]
  return date.toLocaleDateString('en-US', { weekday: 'long' })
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

/** Now as `HH:mm` in Philippine time. */
export function getNowTimeString(): string {
  const d = getManilaNow()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Past due: an earlier day — or today, once its time has passed. */
export function isPastDue(date: string, time?: string | null): boolean {
  const today = getTodayString()
  if (date < today) return true
  return date === today && Boolean(time) && time! <= getNowTimeString()
}

/** Today, at a time that has already passed (forms can't plan for it). */
export function isPastTimeToday(date: string, time?: string | null): boolean {
  return date === getTodayString() && Boolean(time) && time! <= getNowTimeString()
}

/** The next full hour today (`HH:00`) — a time that hasn't passed yet. */
export function nextFullHour(): string {
  const h = getManilaNow().getHours() + 1
  return h > 23 ? '23:59' : `${String(h).padStart(2, '0')}:00`
}

/** Today as a `YYYY-MM-DD` string in Philippine time (for date inputs). */
export function getTodayString(): string {
  return toISODate(getManilaNow())
}

/** A timestamp's day in Philippine time, as `YYYY-MM-DD`. */
export function manilaDateOf(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10)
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

/** "Oct 8, 2026 · 2:35 PM" — date + time of day from an ISO timestamp. */
/** Like formatDateTime, but "Today · 9:30 AM" for today (label passed in,
 *  already translated). */
export function formatRecentDateTime(iso: string | null | undefined, todayLabel: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  return sameDay ? `${todayLabel} · ${formatTime12h(date)}` : formatDateTime(iso)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${formatDate(iso)} · ${formatTime12h(date)}`
}

/** Whole days from today (Manila) to a `YYYY-MM-DD` date — negative when it
 *  has passed, 0 for today, 1 for tomorrow. */
export function daysFromToday(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  const [ty, tm, td] = getTodayString().split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000)
}

/** "Dec 25, 2026" (app language) for a `YYYY-MM-DD` date or an ISO
 *  timestamp (its local calendar day, like formatDate); "—" when missing.
 *  Used wherever a date is shown on Sow in Gestation and Sow & Boar
 *  Management, so it can't be misread as day/month. */
export function formatDisplayDate(value: string | null | undefined, language: 'en' | 'tl'): string {
  if (!value) return '—'
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return formatReadableDate(toISODate(date), language)
}

/** Month-name date for a `YYYY-MM-DD` value in the app language —
 *  "Oct 2, 2026" (English) / Filipino month names (Tagalog). */
export function formatReadableDate(isoDate: string, language: 'en' | 'tl'): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  return new Intl.DateTimeFormat(language === 'tl' ? 'fil-PH' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}
