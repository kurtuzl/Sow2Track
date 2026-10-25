/** A logout shown by the goodbye screen (components/SessionTransitions.tsx). */
export type GoodbyeRequest = { name: string; run: () => Promise<void>; from: { x: number; y: number } | null }

let showGoodbye: ((request: GoodbyeRequest) => Promise<void>) | null = null

/** Where the last click/tap was — the green spreads out from there. */
let lastPointer: { x: number; y: number } | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => {
    lastPointer = { x: event.clientX, y: event.clientY }
  }, { capture: true, passive: true })
}

/** The goodbye screen registers itself here while it's mounted. */
export function setGoodbyeHandler(handler: typeof showGoodbye) {
  showGoodbye = handler
}

/** First word of a display name ('' when none). */
export function firstName(displayName: string | null | undefined): string {
  return (displayName ?? '').trim().split(/\s+/)[0] ?? ''
}

/**
 * Logs out with the goodbye screen: green spreads out from where Log out
 * was clicked, the logo sits in a spinning ring ("Logging out…"), the ring
 * closes into a white check ("You're logged out · See you next time,
 * Juan!"), then the green lifts away to Login. [run] signs out and goes to
 * Login (it happens under the green). Without the screen mounted (tests) it
 * just runs.
 */
export function logOutWithGoodbye(name: string | null | undefined, run: () => Promise<void>): Promise<void> {
  return showGoodbye ? showGoodbye({ name: firstName(name), run, from: lastPointer }) : run()
}
