// Keeping pages fresh while someone else works on the same farm (a caretaker
// on the phone, another browser tab). One signal for the whole app: every
// page that shows farm data listens (useLiveRefresh) and quietly re-reads it.
// It fires when the tab comes back into view, every minute while it's
// visible, and when the bell brings something new (NotificationProvider).

type Listener = () => void

/** While the tab is visible, how often pages re-read their data anyway. */
export const LIVE_REFRESH_MS = 60 * 1000

const listeners = new Set<Listener>()
let timer: number | null = null

const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible'

function onVisibility() {
  if (visible()) emitLiveRefresh()
}

function start() {
  if (timer !== null || typeof window === 'undefined') return
  timer = window.setInterval(() => {
    if (visible()) emitLiveRefresh()
  }, LIVE_REFRESH_MS)
  document.addEventListener('visibilitychange', onVisibility)
}

function stop() {
  if (timer === null) return
  window.clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', onVisibility)
}

/** Tells every listening page to re-read its data. */
export function emitLiveRefresh() {
  for (const listener of [...listeners]) listener()
}

/** Listens for the signal; returns the unsubscribe. The timer runs only
 *  while at least one page listens. */
export function onLiveRefresh(listener: Listener): () => void {
  listeners.add(listener)
  start()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stop()
  }
}
