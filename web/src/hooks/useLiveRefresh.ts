import { useEffect, useRef } from 'react'
import { onLiveRefresh } from '../lib/liveRefresh'

/** Signals closer together than this run once. */
const MIN_GAP_MS = 5000

/**
 * Re-reads a page's data quietly whenever the farm may have changed
 * elsewhere (see lib/liveRefresh). `reload` must not show a spinner or an
 * error screen — pass the page's load in its quiet mode, e.g.
 * `useLiveRefresh(() => loadData(true))`.
 */
export function useLiveRefresh(reload: () => Promise<unknown> | void) {
  const latest = useRef(reload)
  useEffect(() => {
    latest.current = reload
  })

  useEffect(() => {
    let running = false
    let last = Date.now()
    return onLiveRefresh(() => {
      const now = Date.now()
      if (running || now - last < MIN_GAP_MS) return
      last = now
      running = true
      Promise.resolve(latest.current()).finally(() => {
        running = false
      })
    })
  }, [])
}
