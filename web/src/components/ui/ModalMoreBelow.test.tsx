// Every window says when it has more below: "↓ More below" (tap: scrolls
// down), gone at the bottom; above the buttons kept at the bottom.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { Modal, ModalFooter } from './Modal'

afterEach(cleanup)

/** Pretend the window's body is `content` tall in a `view`-tall window. */
function sizes(el: HTMLElement, content: number, view: number, top = 0) {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: content })
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: view })
  Object.defineProperty(el, 'scrollTop', { configurable: true, writable: true, value: top })
}

describe('Modal — "↓ More below"', () => {
  it('shows while there is more, hides at the bottom; tapping it scrolls down', () => {
    render(
      <Modal open onClose={vi.fn()} title="Register Sow">
        <div style={{ height: 2000 }}>long</div>
        <ModalFooter>buttons</ModalFooter>
      </Modal>,
    )
    const hint = screen.getByTestId('modal-more-below')
    const body = hint.parentElement!.querySelector<HTMLElement>('.overflow-y-auto')!
    body.scrollBy = vi.fn()
    sizes(body, 2000, 600)
    fireEvent.scroll(body)
    expect(hint.className).toContain('opacity-100')
    expect(hint.textContent).toBe('↓ More below')
    fireEvent.click(hint)
    expect(body.scrollBy).toHaveBeenCalled()
    sizes(body, 2000, 600, 1400)
    fireEvent.scroll(body)
    expect(hint.className).toContain('opacity-0')
  })

  it('a short window: no hint', () => {
    render(
      <Modal open onClose={vi.fn()} title="Short">
        <p>short</p>
      </Modal>,
    )
    const hint = screen.getByTestId('modal-more-below')
    const body = hint.parentElement!.querySelector<HTMLElement>('.overflow-y-auto')!
    sizes(body, 300, 600)
    fireEvent.scroll(body)
    expect(hint.className).toContain('opacity-0')
  })
})
