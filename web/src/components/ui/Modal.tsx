import { createPortal } from 'react-dom'
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { LanguageContext } from '../../context/language-context'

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
// A long window says so (same as the Health windows' ScrollHint): a soft
// white fade at the bottom with "↓ More below" while there's more — tap it
// to scroll down — just above the buttons kept at the bottom (ModalFooter).
export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'lg',
  animated = true,
  children,
}: ModalProps) {
  // Its words (English when shown without the language, e.g. in a test).
  const moreBelow = useContext(LanguageContext)?.t('moreBelow') ?? '↓ More below'
  const scroller = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(false)
  const [footer, setFooter] = useState(0)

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

  // Is there more below? (Also when the content grows: a box opens, a list.)
  const update = useCallback(() => {
    const el = scroller.current
    if (!el) return
    setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8)
    setFooter(el.querySelector<HTMLElement>('[data-testid="modal-footer"]')?.offsetHeight ?? 0)
  }, [])
  useEffect(() => {
    if (!open) return
    const el = scroller.current
    if (!el) return
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    watch?.observe(el)
    for (const child of Array.from(el.children)) watch?.observe(child)
    const changes = new MutationObserver(update)
    changes.observe(el, { childList: true, subtree: true })
    update()
    return () => {
      watch?.disconnect()
      changes.disconnect()
    }
  }, [open, update])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`relative w-full overflow-hidden rounded-2xl bg-white shadow-2xl ${
          size === '3xl' ? 'max-w-3xl' : size === '2xl' ? 'max-w-2xl' : 'max-w-lg'
        }${animated ? ' anim-pop' : ''}`}
      >
        <div
          ref={scroller}
          onScroll={update}
          className="max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent"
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
        {/* More below: a soft fade and "↓ More below" (above the buttons). */}
        <div
          aria-hidden="true"
          style={{ bottom: footer, background: 'linear-gradient(rgba(255,255,255,0), #fff 85%)' }}
          className={`pointer-events-none absolute inset-x-0 z-20 h-16 transition-opacity duration-200 ${
            below ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <button
          type="button"
          data-testid="modal-more-below"
          tabIndex={below ? 0 : -1}
          aria-hidden={!below}
          style={{ bottom: footer + 10 }}
          onClick={() => scroller.current?.scrollBy({ top: scroller.current.clientHeight * 0.7, behavior: 'smooth' })}
          className={`absolute left-1/2 z-20 -translate-x-1/2 rounded-full border border-neutral-200 bg-white px-3 py-[5px] text-xs font-semibold text-neutral-700 shadow-[0_4px_12px_-4px_rgba(0,0,0,0.25)] transition-opacity duration-200 ${
            below ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {moreBelow}
        </button>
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
