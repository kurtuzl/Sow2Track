import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { LanguageContext } from '../../context/language-context'

/** A window's scrolling part that shows it scrolls: a soft white fade at the
 *  bottom with "↓ More below" while there's more (tap it to scroll down),
 *  and a thin line with a light shadow at the top once scrolled down. */
export function ScrollHint({
  children,
  className = '',
  testId,
  style,
}: {
  children: React.ReactNode
  className?: string
  testId?: string
  style?: React.CSSProperties
}) {
  // Its words (English when shown without the language, e.g. in a test).
  const moreBelow = useContext(LanguageContext)?.t('moreBelow') ?? '↓ More below'
  const box = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const update = useCallback(() => {
    const el = box.current
    if (!el) return
    setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8)
    setScrolled(el.scrollTop > 4)
  }, [])

  // Content grows and shrinks (a box opens, photos load): check again.
  useEffect(() => {
    const el = box.current
    if (!el) return
    // (No ResizeObserver, e.g. in a test: the other checks still run.)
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
  }, [update])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-2 border-t border-neutral-200 bg-gradient-to-b from-black/[0.07] to-transparent transition-opacity duration-200 ${
          scrolled ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div ref={box} data-testid={testId} onScroll={update} style={style} className={`min-h-0 flex-1 overflow-y-auto ${className}`}>
        {children}
      </div>
      <div
        aria-hidden="true"
        style={{ background: 'linear-gradient(rgba(255,255,255,0), #fff 85%)' }}
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-16 transition-opacity duration-200 ${
          below ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <button
        type="button"
        data-testid="scroll-more-below"
        tabIndex={below ? 0 : -1}
        onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.7, behavior: 'smooth' })}
        className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border border-neutral-200 bg-white px-3 py-[5px] text-xs font-semibold text-neutral-700 shadow-[0_4px_12px_-4px_rgba(0,0,0,0.25)] transition-opacity duration-200 ${
          below ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {moreBelow}
      </button>
    </div>
  )
}
