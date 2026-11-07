import { CalendarDays } from 'lucide-react'
import { NotificationBell } from '../notifications/NotificationBell'
import { formatLongDate, formatWeekday, getManilaNow } from '../../lib/dates'
import { useContext } from 'react'
import { LanguageContext } from '../../context/language-context'

// Matches the Figma Make desktop header (`src/app/components/Layout.tsx`):
// today's date on the left (Philippine time — what "Due today" and "Day 4 of
// 114" count from), notification bell on the right (Phase 4). The page name
// is the page's own heading, and Sow2Track is in the sidebar.
export function Topbar() {
  // Redraw when the language changes (the date has Tagalog names too).
  useContext(LanguageContext)
  const now = getManilaNow()
  return (
    <header className="flex flex-shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-8 py-3.5">
      <p data-testid="topbar-date" className="flex items-center gap-2 text-base font-semibold text-neutral-900">
        <CalendarDays className="size-4 text-emerald-600" />
        {formatWeekday(now)}, {formatLongDate(now)}
      </p>

      <NotificationBell />
    </header>
  )
}
