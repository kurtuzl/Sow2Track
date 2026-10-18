import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { categoryConfig } from '../../lib/taskCategories'
import { SowHeadIcon } from '../icons/PigIcons'

// The pieces every task card is built from, so all cards read the same:
//   title ·································· [status] ✎ 🗑
//   [kind] [🐷 sow] [who]          ← line 1
//   📅 when                         ← line 2
//   a short note (only if needed)   ← line 3
//   ─────────────────────────────
//   [main button]          link ›   ← footer (only if there's something to do)

/** The sow a task is for: soft leaf green with the sow head (pink is Care, the
 *  greens are Expected Farrowing / Health Assessment). */
export function SowTag({ label, truncate = false }: { label: string; /** Long IDs end in "…". */ truncate?: boolean }) {
  return (
    <span
      data-testid="sow-tag"
      title={truncate ? label : undefined}
      className={`inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ${
        truncate ? 'min-w-0 max-w-[10rem]' : ''
      }`}
    >
      <SowHeadIcon className="size-3.5 flex-shrink-0" aria-hidden="true" />
      {truncate ? <span className="truncate">{label}</span> : label}
    </span>
  )
}

/** The kind of work (every card has one — General too). */
export function KindChip({ category }: { category: string }) {
  const { t } = useLanguage()
  const cfg = categoryConfig(category)
  return (
    <span
      data-testid="kind-chip"
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${cfg.badgeClass}`}
    >
      <cfg.Icon className="size-3 flex-shrink-0" aria-hidden="true" />
      {t(cfg.labelKey)}
    </span>
  )
}

export type CardStatus = 'overdue' | 'due-today' | 'upcoming' | 'completed' | 'ended'

const STATUS_PILL: Partial<
  Record<CardStatus, { cls: string; key: 'overdueBadge' | 'filterDueToday' | 'filterCompleted' | 'vaxNotDoneCycleEnded' }>
> = {
  ended: { cls: 'border-neutral-200 bg-neutral-100 text-neutral-600', key: 'vaxNotDoneCycleEnded' },
  overdue: { cls: 'border-red-200 bg-red-50 text-red-700', key: 'overdueBadge' },
  'due-today': { cls: 'border-amber-200 bg-amber-50 text-amber-700', key: 'filterDueToday' },
  completed: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', key: 'filterCompleted' },
}

/** Overdue / Due Today / Done, beside the title (Upcoming: nothing). */
export function StatusPill({ status }: { status: CardStatus }) {
  const { t } = useLanguage()
  const pill = STATUS_PILL[status]
  if (!pill) return null
  return (
    <span
      data-testid="status-pill"
      className={`mt-0.5 flex-shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pill.cls}`}
    >
      {t(pill.key)}
    </span>
  )
}

/** The bottom of a card: one main button on the left, a link on the right. */
export function CardFooter({ action, link }: { action?: ReactNode; link?: ReactNode }) {
  if (!action && !link) return null
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3">
      <div className="flex items-center gap-2">{action}</div>
      {link}
    </div>
  )
}

/** "Open in … ›" on the right of the footer. */
export function FooterLink({ onClick, testId, children }: { onClick: () => void; testId?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="ml-auto flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
    >
      {children}
      <ChevronRight className="size-3.5" aria-hidden="true" />
    </button>
  )
}

/** The main green button in the footer. */
export function FooterButton({
  onClick,
  disabled,
  testId,
  icon,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  testId?: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {icon}
      {children}
    </button>
  )
}
