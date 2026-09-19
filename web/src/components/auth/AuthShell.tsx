import type { ReactNode } from 'react'
import { LanguageToggle } from './LanguageToggle'

interface AuthShellProps {
  children: ReactNode
  /** Extra classes for the white card (e.g. `text-center` for the "sent" state). */
  cardClassName?: string
}

// Matches the Figma Make auth card (`src/app/components/auth/Login.tsx`):
// diagonal emerald gradient background, centred `max-w-md` white card with
// `rounded-2xl shadow-xl border p-8`. Screen-specific header + footer content is
// supplied by each page as children.
export function AuthShell({ children, cardClassName = '' }: AuthShellProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-emerald-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-4 flex justify-center">
          <LanguageToggle />
        </div>
        <div
          className={`rounded-2xl border border-neutral-200 bg-white p-8 shadow-xl ${cardClassName}`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
