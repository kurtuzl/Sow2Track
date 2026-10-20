import { useCallback, useState } from 'react'

type Problem = string | false | null | undefined

/** "Fix this before saving": nothing turns red while it's being filled in.
 *  Save checks it — if anything needs fixing, nothing is saved, every field
 *  with a problem turns red with the reason under it, and the form goes to
 *  the first one. A field's red goes away as soon as it's fixed (the
 *  problems are worked out from what's typed now, on every render). */
export function useFormCheck() {
  const [tried, setTried] = useState(false)
  /** A field's problem — shown only once Save was pressed. */
  const show = useCallback((problem: Problem): string | undefined => (tried && problem ? problem : undefined), [tried])
  /** On Save: true when there's nothing to fix. */
  const passes = useCallback((problems: Problem[]): boolean => {
    if (problems.every((p) => !p)) return true
    setTried(true)
    // After the red has rendered.
    requestAnimationFrame(goToFirstProblem)
    return false
  }, [])
  const reset = useCallback(() => setTried(false), [])
  return { tried, show, passes, reset }
}

/** Scrolls to the first red field and puts the cursor there. */
export function goToFirstProblem() {
  const el = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')
  if (!el) return
  el.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  const target = el.matches('input, select, textarea, button')
    ? el
    : el.querySelector<HTMLElement>('input, select, textarea, button')
  target?.focus({ preventScroll: true })
}
