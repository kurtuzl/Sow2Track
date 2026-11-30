import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import markup from '../../demo/demoMarkup.html?raw'
import { createDemoComponent, type DemoLogic, type DemoProps } from '../../demo/demoLogic'
import { parseDcTemplate, renderDcTemplate } from '../../demo/dcTemplate'
import { Moment } from '../SessionTransitions'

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
// The visitor's opening, timed like the app's start screen: shown while its
// bar fills (about 1.9 s), then it lifts away like a curtain with its curved
// edge (0.9 s, mo-lift — the start screen's own lift to the login card).
const INTRO_MS = 1900
const INTRO_OUT_MS = 900
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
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
  const [closing, setClosing] = useState(false)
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
  // Opening plays as a CSS animation (demo-in-*: always from the first frame);
  // closing fades and shrinks it out.
  const visible = !closing
  // Plays even with the computer's reduce-motion on (the user asked, like
  // the welcome check): it is short and only fades and grows a little.
  const grow = visible ? 1 : 0.98

  // A visitor (login page): the app's own start screen (Moment, the same green,
  // leaves, logo ripples and bar) plays inside the demo window, lifts away like
  // a curtain, and the demo and its welcome card come in — nothing overlaps. Plays with
  // reduce-motion on too (the user asked).
  const [intro, setIntro] = useState<'on' | 'leaving' | 'off'>(() => (guest ? 'on' : 'off'))
  useEffect(() => {
    if (intro === 'off') return
    const timer = setTimeout(() => setIntro(intro === 'on' ? 'leaving' : 'off'), intro === 'on' ? INTRO_MS : INTRO_OUT_MS)
    return () => clearTimeout(timer)
  }, [intro])

  const wrap = useRef<HTMLDivElement>(null)
  // Scaled so its edges fall on whole pixels (k/160 of 1280 × 800 is 8k × 5k):
  // otherwise the dimmed layers land a fraction apart and a pale fringe shows.
  const [fit, setFit] = useState({ scale: 1, left: 0, top: 0 })
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fitBoard = () => {
      const raw = Math.min(el.clientWidth / (W + 48), el.clientHeight / (H + 48), 1.25)
      const scale = Math.max(1, Math.floor(raw * 160)) / 160
      setFit({ scale, left: Math.round((el.clientWidth - W * scale) / 2), top: Math.round((el.clientHeight - H * scale) / 2) })
    }
    fitBoard()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fitBoard)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={wrap}
      role="dialog"
      aria-modal="true"
      aria-label={guest ? 'Sow2Track demo' : 'Sow2Track tour'}
      className="demo-in-fade fixed inset-0 z-[70] overflow-hidden bg-black/25 backdrop-blur-[2px]"
      style={{ opacity: visible ? 1 : 0, transition: `opacity ${MOVE_MS}ms ${EASE}` }}
      data-testid="demo-overlay"
    >
      <style>{template.css}</style>
      <div
        // Rounded like the app's windows, with only a soft shadow (no edge
        // line). The inner clip keeps the corners clean.
        className="absolute rounded-[18px] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.35)]"
        style={{
          width: W,
          height: H,
          opacity: visible ? 1 : 0,
          left: fit.left,
          top: fit.top,
          transformOrigin: '0 0',
          // Opening / closing: a slight shrink around its middle.
          transform: `translate(${(W * fit.scale * (1 - grow)) / 2}px, ${(H * fit.scale * (1 - grow)) / 2}px) scale(${fit.scale * grow})`,
          transition: `opacity ${MOVE_MS}ms ${EASE}, transform ${MOVE_MS}ms ${EASE}`,
        }}
      >
        {/* No background of its own: when the mockup dims behind a pop-up,
            a white one would peek out as a thin ring around the scaled edge. */}
        {/* One cut for the whole screen (clip-path), not a per-layer one
            (overflow + radius): otherwise the light page leaks out as a pale
            rim along the curve while the mockup dims behind a card. */}
        <div className="demo-in-pop size-full" style={{ clipPath: 'inset(0 round 18px)', filter: 'saturate(1.001)' }}>
          {/* The demo comes in as the opening fades away (its welcome card pops then). */}
          {intro !== 'on' && renderDcTemplate(template, demo.renderVals())}
          {intro !== 'off' && (
            <Moment
              contained
              open
              go
              bar
              className={intro === 'leaving' ? 'mo-lift pointer-events-none' : ''}
              title="Sow2Track"
              tag="Demo · a pretend farm, nothing is saved"
            />
          )}
        </div>
      </div>
    </div>
  )
}
