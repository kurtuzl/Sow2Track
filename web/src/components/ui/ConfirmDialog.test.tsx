// The one "Are you sure?" box: icon circle in the action's colour, title,
// message, extra content, Cancel + the action (disabled while busy / until
// allowed).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { Archive, Trash2 } from 'lucide-react'
import { ConfirmDialog } from './ConfirmDialog'

afterEach(cleanup)

describe('ConfirmDialog', () => {
  it('shows the title, message and extra content; Cancel and the action call back', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        icon={Trash2}
        title="Delete this task?"
        message="This can't be undone."
        cancelLabel="Cancel"
        confirmLabel="Delete"
        confirmTestId="yes"
        onCancel={onCancel}
        onConfirm={onConfirm}
      >
        <p>Extra line</p>
      </ConfirmDialog>,
    )
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Delete this task?')
    expect(dialog.textContent).toContain("This can't be undone.")
    expect(dialog.textContent).toContain('Extra line')
    // Red by default: the action button and the icon circle.
    expect(screen.getByTestId('yes').className).toContain('bg-red-600')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByTestId('yes'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('amber for archive; the action waits while busy or not allowed yet', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        icon={Archive}
        tone="amber"
        title="Archive this sow?"
        cancelLabel="Cancel"
        confirmLabel="Archive"
        confirmTestId="yes"
        confirmDisabled
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    )
    const yes = screen.getByTestId('yes') as HTMLButtonElement
    expect(yes.className).toContain('bg-amber-500')
    expect(yes.disabled).toBe(true)
  })
})
