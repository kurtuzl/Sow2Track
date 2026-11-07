import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { TOUR_PHOTO_H, TOUR_PHOTO_W, TOUR_SHOTS, TOUR_WORDS, boldParts, fillTour } from '../../lib/tour'

interface GuidedTourProps {
  /** The tour ended (finished, skipped or closed). */
  onClose: () => void
  /** Called once when the tour is finished or skipped (to remember it). */
  onSeen?: () => void
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`

/** A line with its <b>…</b> parts bold (the app's own button and page names). */
function Words({ text }: { text: string }) {
  return (
    <>
      {boldParts(text).map(([part, bold], i) => (bold ? <b key={i} className="font-semibold text-neutral-900">{part}</b> : <span key={i}>{part}</span>))}
    </>
  )
}

/** The guided tour over the app, dimmed: one slide per page — a real photo of
 *  the page with the button to press lit — then "You're all set!". Next →
 *  Next; Back, the dots, Skip any time; ← → keys. */
export function GuidedTour({ onClose, onSeen }: GuidedTourProps) {
  const { language } = useLanguage()
  const words = TOUR_WORDS[language]
  const n = words.slides.length
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState(1)
  const seen = useRef(false)

  const markSeen = useCallback(() => {
    if (seen.current) return
    seen.current = true
    onSeen?.()
  }, [onSeen])

  const go = useCallback(
    (i: number) => {
      setDir(i >= at ? 1 : -1)
      setAt(i)
      if (i >= n) markSeen()
    },
    [at, n, markSeen],
  )
  const close = useCallback(() => {
    markSeen()
    onClose()
  }, [markSeen, onClose])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight' && at < n) go(at + 1)
      else if (e.key === 'ArrowLeft' && at > 0 && at < n) go(at - 1)
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [at, n, go, close])

  const done = at >= n
  const shot = TOUR_SHOTS[Math.min(at, n - 1)]
  const [x, y, w, h] = shot.spot
  const [title, text] = words.slides[Math.min(at, n - 1)]
  const last = at === n - 1

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label={done ? words.doneTitle : title}>
      <div className="tour-pop w-full max-w-[640px] overflow-hidden rounded-[20px] bg-white shadow-[0_25px_50px_-12px_rgba(0,0,0,0.35)]">
        {done ? (
          <div className="tour-pop flex flex-col items-center px-7 py-12 text-center">
            <span className="flex size-[84px] items-center justify-center rounded-full bg-emerald-50">
              <span className="flex size-14 items-center justify-center rounded-full bg-emerald-600">
                <Check className="size-[26px] text-white" strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
            <h2 className="mt-4 text-2xl font-bold text-neutral-900">{words.doneTitle}</h2>
            <p className="mt-1.5 max-w-[340px] text-sm text-neutral-600">{words.doneSub}</p>
            <div className="mt-[22px] flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => go(0)}
                className="rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-[0.98]"
              >
                ↺ {words.again}
              </button>
              <button
                type="button"
                onClick={close}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 active:scale-[0.98]"
              >
                {words.close}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center justify-between px-[22px] pt-[18px]">
              <span className="text-[11px] font-bold uppercase tracking-[0.6px] text-emerald-700">
                {fillTour(words.step, { n: at + 1, m: n })}
              </span>
              <button type="button" onClick={() => go(n)} className="text-[13px] font-semibold text-neutral-500 hover:text-neutral-700">
                {words.skip}
              </button>
            </div>
            <div key={at} className={`${dir > 0 ? 'tour-in' : 'tour-in-back'} px-[22px] pt-3.5`}>
              <div className="rounded-[18px] bg-gradient-to-b from-emerald-50 to-white p-3">
                <div
                  className="relative overflow-hidden rounded-[14px] border border-neutral-200 bg-neutral-100 shadow-[0_1px_0_rgba(0,0,0,0.04),0_12px_32px_-18px_rgba(2,44,34,0.45)]"
                  style={{ aspectRatio: `${TOUR_PHOTO_W} / ${TOUR_PHOTO_H}` }}
                >
                  <img src={shot.photo} alt="" className="absolute inset-0 size-full" draggable={false} />
                  {/* Only the button to press is lit; the rest is dimmed. */}
                  <span
                    aria-hidden="true"
                    data-testid="tour-spot"
                    className="tour-spot absolute rounded-md"
                    style={{ left: pct(x - 3, TOUR_PHOTO_W), top: pct(y - 3, TOUR_PHOTO_H), width: pct(w + 6, TOUR_PHOTO_W), height: pct(h + 6, TOUR_PHOTO_H) }}
                  />
                </div>
              </div>
              <h3 className="mt-4 text-xl font-bold tracking-[-0.2px] text-neutral-900">{title}</h3>
              <p className="mt-1.5 min-h-[68px] text-[14.5px] leading-[1.55] text-neutral-700">
                <Words text={text} />
              </p>
            </div>
            <div className="px-[22px] pb-5 pt-[18px]">
              <div className="mb-3.5 flex justify-center gap-1.5">
                {words.slides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={String(i + 1)}
                    onClick={() => go(i)}
                    className={`h-2 rounded-full transition-all duration-300 ${i === at ? 'w-[22px] bg-emerald-600' : i < at ? 'w-2 bg-emerald-300' : 'w-2 bg-neutral-300'}`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => go(Math.max(0, at - 1))}
                  className={`${at === 0 ? 'invisible' : ''} flex items-center gap-1 rounded-xl border border-neutral-300 bg-white py-[9px] pl-[9px] pr-[13px] text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-[0.98]`}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  {words.back}
                </button>
                {last ? (
                  <button
                    type="button"
                    onClick={() => go(n)}
                    className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    {words.start}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go(at + 1)}
                    className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 py-[9px] pl-3.5 pr-[9px] text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 active:scale-[0.98]"
                  >
                    {words.next}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
