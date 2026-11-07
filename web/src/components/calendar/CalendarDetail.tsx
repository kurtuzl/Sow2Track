import type { ComponentType, ReactNode } from 'react'
import { ArrowRight, X, type LucideIcon } from 'lucide-react'
import { ScrollHint } from '../ui/ScrollHint'

/**
 * The one layout every Calendar detail window uses (vaccine / care, task,
 * heat check, expected farrowing), so they read the same:
 *   header  — who (the sow, else the item) + what, in its category colour
 *   strip   — when + its status
 *   body    — a simple list: label left, value right (scrolls if long)
 *   footer  — always visible: [Delete]   [Close] [Edit] [main action]
 */
export function CalendarDetail({
  icon: Icon,
  iconClass,
  iconBg,
  title,
  subtitle,
  subtitleClass,
  when,
  status,
  children,
  footerLeft,
  footer,
  footerNote,
  onClose,
}: {
  icon: ComponentType<{ className?: string }>
  iconClass: string
  iconBg: string
  title: string
  subtitle: ReactNode
  subtitleClass: string
  /** The date (or date range) it's for. */
  when: ReactNode
  /** Its status chip (see StatusChip). */
  status?: ReactNode
  children?: ReactNode
  /** A quiet destructive action, bottom-left (e.g. Delete). */
  footerLeft?: ReactNode
  /** The buttons, bottom-right: Close, Edit, then the main action last. */
  footer: ReactNode
  /** Why the main action can't be done yet — under the buttons. */
  footerNote?: ReactNode
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        data-testid="calendar-detail"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl anim-pop"
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-100 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex size-10 flex-shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
              <Icon className={`size-5 ${iconClass}`} />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-neutral-900">{title}</h3>
              <p className={`truncate text-sm font-medium ${subtitleClass}`}>{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close window"
            onClick={onClose}
            className="flex-shrink-0 rounded-full p-2 transition-colors hover:bg-neutral-100"
          >
            <X className="size-5 text-neutral-500" />
          </button>
        </div>

        <ScrollHint className="space-y-4 px-6 py-5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-track]:bg-transparent" style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}>
          <div
            data-testid="calendar-detail-when"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 ${iconBg}`}
          >
            <span className="text-base font-semibold text-neutral-900">{when}</span>
            {status}
          </div>
          {children}
        </ScrollHint>

        <div className="flex-shrink-0 border-t border-neutral-100 px-6 py-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {footerLeft && <div className="mr-auto">{footerLeft}</div>}
            {footer}
          </div>
          {footerNote && <p className="mt-2 text-right text-xs text-neutral-500">{footerNote}</p>}
        </div>
      </div>
    </div>
  )
}

/** Status chip for the "when" strip. */
export function StatusChip({
  tone,
  icon: Icon,
  children,
  testId,
  label,
}: {
  tone: 'done' | 'overdue' | 'soon' | 'planned' | 'info'
  icon?: LucideIcon
  children: ReactNode
  testId?: string
  /** Accessible name (e.g. "Status"). */
  label?: string
}) {
  const cls = {
    done: 'bg-emerald-100 text-emerald-700',
    overdue: 'bg-red-100 text-red-700',
    soon: 'bg-amber-100 text-amber-800',
    planned: 'bg-white text-neutral-700 ring-1 ring-inset ring-neutral-200',
    info: 'bg-blue-100 text-blue-700',
  }[tone]
  return (
    <span
      data-testid={testId}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}
    >
      {Icon && <Icon className="size-3.5 flex-shrink-0" />}
      {children}
    </span>
  )
}

/** The details list: one row per fact, label left, value right. */
export function DetailList({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <dl data-testid={testId} className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
      {children}
    </dl>
  )
}

export function DetailRow({
  label,
  children,
  testId,
  valueClass = 'font-semibold text-neutral-900',
}: {
  label: string
  children: ReactNode
  testId?: string
  valueClass?: string
}) {
  return (
    <div data-testid={testId} className="grid grid-cols-[8.5rem_1fr] gap-3 px-4 py-2.5 text-sm">
      <dt className="text-neutral-500">{label}</dt>
      <dd className={`min-w-0 break-words ${valueClass}`}>{children}</dd>
    </div>
  )
}

/** "Open in Breeding & Farrowing →" — under the details: her page, just
 *  her, with "← Back to Calendar". */
export function OpenInLink({ label, onClick, testId }: { label: string; onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-900"
    >
      {label}
      <ArrowRight className="size-4" aria-hidden="true" />
    </button>
  )
}
