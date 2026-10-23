/** The green outline a card gets for a moment — "this is the one you came
 *  for" (after "View all sows", or a plan opened from Tasks), or "this is
 *  what you just did" (after a save, with a tag like "✓ Just added").
 *  Written out here so Tailwind keeps these classes. */
// The outline fades in with a small "here it is" pulse and the tag pops in
// — the app's calm motion (index.css).
const FLASH_CLASSES = ['ring-2', 'ring-emerald-500', 'ring-offset-2', 'rounded-2xl', 'anim-flash']
const TAG_CLASSES = [
  'pointer-events-none', 'absolute', '-top-2.5', 'right-3', 'z-10', 'rounded-full', 'bg-emerald-600',
  'px-2', 'py-0.5', 'text-xs', 'font-semibold', 'text-white', 'shadow-sm', 'anim-pop',
]

/** How long the outline (and its tag) stays on. */
export const FLASH_MS = 3000

/** Waits for the elements matching [selectors] (the list may still be
 *  loading, or a tab may still be switching), scrolls the first into view
 *  and outlines each for 3 s. With [tag], each also shows that small label
 *  ("✓ Just added", "✓ Updated", "✓ Done"). Returns a cancel function for
 *  effects. */
export function flashElements(selectors: string[], tag?: string): () => void {
  let tries = 0
  let poll: ReturnType<typeof setTimeout> | null = null
  let clear: ReturnType<typeof setTimeout> | null = null
  let undo: (() => void)[] = []
  const find = () => {
    const found = selectors
      .map((s) => document.querySelector<HTMLElement>(s))
      .filter((el): el is HTMLElement => el !== null)
    // Keep waiting until all are there (a save may still be re-rendering
    // the list), but outline what's found once time runs out.
    if (found.length < selectors.length && tries++ < 40) {
      poll = setTimeout(find, 100)
      return
    }
    if (found.length === 0) return
    found[0].scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    undo = found.map((el) => outline(el, tag))
    clear = setTimeout(() => {
      undo.forEach((fn) => fn())
      undo = []
    }, FLASH_MS)
  }
  find()
  // Cancelling also takes the outline off, so it never stays on.
  return () => {
    if (poll) clearTimeout(poll)
    if (clear) clearTimeout(clear)
    undo.forEach((fn) => fn())
    undo = []
  }
}

export function flashElement(selector: string, tag?: string): () => void {
  return flashElements([selector], tag)
}

function outline(el: HTMLElement, tag?: string): () => void {
  el.classList.add(...FLASH_CLASSES)
  el.setAttribute('data-flash', 'on')
  let label: HTMLSpanElement | null = null
  let madeRelative = false
  if (tag) {
    if (getComputedStyle(el).position === 'static') {
      el.classList.add('relative')
      madeRelative = true
    }
    label = document.createElement('span')
    label.className = TAG_CLASSES.join(' ')
    label.setAttribute('data-flash-tag', '')
    label.textContent = tag
    el.appendChild(label)
  }
  return () => {
    el.classList.remove(...FLASH_CLASSES)
    el.removeAttribute('data-flash')
    if (madeRelative) el.classList.remove('relative')
    label?.remove()
  }
}
