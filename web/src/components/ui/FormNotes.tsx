import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

// Early warnings: shown on the form as soon as something is picked or typed,
// so a button never fails with a surprise. Red = not allowed (the button
// waits), amber = unusual (it still asks once), grey = good to know, soft
// blue with an ⓘ = helpful guidance (e.g. when it usually makes sense to
// breed her).

const TONE = {
  error: 'border-red-200 bg-red-50 text-red-700',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-neutral-200 bg-neutral-50 text-neutral-600',
  tip: 'border-blue-200 bg-blue-50 text-blue-800',
} as const

export function FieldNote({
  tone,
  testId,
  children,
}: {
  tone: keyof typeof TONE
  testId?: string
  children: ReactNode
}) {
  return (
    <div
      data-testid={testId}
      data-tone={tone}
      className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${TONE[tone]} ${tone === 'tip' ? 'flex gap-2' : ''}`}
    >
      {tone === 'tip' && <Info className="mt-0.5 size-4 flex-shrink-0 text-blue-600" aria-hidden="true" />}
      {tone === 'tip' ? <div className="min-w-0 flex-1">{children}</div> : children}
    </div>
  )
}

/** "Still needed: Sow ID, Breed" above a Save button, until they're filled.
 *  After Save was pressed ([tried]) it turns red: "Fix the fields in red". */
export function StillNeeded({ items, tried = false }: { items: string[]; tried?: boolean }) {
  const { t } = useLanguage()
  if (items.length === 0) return null
  return (
    <p
      data-testid="still-needed"
      data-tone={tried ? 'error' : undefined}
      className={`text-center text-xs ${tried ? 'font-medium text-red-600' : 'text-neutral-500'}`}
    >
      {t(tried ? 'fixFieldsInRed' : 'stillNeeded', { items: items.join(', ') })}
    </p>
  )
}

/** The reason under a field that needs fixing (same look as TextField's). */
export function FieldError({ error, testId }: { error?: string | false | null; testId?: string }) {
  if (!error) return null
  return (
    <p data-testid={testId} className="mt-1.5 text-sm text-red-600">
      {error}
    </p>
  )
}
