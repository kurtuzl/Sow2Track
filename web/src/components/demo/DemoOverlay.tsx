import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import markup from '../../demo/demoMarkup.html?raw'
import { createDemoComponent, type DemoLogic, type DemoProps } from '../../demo/demoLogic'
import { parseDcTemplate, renderDcTemplate } from '../../demo/dcTemplate'

// The mockup's 1280 × 800 screen, scaled to fit the window.
const W = 1280
const H = 800

class DCLogic {
  props: DemoProps
  state: Record<string, unknown> = {}
  update: () => void = () => {}
  constructor(props: DemoProps) {
    this.props = props
  }
  setState(patch: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown>)) {
    const next = typeof patch === 'function' ? patch(this.state) : patch
    this.state = { ...this.state, ...next }
    this.update()
  }
  forceUpdate() {
    this.update()
  }
}
const Demo = createDemoComponent(DCLogic)
const EXIT = 'sow2track-demo-exit'
// Opening and closing: the board fades and grows in, then fades and shrinks out.
const MOVE_MS = 260
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const reduceMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const CREATE = 'sow2track-demo-create'

interface DemoOverlayProps {
  /** true: a visitor on the login page; false: a signed-in Owner (Settings). */
  guest: boolean
  /** Exit demo / Exit tour / Back to sign in / Back to Settings. */
  onExit: () => void
  /** Create an account / Create my farm (visitor), Go to my Dashboard (Owner). */
  onCreate: () => void
}

/** The step-by-step demo on a practice farm (nothing is saved), over the
 *  page it was opened from: the login page ("Try the demo") or Settings /
 *  Help ("Take the tour"). It is the mockup itself (demoMarkup.html). */
export function DemoOverlay({ guest, onExit, onCreate }: DemoOverlayProps) {
  const template = useMemo(() => parseDcTemplate(markup), [])
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  // The mockup's own logic: one practice farm each time it opens.
  const [demo] = useState<DemoLogic>(() =>
    Object.assign(
      new Demo({
        startMode: 'tour',
        guest,
        onExit: () => window.dispatchEvent(new Event(EXIT)),
        onCreate: () => window.dispatchEvent(new Event(CREATE)),
      }),
      { update: rerender },
    ),
  )
  // shown: false on the first frame (and while closing), so it moves in / out.
  const [shown, setShown] = useState(false)
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    // Exit / Create: play the closing move, then leave.
    const leave = (then: () => void) => () => {
      if (timer) return
      setClosing(true)
      timer = setTimeout(then, MOVE_MS)
    }
    const exit = leave(onExit)
    const create = leave(onCreate)
    window.addEventListener(EXIT, exit)
    window.addEventListener(CREATE, create)
    return () => {
      window.removeEventListener(EXIT, exit)
      window.removeEventListener(CREATE, create)
      if (timer) clearTimeout(timer)
    }
  }, [onExit, onCreate])
  const visible = shown && !closing
  const still = reduceMotion()

  const wrap = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => setScale(Math.min(el.clientWidth / (W + 48), el.clientHeight / (H + 48), 1.25))
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={wrap}
      role="dialog"
      aria-modal="true"
      aria-label={guest ? 'Sow2Track demo' : 'Sow2Track tour'}
      className="fixed inset-0 z-[70] overflow-hidden bg-black/25 backdrop-blur-[2px]"
      style={{ opacity: visible ? 1 : 0, transition: `opacity ${MOVE_MS}ms ${EASE}` }}
      data-testid="demo-overlay"
    >
      <style>{template.css}</style>
      <div
        // Rounded like the app's windows; a soft edge line and shadow. The
        // inner clip keeps the corners clean (moving parts can't poke out).
        className="absolute left-1/2 top-1/2 rounded-[18px] shadow-[0_0_0_1px_rgba(4,30,22,0.06),0_24px_60px_-28px_rgba(0,0,0,0.35)]"
        style={{
          width: W,
          height: H,
          opacity: visible ? 1 : 0,
          transform: `translate(-50%, -50%) scale(${scale * (visible || still ? 1 : 0.98)})`,
          transition: `opacity ${MOVE_MS}ms ${EASE}, transform ${MOVE_MS}ms ${EASE}`,
        }}
      >
        <div className="size-full overflow-hidden rounded-[18px] bg-white" style={{ clipPath: 'inset(0 round 18px)', isolation: 'isolate' }}>
          {renderDcTemplate(template, demo.renderVals())}
        </div>
      </div>
    </div>
  )
}
