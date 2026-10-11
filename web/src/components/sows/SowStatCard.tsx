import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

export type StatTone =
  | 'emerald'
  | 'blue'
  | 'purple'
  | 'neutral'
  | 'amber'
  | 'red'
  | 'teal'
  | 'pink'

interface SowStatCardProps {
  icon: LucideIcon
  label: string
  value: number
  caption: string
  tone: StatTone
  className?: string
  /** When set, the card renders as a link to this route with hover/focus
   *  affordance instead of a static display card. */
  to?: string
}

// Mirrors the summary cards on the Figma Make Sow Management screen
// (`src/app/components/pages/SowProfile.tsx`).
const TONES: Record<
  StatTone,
  { card: string; icon: string; label: string; value: string; caption: string }
> = {
  pink: {
    card: 'bg-pink-50 border-pink-200',
    icon: 'text-pink-600',
    label: 'text-pink-700',
    value: 'text-pink-700',
    caption: 'text-pink-600',
  },
  emerald: {
    card: 'bg-emerald-50 border-emerald-200',
    icon: 'text-emerald-600',
    label: 'text-emerald-700',
    value: 'text-emerald-700',
    caption: 'text-emerald-600',
  },
  blue: {
    card: 'bg-blue-50 border-blue-200',
    icon: 'text-blue-600',
    label: 'text-blue-700',
    value: 'text-blue-700',
    caption: 'text-blue-600',
  },
  purple: {
    card: 'bg-purple-50 border-purple-200',
    icon: 'text-purple-600',
    label: 'text-purple-700',
    value: 'text-purple-700',
    caption: 'text-purple-600',
  },
  neutral: {
    card: 'bg-neutral-50 border-neutral-200',
    icon: 'text-neutral-500',
    label: 'text-neutral-600',
    value: 'text-neutral-700',
    caption: 'text-neutral-500',
  },
  amber: {
    card: 'bg-amber-50 border-amber-200',
    icon: 'text-amber-600',
    label: 'text-amber-700',
    value: 'text-amber-700',
    caption: 'text-amber-600',
  },
  red: {
    card: 'bg-red-50 border-red-200',
    icon: 'text-red-600',
    label: 'text-red-700',
    value: 'text-red-700',
    caption: 'text-red-600',
  },
  teal: {
    card: 'bg-teal-50 border-teal-200',
    icon: 'text-teal-600',
    label: 'text-teal-700',
    value: 'text-teal-700',
    caption: 'text-teal-600',
  },
}

export function SowStatCard({
  icon: Icon,
  label,
  value,
  caption,
  tone,
  className = '',
  to,
}: SowStatCardProps) {
  const t = TONES[tone]
  const content = (
    <>
      <div className="mb-2 flex items-center gap-2">
        <Icon className={`size-5 ${t.icon}`} />
        <span className={`text-xs font-medium ${t.label}`}>{label}</span>
      </div>
      <div className={`text-3xl font-bold ${t.value}`}>{value}</div>
      <div className={`mt-1 text-xs ${t.caption}`}>{caption}</div>
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        className={`block rounded-xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${t.card} ${className}`}
      >
        {content}
      </Link>
    )
  }

  return <div className={`rounded-xl border p-4 ${t.card} ${className}`}>{content}</div>
}
