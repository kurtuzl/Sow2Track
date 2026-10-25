// The green moments around signing in, shared between the screens and
// SessionTransitions (which draws them above every page).

/* The opening: the login card rises as the green lifts away, not hidden
   behind it. */
let launched = false
const waiting = new Set<() => void>()

export const hasLaunched = () => launched

/** Called by SessionTransitions as the opening green starts to leave. */
export function markLaunched() {
  if (launched) return
  launched = true
  waiting.forEach((fn) => fn())
  waiting.clear()
}

/** Runs [fn] once the opening is leaving (now, if it already has). */
export function onLaunched(fn: () => void): () => void {
  if (launched) {
    fn()
    return () => {}
  }
  waiting.add(fn)
  return () => {
    waiting.delete(fn)
  }
}

/* While the login page plays its sign-in moment (check, then the green), the
   signed-in redirect waits, so the page isn't swapped out underneath it. */
let signingIn = false
export const isSigningIn = () => signingIn
export function setSigningIn(value: boolean) {
  signingIn = value
}

/* After signing in: "Welcome back, Juan!" on the green, then the logo flies
   into the sidebar. */
type WelcomeHandler = (options: { name: string; run: () => void }) => Promise<void>
let welcomeHandler: WelcomeHandler | null = null

export function setWelcomeHandler(handler: WelcomeHandler | null) {
  welcomeHandler = handler
}

/** Shows the welcome-back green, calling [run] (go to the Dashboard) under it. */
export async function welcomeBackWithGreen(name: string, run: () => void) {
  if (!welcomeHandler) {
    run()
    return
  }
  await welcomeHandler({ name, run })
}
