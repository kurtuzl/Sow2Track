import { lazy, Suspense, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'

// The demo is big: it loads only when someone opens it.
const DemoOverlay = lazy(() => import('./DemoOverlay').then((m) => ({ default: m.DemoOverlay })))

/** The step-by-step demo window, loaded on first open. Drawn on <body>, so
 *  it covers the whole window even inside a moving card (login page). */
export function LazyDemoOverlay(props: ComponentProps<typeof DemoOverlay>) {
  return createPortal(
    <Suspense fallback={<div className="anim-fade fixed inset-0 z-[70] bg-black/25 backdrop-blur-[2px]" />}>
      <DemoOverlay {...props} />
    </Suspense>,
    document.body,
  )
}
