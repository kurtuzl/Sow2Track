import { createPortal } from 'react-dom'
import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  /** Panel max width. Defaults to `lg`; `2xl` matches the Figma Farrowing
   *  Result modal; `3xl` matches the Figma Make Caretaker Details modal
   *  (`max-w-3xl`), was used by the old Caretaker Details modal. */
  size?: 'lg' | '2xl' | '3xl'
  /** Pops in like the login screens' windows (every window does; false:
   *  appears at once). */
  animated?: boolean
  children: ReactNode
}

// Layout matches the Figma Make `AddSowModal`:
// overlay `bg-black/50`, panel `rounded-2xl max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto`,
// header `px-6 py-4 border-b`, `rounded-full` close button. The body owns its own padding.
export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'lg',
  animated = true,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white shadow-2xl [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent ${
          size === '3xl' ? 'max-w-3xl' : size === '2xl' ? 'max-w-2xl' : 'max-w-lg'
        }${animated ? ' anim-pop' : ''}`}
        style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-neutral-200 bg-white px-6 py-4">
          <div>
            <h2 id="modal-title" className="text-xl font-semibold text-neutral-900">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-sm text-neutral-500">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** A form's buttons, kept visible at the bottom of a long modal (the body
 *  scrolls behind it). Put it last in the modal body; `inset` matches the
 *  body's padding (p-6 → 6, py-5 → 5). */
export function ModalFooter({ children, inset = 6 }: { children: ReactNode; inset?: 5 | 6 }) {
  return (
    <div
      data-testid="modal-footer"
      className={`sticky bottom-0 z-10 mt-2 space-y-2 border-t border-neutral-200 bg-white px-6 py-4 ${
        inset === 5 ? '-mx-6 -mb-5' : '-mx-6 -mb-6'
      }`}
    >
      {children}
    </div>
  )
}
