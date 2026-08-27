import { Bell } from 'lucide-react'

// Matches the Figma Make desktop header (`src/app/components/Layout.tsx`):
// page title on the left, notification bell on the right. Notifications are a
// later slice, so the bell is presentational only (no count, no modal).
export function Topbar({ title }: { title: string }) {
  return (
    <header className="flex flex-shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-8 py-3.5">
      <h1 className="text-base font-semibold text-neutral-900">{title}</h1>

      <button
        type="button"
        aria-label="Notifications"
        className="relative rounded-xl p-2 text-neutral-600 transition-colors hover:bg-neutral-100"
      >
        <Bell className="size-5" />
      </button>
    </header>
  )
}
