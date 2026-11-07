import { fireEvent } from '@testing-library/react'

/** Tests: open a MenuSelect (its button) and pick the option with this value. */
export function pickMenu(trigger: HTMLElement, value: string) {
  fireEvent.click(trigger)
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.dataset.value === value)
  if (!option) throw new Error(`MenuSelect: no option "${value}"`)
  fireEvent.click(option)
}

/** Tests: every MenuSelect button on screen, in order. */
export const menuButtons = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('button[aria-haspopup="listbox"]')]

/** Tests: a MenuSelect's options (open it first), as shown. */
export const menuOptionLabels = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('[role="option"]')].map((o) => o.textContent?.trim() ?? '')
