// The top bar shows today's date (Philippine time) on every page — the page
// name is the page's own heading and Sow2Track is in the sidebar.

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Topbar } from './Topbar'
import { formatLongDate, formatWeekday, getManilaNow } from '../../lib/dates'

vi.mock('../notifications/NotificationBell', () => ({ NotificationBell: () => <span>bell</span> }))

describe('Topbar', () => {
  it("shows today's date, e.g. \"Saturday, October 17, 2026\"", () => {
    render(<Topbar />)
    const now = getManilaNow()
    expect(screen.getByTestId('topbar-date').textContent).toBe(`${formatWeekday(now)}, ${formatLongDate(now)}`)
    expect(screen.getByText('bell')).toBeTruthy()
  })
})
