import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface MenuOption {
  value: string
  label: string
  /** A small icon before the label. */
  icon?: ReactNode
  /** A number on the right (e.g. how many sows). */
  count?: number
  /** Greyed (e.g. "No pen", "Keep her pen", "Choose a sow"). */
  muted?: boolean
  disabled?: boolean
  /** A thin line above this option. */
  dividerBefore?: boolean
  /** A small heading above the first option of each group ("Ready to breed (3)"). */
  group?: string
}

/**
 * The app's dropdown: a button and a rounded menu (✓ on the picked one,
 * counts on the right) instead of the browser's plain list. Closes on a
 * pick, a click outside or Escape. The menu floats above the page (never
 * cut off inside a scrolling window) and opens upward when there's no room
 * below. Every dropdown in the app uses it (same as Mobile's MenuSelect).
 */
export function MenuSelect({
  id,
  value,
  options,
  onChange,
  testId,
  ariaLabel,
  highlight = false,
  invalid = false,
  disabled = false,
  size = 'md',
  changed = false,
  leadingIcon,
  className = '',
}: {
  id?: string
  value: string
  options: MenuOption[]
  onChange: (value: string) => void
  testId?: string
  /** When there's no <label htmlFor={id}>. */
  ariaLabel?: string
  /** Green button (something is picked that changes what's shown). */
  highlight?: boolean
  /** Red border (something to fix). */
  invalid?: boolean
  disabled?: boolean
  /** 'md': as the Pen filter (default). 'field': a form box (same size as
   *  the text boxes). 'sm': a small box in a list row. */
  size?: 'md' | 'field' | 'sm'
  /** Light green (a row's value that differs from the others). */
  changed?: boolean
  /** An icon at the start of the button (e.g. the Tasks filter's). */
  leadingIcon?: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const [place, setPlace] = useState<CSSProperties>({})
  // Where the menu goes: under the button, or above it when there's no room.
  useLayoutEffect(() => {
    if (!open || !box.current) return
    const r = box.current.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 8
    const above = r.top - 8
    const up = below < 220 && above > below
    setPlace({
      position: 'fixed',
      left: r.left,
      width: Math.max(r.width, 192),
      maxHeight: Math.min(288, Math.max(120, up ? above - 6 : below - 6)),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    })
  }, [open])
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      const t = e.target as Node
      if (box.current?.contains(t) || menu.current?.contains(t)) return
      setOpen(false)
    }
    // The page (or its window) scrolls: the menu would drift — close it.
    const scrolled = (e: Event) => {
      if (menu.current && menu.current.contains(e.target as Node)) return
      setOpen(false)
    }
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', scrolled)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    // The picked one in view (long lists).
    menu.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', scrolled)
    }
  }, [open])
  const picked = options.find((o) => o.value === value) ?? options[0]
  const sm = size === 'sm'

  const look = invalid
    ? 'border-red-400 bg-white text-neutral-900'
    : highlight
      ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-800'
      : changed
        ? 'border-emerald-400 bg-emerald-50 font-semibold text-neutral-900'
        : sm
          ? 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-300'
          : 'border-neutral-300 bg-white text-neutral-900 hover:border-neutral-400'

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between gap-2 border text-left transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 ${
          sm ? 'rounded-lg px-2 py-1.5 text-[13px]' : size === 'field' ? 'rounded-xl px-4 py-3 text-sm' : 'rounded-xl px-3 py-2.5 text-sm'
        } ${invalid ? 'focus:ring-red-300' : 'focus:ring-emerald-500'} ${look}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon}
          {picked?.icon}
          <span className={`truncate ${picked?.muted && !highlight ? 'text-neutral-600' : ''}`}>{picked?.label}</span>
        </span>
        <ChevronDown className={`flex-shrink-0 text-neutral-400 transition-transform ${sm ? 'size-3.5' : 'size-4'} ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && createPortal(
        <ul
          ref={menu}
          role="listbox"
          aria-label={ariaLabel}
          style={place}
          className="z-[80] overflow-y-auto rounded-2xl border border-neutral-200 bg-white py-1.5 shadow-lg"
        >
          {options.map((o, i) => {
            const on = o.value === value
            const newGroup = o.group && o.group !== options[i - 1]?.group
            return [
              (o.dividerBefore || (newGroup && i > 0)) && <li key={`${o.value}-line`} aria-hidden="true" className="my-1 border-t border-neutral-100" />,
              newGroup && (
                <li key={`${o.value}-group`} role="presentation" className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                  {o.group}
                </li>
              ),
              <li key={o.value || '__empty'}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  data-value={o.value}
                  disabled={o.disabled}
                  data-testid={testId ? `${testId}-option-${o.value || 'empty'}` : undefined}
                  onClick={() => {
                    onChange(o.value)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    on ? 'bg-emerald-50 font-semibold text-emerald-800' : o.muted ? 'text-neutral-500 hover:bg-neutral-50' : 'text-neutral-800 hover:bg-neutral-50'
                  }`}
                >
                  <span className="flex w-4 flex-shrink-0 justify-center">{on && <Check className="size-4 text-emerald-600" aria-hidden="true" />}</span>
                  {o.icon}
                  {/* Pen-size menus: one line; form menus: long words wrap (a sow and why). */}
                  <span className={`min-w-0 flex-1 ${size === 'md' ? 'truncate' : ''}`}>{o.label}</span>
                  {o.count !== undefined && (
                    <span className={`flex-shrink-0 text-xs tabular-nums ${on ? 'text-emerald-700' : 'text-neutral-400'}`}>{o.count}</span>
                  )}
                </button>
              </li>,
            ]
          })}
        </ul>,
        document.body,
      )}
    </div>
  )
}
