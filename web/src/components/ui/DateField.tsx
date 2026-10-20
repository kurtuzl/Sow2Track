import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar as CalendarIcon } from 'lucide-react'
import { Calendar } from './Calendar'
import { parseISODate, toISODate } from '../../lib/dates'
import { REQUIRED_MARK } from '../../lib/formStyles'

/** `YYYY-MM-DD` → `MM/DD/YYYY` for display; anything else → empty string. */
function isoToMask(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const [year, month, day] = value.split('-')
  return `${month}/${day}/${year}`
}

interface DateFieldProps {
  /** Selected date as `YYYY-MM-DD` (empty string when unset). */
  value: string
  onChange: (value: string) => void
  label?: string
  id?: string
  required?: boolean
  className?: string
  /** Validation message — shows the field in the same error state as `TextField`. */
  error?: string
  /** Earliest pickable date (`YYYY-MM-DD`, inclusive). Dates before it are
   *  disabled in the calendar popover and rejected from typed entry. Pass
   *  alongside `maxDate` to constrain the field to a range; omit for no
   *  lower bound. */
  minDate?: string
  /** Latest pickable date (`YYYY-MM-DD`, inclusive). See `minDate`. */
  maxDate?: string
  /** A single date (`YYYY-MM-DD`) to ring-highlight in the calendar popover,
   *  distinct from the normal selected/today styling — e.g. a meaningful
   *  reference date the field is being chosen relative to. */
  highlightDate?: string
  /** A date range (`YYYY-MM-DD`, inclusive) tinted in the calendar — e.g. a
   *  sow's heat check window. */
  highlightRange?: { from: string; to: string }
}

// Masked MM/DD/YYYY text entry + calendar popover — mirrors the Figma Make
// `DateInput` (src/app/components/ui/DateInput.tsx). Emits `YYYY-MM-DD`.
export function DateField({
  value,
  onChange,
  label,
  id,
  required,
  className = '',
  error,
  minDate,
  maxDate,
  highlightDate,
  highlightRange,
}: DateFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const containerRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [showPicker, setShowPicker] = useState(false)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const [text, setText] = useState(() => isoToMask(value))

  // Anchored to the input's own live position via a portal to <body>,
  // rather than a normal `position: absolute` sibling — so the popover (a)
  // is never clipped by the modal's own `overflow-y-auto` box, (b) never
  // visually overlaps the fields right after it in the form, and (c) can't
  // grow the modal's scrollable content height and shift its scroll
  // position when it opens/closes.
  useLayoutEffect(() => {
    if (!showPicker) return
    function updatePosition() {
      const rect = anchorRef.current?.getBoundingClientRect()
      if (!rect) return
      const margin = 8
      // The popover's rendered box is effectively fixed-size — a `p-3`
      // wrapper around the Calendar's header + up to six week rows — so a
      // known, generous estimate is enough to decide whether it fits below
      // the field without waiting for a post-mount remeasure (which would
      // otherwise flash the popover at the wrong spot for a frame). Used
      // only to keep the popover on-screen; never changes its actual size.
      const estimatedHeight = 360
      const estimatedWidth = 300
      const viewportHeight = window.innerHeight
      const viewportWidth = window.innerWidth

      const fitsBelow = rect.bottom + margin + estimatedHeight <= viewportHeight
      const fitsAbove = rect.top - margin - estimatedHeight >= 0
      const openUpward = !fitsBelow && fitsAbove

      const top = openUpward
        ? Math.max(margin, rect.top - estimatedHeight - margin)
        : Math.min(rect.bottom + margin, viewportHeight - margin)

      const left = Math.min(
        Math.max(margin, rect.left),
        Math.max(margin, viewportWidth - estimatedWidth - margin),
      )

      setPopoverPos({ top, left })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [showPicker])

  // Reconcile the visible MM/DD/YYYY text when the YYYY-MM-DD prop changes from
  // the outside (calendar pick, parent reset). Adjusting state during render is
  // the React-recommended alternative to a syncing effect.
  const [syncedValue, setSyncedValue] = useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setText(isoToMask(value))
  }

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      const target = event.target as Node
      // The popover now portals to <body>, outside containerRef's own DOM
      // subtree — a click inside it must not count as "outside" too, or
      // the popover would close itself before a date could ever be picked.
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setShowPicker(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  function handleTextChange(event: React.ChangeEvent<HTMLInputElement>) {
    let val = event.target.value.replace(/\D/g, '')
    if (val.length >= 2) val = `${val.slice(0, 2)}/${val.slice(2)}`
    if (val.length >= 5) val = `${val.slice(0, 5)}/${val.slice(5)}`
    if (val.length > 10) val = val.slice(0, 10)
    setText(val)

    if (val.length === 10) {
      const [mm, dd, yyyy] = val.split('/')
      const m = Number(mm)
      const d = Number(dd)
      const y = Number(yyyy)
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
        const parsed = new Date(y, m - 1, d)
        if (parsed.getMonth() === m - 1 && parsed.getDate() === d) {
          const iso = toISODate(parsed)
          // A typed date outside [minDate, maxDate] is silently rejected —
          // same "don't commit an invalid value" behavior as a malformed
          // date above, rather than a separate error path.
          if ((!minDate || iso >= minDate) && (!maxDate || iso <= maxDate)) {
            onChange(iso)
          }
        }
      }
    }
  }

  const selectedDate =
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseISODate(value) : undefined
  const minDateObj = minDate ? parseISODate(minDate) : undefined
  const maxDateObj = maxDate ? parseISODate(maxDate) : undefined
  const highlightDateObj = highlightDate ? parseISODate(highlightDate) : undefined
  const rangeObj = highlightRange
    ? { from: parseISODate(highlightRange.from), to: parseISODate(highlightRange.to) }
    : undefined

  return (
    <div ref={containerRef} className={className}>
      {label && (
        <label
          htmlFor={inputId}
          className={`mb-1.5 block text-sm font-medium text-neutral-700 ${required ? REQUIRED_MARK : ''}`}
        >
          {label}
        </label>
      )}
      <div ref={anchorRef} className="relative">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          value={text}
          onChange={handleTextChange}
          required={required}
          aria-invalid={error ? true : undefined}
          placeholder="MM/DD/YYYY"
          className={`block w-full rounded-xl border bg-white px-4 py-3 pr-12 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:outline-none focus:ring-2 ${
            error
              ? 'border-red-400 focus:border-transparent focus:ring-red-300'
              : 'border-neutral-300 focus:border-transparent focus:ring-emerald-500'
          }`}
        />
        <button
          type="button"
          onClick={() => setShowPicker((open) => !open)}
          aria-label="Open calendar"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors hover:text-neutral-600"
        >
          <CalendarIcon className="size-5" />
        </button>
      </div>
      {showPicker &&
        popoverPos &&
        createPortal(
          <div
            ref={popoverRef}
            className="fixed z-50 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg"
            style={{ top: popoverPos.top, left: popoverPos.left }}
          >
            <Calendar
              mode="single"
              selected={selectedDate}
              defaultMonth={selectedDate ?? highlightDateObj ?? rangeObj?.from}
              disabled={[
                ...(minDateObj ? [{ before: minDateObj }] : []),
                ...(maxDateObj ? [{ after: maxDateObj }] : []),
              ]}
              modifiers={{
                ...(highlightDateObj ? { highlight: highlightDateObj } : {}),
                ...(rangeObj ? { window: rangeObj } : {}),
              }}
              modifiersClassNames={{
                ...(highlightDateObj ? { highlight: '[&_button]:ring-2 [&_button]:ring-inset [&_button]:ring-amber-400' } : {}),
                ...(rangeObj ? { window: 'bg-emerald-50 [&_button]:text-emerald-800' } : {}),
              }}
              onSelect={(date) => {
                if (date) {
                  onChange(toISODate(date))
                  setShowPicker(false)
                }
              }}
            />
          </div>,
          document.body,
        )}
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
