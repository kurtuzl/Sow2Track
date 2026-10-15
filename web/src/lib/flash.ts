/** The green outline a card gets for a moment — "this is the one you came
 *  for" (after "View all sows", or a plan opened from Tasks). Written out
 *  here so Tailwind keeps these classes. */
const FLASH_CLASSES = ['ring-2', 'ring-emerald-500', 'ring-offset-2', 'rounded-2xl']

/** Waits for the element matching [selector] (the list may still be
 *  loading), scrolls it into view and outlines it for 2.5 s. Returns a
 *  cancel function for effects. */
export function flashElement(selector: string): () => void {
  let tries = 0
  let poll: ReturnType<typeof setTimeout> | null = null
  let clear: ReturnType<typeof setTimeout> | null = null
  const find = () => {
    const el = document.querySelector<HTMLElement>(selector)
    if (!el) {
      if (tries++ < 40) poll = setTimeout(find, 100)
      return
    }
    el.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    el.classList.add(...FLASH_CLASSES)
    el.setAttribute('data-flash', 'on')
    clear = setTimeout(() => {
      el.classList.remove(...FLASH_CLASSES)
      el.removeAttribute('data-flash')
    }, 2500)
  }
  find()
  return () => {
    if (poll) clearTimeout(poll)
    if (clear) clearTimeout(clear)
  }
}
