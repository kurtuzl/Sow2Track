import type { ReactNode } from 'react'
import { useLanguage } from '../../hooks/useLanguage'

// Early warnings: shown on the form as soon as something is picked or typed,
// so a button never fails with a surprise. Red = not allowed (the button
// waits), amber = unusual (it still asks once), grey = good to know.

const TONE = {
  error: 'border-red-200 bg-red-50 text-red-700',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-neutral-200 bg-neutral-50 text-neutral-600',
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
    <p data-testid={testId} data-tone={tone} className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${TONE[tone]}`}>
      {children}
    </p>
  )
}

/** "Still needed: Sow ID, Breed" above a Save button, until they're filled. */
export function StillNeeded({ items }: { items: string[] }) {
  const { t } = useLanguage()
  if (items.length === 0) return null
  return (
    <p data-testid="still-needed" className="text-center text-xs text-neutral-500">
      {t('stillNeeded', { items: items.join(', ') })}
    </p>
  )
}
