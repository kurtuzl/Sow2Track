// The step-by-step demo: the mockup itself, shown by the app over the page it
// was opened from. A visitor opens it on the login page (Exit closes it,
// Create → sign up); a signed-in Owner opens it from Settings → Take the tour
// (Exit tour closes it, Go to my Dashboard).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { DemoOverlay } from './DemoOverlay'

afterEach(() => cleanup())

describe('the demo', () => {
  it('starts a visitor on the welcome card, then walks the tour', () => {
    render(<DemoOverlay guest onExit={vi.fn()} onCreate={vi.fn()} />)
    expect(screen.getByText('Welcome to the Sow2Track demo!')).toBeTruthy()
    expect(screen.getByText('Demo farm · nothing is saved')).toBeTruthy()
    fireEvent.click(screen.getByText('Start the tour'))
    expect(screen.getByText('Add your sows and boars')).toBeTruthy()
  })

  it('skips to the end and starts the practice cycle', () => {
    render(<DemoOverlay guest onExit={vi.fn()} onCreate={vi.fn()} />)
    fireEvent.click(screen.getByText('Skip for now'))
    expect(screen.getByText('You’ve seen the tour!')).toBeTruthy()
    fireEvent.click(screen.getByText('Try a practice cycle'))
    expect(screen.getByText('Practice · nothing is saved')).toBeTruthy()
  })

  it('a visitor: Exit demo and Create an account (after the closing move)', async () => {
    const onExit = vi.fn()
    const onCreate = vi.fn()
    render(<DemoOverlay guest onExit={onExit} onCreate={onCreate} />)
    fireEvent.click(screen.getByText('Create an account'))
    await waitFor(() => expect(onCreate).toHaveBeenCalled())
    cleanup()
    render(<DemoOverlay guest onExit={onExit} onCreate={onCreate} />)
    fireEvent.click(screen.getByText('Exit demo'))
    await waitFor(() => expect(onExit).toHaveBeenCalled())
  })

  it('an Owner from Settings: tour wording, no Create an account, Exit tour', async () => {
    const onExit = vi.fn()
    render(<DemoOverlay guest={false} onExit={onExit} onCreate={vi.fn()} />)
    expect(screen.getByText('Welcome to the Sow2Track tour!')).toBeTruthy()
    expect(screen.queryByText('Create an account')).toBeNull()
    fireEvent.click(screen.getByText('Exit tour'))
    expect(onExit).not.toHaveBeenCalled()
    await waitFor(() => expect(onExit).toHaveBeenCalled())
  })
})
