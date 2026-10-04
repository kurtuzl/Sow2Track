import type { ReactNode } from 'react'
import { LanguageToggle } from './LanguageToggle'

interface AuthShellProps {
  children: ReactNode
  /** Extra classes for the white card (e.g. `text-center` for the "sent" state). */
  cardClassName?: string
}

// Shared shell for every auth screen (Login, Sign Up, Forgot/Reset Password,
// Check Your Email): the pig-farm photo (`docs/pigBG.jpg`, served from
// `/pigBG.jpg`) as a fixed full-viewport background with a soft Sow2Track
// green tint, and a compact centred white card on top. The background is
// `fixed` (not part of the scrolling content) so a taller card — e.g. Sign
// Up — scrolls naturally without dragging or clipping the photo.
export function AuthShell({ children, cardClassName = '' }: AuthShellProps) {
  return (
    <div className="relative min-h-screen">
      <div
        className="fixed -inset-2 -z-10 bg-cover bg-center blur-[2px] brightness-95"
        style={{ backgroundImage: "url('/pigBG.jpg')", backgroundPosition: 'center 65%' }}
      />
      {/* A single Sow2Track-green wash, kept subtle — enough to clearly tint
          the photo (rather than a near-white fog) while the pigs/farm scene
          stays recognizable underneath. Combined with the slight blur +
          brightness dip above, this quiets the photo down so it reads as
          backdrop, not focal point — the white login card (its own
          z-index-stacked layer, untouched by either) stays the clear focal
          point either way. */}
      <div className="fixed inset-0 -z-10 bg-emerald-700/20" />

      <div className="flex min-h-screen items-center justify-center overflow-y-auto px-4 py-8">
        <div className="w-full max-w-[420px] -translate-y-7 py-2">
          <div className="mb-2.5 flex justify-center">
            <LanguageToggle />
          </div>
          <div
            className={`rounded-3xl border border-neutral-200/70 bg-white p-6 shadow-xl shadow-emerald-950/10 ${cardClassName}`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
