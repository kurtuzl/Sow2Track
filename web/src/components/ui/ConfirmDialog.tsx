import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ScrollHint } from './ScrollHint'

type Tone = 'red' | 'amber' | 'emerald' | 'blue'

// Full class names (Tailwind only keeps classes it can see written out).
const TONE: Record<Tone, { circle: string; icon: string; button: string }> = {
  red: { circle: 'bg-red-100', icon: 'text-red-600', button: 'bg-red-600 hover:bg-red-700' },
  amber: { circle: 'bg-amber-100', icon: 'text-amber-600', button: 'bg-amber-500 hover:bg-amber-600' },
  emerald: { circle: 'bg-emerald-100', icon: 'text-emerald-600', button: 'bg-emerald-600 hover:bg-emerald-700' },
  blue: { circle: 'bg-blue-100', icon: 'text-blue-600', button: 'bg-blue-600 hover:bg-blue-700' },
}

/**
 * The one "Are you sure?" box — every confirm on Web looks the same (and
 * like Mobile's `showConfirmDialog`): an icon in a coloured circle, the
 * title, a short message (plus anything extra as children), then Cancel and
 * the action button in the same colour as the icon.
 */
export function ConfirmDialog({
  icon: Icon,
  tone = 'red',
  title,
  message,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
  confirmDisabled = false,
  testId,
  confirmTestId,
  layer = 60,
  wide = false,
}: {
  icon: LucideIcon
  tone?: Tone
  title: string
  message?: ReactNode
  /** Extra content under the message (a warning, choices, a list). */
  children?: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
  confirmDisabled?: boolean
  testId?: string
  confirmTestId?: string
  /** Stacking: 70 when it opens over another popup's own confirm. */
  layer?: 60 | 70
  /** A longer form (e.g. Archive): wider, so it fits with less scrolling. */
  wide?: boolean
}) {
  const t = TONE[tone]
  return createPortal(
    <div
      className={`fixed inset-0 ${layer === 70 ? 'z-[70]' : 'z-[60]'} flex items-center justify-center bg-black/60 p-4 anim-fade`}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid={testId}
        className={`flex max-h-[90vh] w-full ${wide ? 'max-w-xl' : 'max-w-sm'} flex-col overflow-hidden rounded-2xl bg-white text-left shadow-xl anim-pop`}
      >
        {/* Only the middle scrolls: Cancel and the action stay in view. */}
        <ScrollHint className="flex items-start gap-3 px-6 pt-6">
          <div className={`flex size-10 flex-shrink-0 items-center justify-center rounded-full ${t.circle}`}>
            <Icon className={`size-5 ${t.icon}`} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="mb-1 font-semibold text-neutral-900">{title}</h3>
            {message && <div className="text-sm leading-relaxed text-neutral-500">{message}</div>}
            {children}
          </div>
        </ScrollHint>
        <div className="flex flex-shrink-0 gap-3 px-6 pb-6 pt-5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid={confirmTestId}
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${t.button}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
