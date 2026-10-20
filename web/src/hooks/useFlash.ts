import { useCallback, useEffect, useState } from 'react'
import { flashElements } from '../lib/flash'

/** "This is what you just did": after a save, outline the card(s) where
 *  they now are, with a small tag ("✓ Just added", "✓ Moved here" …).
 *  Runs after the page has re-rendered — a tab switch or a card moving to
 *  another list — so it never outlines the old card on its way out. */
export function useFlash(): (selectors: string | string[], tag?: string) => void {
  const [request, setRequest] = useState<{ selectors: string[]; tag?: string } | null>(null)
  useEffect(() => {
    if (!request) return
    return flashElements(request.selectors, request.tag)
  }, [request])
  return useCallback(
    (selectors: string | string[], tag?: string) =>
      setRequest({ selectors: Array.isArray(selectors) ? selectors : [selectors], tag }),
    [],
  )
}

/** The selector for a sow's card on a list. */
export const sowCard = (sowId: string) => `[data-sow-id="${sowId}"]`
