import { useEffect, useId, useRef, useState } from 'react'
import { Calendar as CalendarIcon } from 'lucide-react'
import { Calendar } from './Calendar'
import { parseISODate, toISODate } from '../../lib/dates'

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
}: DateFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const containerRef = useRef<HTMLDivElement>(null)
  const [showPicker, setShowPicker] = useState(false)
  const [text, setText] = useState(() => isoToMask(value))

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
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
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
          onChange(toISODate(parsed))
        }
      }
    }
  }

  const selectedDate =
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseISODate(value) : undefined

  return (
    <div ref={containerRef} className={className}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-neutral-700"
        >
          {label}
        </label>
      )}
      <div className="relative">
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
        {showPicker && (
          <div className="absolute left-0 top-full z-50 mt-2 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg">
            <Calendar
              mode="single"
              selected={selectedDate}
              defaultMonth={selectedDate}
              onSelect={(date) => {
                if (date) {
                  onChange(toISODate(date))
                  setShowPicker(false)
                }
              }}
            />
          </div>
        )}
      </div>
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
