import type { ButtonHTMLAttributes } from 'react'
import { useLanguage } from '../../hooks/useLanguage'
import { caretakerTone, type CaretakerTone } from '../../lib/caretakerTasks'

/** The colours of each status — pill, dot and the card's edge stripe. */
const TONE: Record<CaretakerTone, { pill: string; dot: string; stripe: string }> = {
  ok: { pill: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', stripe: 'bg-emerald-500' },
  today: { pill: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500', stripe: 'bg-amber-400' },
  late: { pill: 'border-red-200 bg-red-50 text-red-700', dot: 'bg-red-500', stripe: 'bg-red-500' },
}

/** On track (green) / Due today (amber) / N overdue (red). */
export function CaretakerStatusPill({ overdue, dueToday, testId }: { overdue: number; dueToday: number; testId?: string }) {
  const { t } = useLanguage()
  const tone = caretakerTone(overdue, dueToday)
  const text =
    tone === 'late' ? t('vaxOverdueCount', { n: overdue }) : tone === 'today' ? t('ctStatusDueToday') : t('ctStatusOnTrack')
  return (
    <span
      data-testid={testId}
      className={`flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE[tone].pill}`}
    >
      <span className={`size-1.5 rounded-full ${TONE[tone].dot}`} />
      {text}
    </span>
  )
}

/** The thin coloured edge on the left of a card — only when someone needs
 *  attention (amber due today, red overdue); on-track cards stay clean. */
export function CaretakerStripe({ overdue, dueToday }: { overdue: number; dueToday: number }) {
  if (caretakerTone(overdue, dueToday) === 'ok') return null
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-y-0 left-0 w-1 ${TONE[caretakerTone(overdue, dueToday)].stripe}`}
    />
  )
}

/** The green circle with their first letter (a soft green ring). */
export function CaretakerAvatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div
      className={`flex flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 font-semibold text-white ring-white ${
        size === 'lg' ? 'size-12 text-lg ring-4' : size === 'sm' ? 'size-8 text-sm ring-2' : 'size-10 text-base ring-4'
      }`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  )
}

const CT_BUTTON: Record<'primary' | 'secondary' | 'danger', string> = {
  primary: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700',
  secondary:
    'border border-neutral-200 bg-white text-neutral-700 shadow-sm hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 [&>svg]:text-emerald-600',
  danger: 'border border-red-200 bg-white text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700',
}

/** The card's and details' buttons — one height (36px), one radius, one icon
 *  size: green New Task, white secondary (green icon), red-outlined Remove. */
export function CtButton({
  variant = 'secondary',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  return (
    <button
      {...props}
      type={type}
      className={`inline-flex h-9 flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 [&>svg]:size-4 ${CT_BUTTON[variant]} ${className}`}
    >
      {children}
    </button>
  )
}
