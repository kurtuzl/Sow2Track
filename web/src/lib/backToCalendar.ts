/** Opened from a Calendar card ("Open in …"): the page shows just that sow
 *  (or task) and "← Back to Calendar", which returns to the same day. */
export interface BackToCalendar {
  /** The card's day, YYYY-MM-DD — the Calendar opens on it. */
  date: string
}

/** The Calendar's own state for coming back: that month, that day open. */
export function calendarReturnState(back: BackToCalendar): { openDate: string } {
  return { openDate: back.date }
}
