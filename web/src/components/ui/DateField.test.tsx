// Timeline-aware date picker (Vaccination & Medication) — tests the new
// generic minDate/maxDate/highlightDate props added to DateField. No
// LanguageContext needed: this component has no translated strings.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { DateField } from './DateField'

afterEach(() => {
  cleanup()
})

describe('DateField — typed entry respects minDate/maxDate', () => {
  it('accepts a typed date within [minDate, maxDate]', () => {
    const onChange = vi.fn()
    render(<DateField label="Date" value="" onChange={onChange} minDate="2026-04-01" maxDate="2026-04-10" />)
    const input = screen.getByLabelText('Date')
    fireEvent.change(input, { target: { value: '04/05/2026' } })
    expect(onChange).toHaveBeenCalledWith('2026-04-05')
  })

  it('rejects a typed date before minDate', () => {
    const onChange = vi.fn()
    render(<DateField label="Date" value="" onChange={onChange} minDate="2026-04-01" maxDate="2026-04-10" />)
    const input = screen.getByLabelText('Date')
    fireEvent.change(input, { target: { value: '03/25/2026' } })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('rejects a typed date after maxDate', () => {
    const onChange = vi.fn()
    render(<DateField label="Date" value="" onChange={onChange} minDate="2026-04-01" maxDate="2026-04-10" />)
    const input = screen.getByLabelText('Date')
    fireEvent.change(input, { target: { value: '04/25/2026' } })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('accepts a boundary date exactly on minDate/maxDate (inclusive)', () => {
    const onChange = vi.fn()
    render(<DateField label="Date" value="" onChange={onChange} minDate="2026-04-01" maxDate="2026-04-10" />)
    const input = screen.getByLabelText('Date')
    fireEvent.change(input, { target: { value: '04/01/2026' } })
    expect(onChange).toHaveBeenCalledWith('2026-04-01')
  })

  it('has no range restriction when minDate/maxDate are omitted (existing behavior unchanged)', () => {
    const onChange = vi.fn()
    render(<DateField label="Date" value="" onChange={onChange} />)
    const input = screen.getByLabelText('Date')
    fireEvent.change(input, { target: { value: '01/01/2020' } })
    expect(onChange).toHaveBeenCalledWith('2020-01-01')
  })
})

describe('DateField — calendar popover is portaled and anchored below the field', () => {
  it('renders the popover as a direct child of document.body, not inside the field\'s own container', () => {
    const { container } = render(<DateField label="Date" value="2026-04-05" onChange={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Open calendar'))

    // A `role="grid"` is react-day-picker's own month table — its presence
    // outside `container` (the field's own root) proves the popover was
    // portaled to <body> rather than rendered as a normal child.
    expect(container.querySelector('[role="grid"]')).not.toBeTruthy()
    expect(document.body.querySelector('[role="grid"]')).toBeTruthy()
  })

  it('positions the popover with `position: fixed`, anchored below the field', () => {
    render(<DateField label="Date" value="2026-04-05" onChange={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Open calendar'))

    // `fixed` is a Tailwind utility class (position: fixed), applied via
    // className rather than an inline style.
    const popover = document.body.querySelector('[role="grid"]')?.closest('.fixed') as HTMLElement
    expect(popover).toBeTruthy()
    expect(popover.style.top).toBeTruthy()
    expect(popover.style.left).toBeTruthy()
  })

  it('does not close when clicking inside the portaled popover', () => {
    render(<DateField label="Date" value="2026-04-05" onChange={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Open calendar'))

    const popover = document.body.querySelector('[role="grid"]')?.closest('div.fixed') as HTMLElement
    expect(popover).toBeTruthy()
    // A click landing inside the portaled popover (but not on a day button)
    // must not be mistaken for an "outside" click and close the calendar —
    // this is the exact regression a portal introduces if the outside-click
    // check isn't updated to also recognize the popover's own subtree.
    fireEvent.mouseDown(popover)
    expect(document.body.querySelector('[role="grid"]')).toBeTruthy()
  })
})

describe('DateField — calendar popover disables out-of-range dates', () => {
  it('renders more disabled day buttons when minDate/maxDate narrow the range', () => {
    render(
      <DateField
        label="Date"
        value="2026-04-05"
        onChange={vi.fn()}
        minDate="2026-04-01"
        maxDate="2026-04-10"
      />,
    )
    fireEvent.click(screen.getByLabelText('Open calendar'))
    const disabledCount = document.querySelectorAll('button[disabled]').length
    // April 2026 has 30 days; only 10 are inside [04-01, 04-10], so most day
    // buttons in the visible month should be disabled.
    expect(disabledCount).toBeGreaterThan(15)
  })

  it('has no disabled day buttons when minDate/maxDate are omitted', () => {
    render(<DateField label="Date" value="2026-04-05" onChange={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Open calendar'))
    const disabledCount = document.querySelectorAll('button[disabled]').length
    expect(disabledCount).toBe(0)
  })
})
