import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin, Plus } from 'lucide-react'
import { MenuSelect } from '../ui/MenuSelect'
import { useLanguage } from '../../hooks/useLanguage'
import { NO_PEN, farmPens, inPen, samePen, suggestPens } from '../../lib/pens'

const NEW = '__new'
const selectCls =
  'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

/**
 * "Which pen is she in now?" / "Which pen does she go back to?" — optional:
 * the farm's pens, "— Keep her pen —" (value ''), or a new one typed. Used in
 * Mark as moved, her litter's end and Pregnancy lost. Same as Mobile.
 */
export function PenPickField({
  label,
  hint,
  pens,
  current,
  value,
  onChange,
  testId,
}: {
  label: string
  hint?: string
  /** The farm's pens. */
  pens: string[]
  /** Her pen now — "Keep {pen}". */
  current: string
  /** '' = keep her pen; else the pen picked or typed. */
  value: string
  onChange: (pen: string) => void
  testId?: string
}) {
  const { t } = useLanguage()
  const listed = value === '' || pens.includes(value)
  const [typing, setTyping] = useState(!listed)
  return (
    <div data-testid={testId} className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
      <label htmlFor={`${testId ?? 'pen'}-select`} className="mb-1.5 block text-sm font-semibold text-neutral-800">
        {label} <span className="font-normal text-neutral-400">({t('optional')})</span>
      </label>
      <MenuSelect
        id={`${testId ?? 'pen'}-select`}
        testId={testId ? `${testId}-select` : undefined}
        value={typing ? NEW : value}
        onChange={(v) => {
          if (v === NEW) {
            setTyping(true)
            onChange('')
          } else {
            setTyping(false)
            onChange(v)
          }
        }}
        options={[
          { value: '', label: current ? t('penKeep', { pen: current }) : t('penKeepNone'), muted: true },
          ...pens.map((p, i) => ({
            value: p,
            label: p,
            icon: <MapPin className="size-4 flex-shrink-0 text-neutral-400" aria-hidden="true" />,
            dividerBefore: i === 0,
          })),
          { value: NEW, label: t('penNewOption'), icon: <Plus className="size-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />, dividerBefore: true },
        ]}
      />
      {typing && (
        <input
          id={`${testId ?? 'pen'}-new`}
          data-testid={testId ? `${testId}-new` : undefined}
          autoFocus
          maxLength={100}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t('penNewPlaceholder')}
          className={`${selectCls} mt-2`}
        />
      )}
      {hint && <p className="mt-1.5 text-xs text-neutral-500">{hint}</p>}
    </div>
  )
}

/**
 * The "Pen / cage" field of Add / Edit sow and boar, with the farm's pens to
 * tap — so "pen2" and "Pen 2" don't become two pens. Same as Mobile.
 */
export function PenSuggestions({ typed, pens, onPick }: { typed: string; pens: string[]; onPick: (pen: string) => void }) {
  const { t } = useLanguage()
  if (pens.length === 0) return null
  const same = typed.trim() ? samePen(typed, pens) : null
  const shown = suggestPens(typed, pens)
  return (
    <div data-testid="pen-suggestions" className="mt-1.5">
      <p className="mb-1 text-xs text-neutral-500">
        {typed.trim() && !same && shown.length > 0 ? t('penSuggestMatch') : t('penSuggestTitle')}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {(shown.length > 0 ? shown : pens).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPick(p)}
            className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
              same === p
                ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-700'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      {typed.trim() && same && same !== typed.trim() && (
        <p data-testid="pen-saved-as" className="mt-1.5 text-xs text-amber-700">
          {t('penSavedAs', { pen: same })}
        </p>
      )}
      {typed.trim() && !same && shown.length === 0 && (
        <p className="mt-1.5 text-xs text-neutral-500">{t('penNewPen', { pen: typed.trim() })}</p>
      )}
    </div>
  )
}

/** "Pen: [All pens ▾]" — hidden when no sow (or boar) has a pen. */
export function PenFilter({
  pens: allPens,
  value,
  onChange,
  testId = 'pen-filter',
  showWithoutPens = false,
}: {
  /** Every pen of the items on the page (with '' / null for "no pen"). */
  pens: (string | null | undefined)[]
  value: string
  onChange: (value: string) => void
  testId?: string
  /** Show it even when none of these items has a pen (the farm uses pens). */
  showWithoutPens?: boolean
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Closes on a click outside or Escape.
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const pens = farmPens(allPens)
  if (pens.length === 0 && !showWithoutPens) return null
  // How many are in each pen (and with none).
  const countOf = (filter: string) => allPens.filter((p) => inPen(p, filter)).length
  const noneCount = countOf(NO_PEN)
  const picked = value === '' ? t('penFilterAll') : value === NO_PEN ? t('penNone') : value
  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
  }
  const row = (v: string, label: string, count: number, opts: { pin?: boolean; muted?: boolean } = {}) => {
    const on = value === v
    return (
      <li key={v || 'all'}>
        <button
          type="button"
          role="option"
          aria-selected={on}
          data-testid={`${testId}-option-${v === '' ? 'all' : v === NO_PEN ? 'none' : v}`}
          onClick={() => pick(v)}
          className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
            on ? 'bg-emerald-50 font-semibold text-emerald-800' : opts.muted ? 'text-neutral-500 hover:bg-neutral-50' : 'text-neutral-800 hover:bg-neutral-50'
          }`}
        >
          <span className="flex w-4 flex-shrink-0 justify-center">{on && <Check className="size-4 text-emerald-600" aria-hidden="true" />}</span>
          {opts.pin && <MapPin className={`size-4 flex-shrink-0 ${on ? 'text-emerald-600' : 'text-neutral-400'}`} aria-hidden="true" />}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className={`flex-shrink-0 tabular-nums text-xs ${on ? 'text-emerald-700' : 'text-neutral-400'}`}>{count}</span>
        </button>
      </li>
    )
  }
  return (
    <div ref={box} className="relative inline-flex items-center gap-2 text-sm font-medium text-neutral-700">
      <MapPin className="size-4 text-neutral-400" aria-hidden="true" />
      <span>{t('penFilterLabel')}</span>
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-w-[9rem] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
          value ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-800' : 'border-neutral-300 bg-white text-neutral-900 hover:border-neutral-400'
        }`}
      >
        <span className="truncate">{picked}</span>
        <ChevronDown className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-full z-30 mt-1.5 max-h-80 w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-neutral-200 bg-white py-1.5 shadow-lg"
        >
          {row('', t('penFilterAll'), allPens.length)}
          <li aria-hidden="true" className="my-1 border-t border-neutral-100" />
          {pens.map((p) => row(p, p, countOf(p), { pin: true }))}
          {noneCount > 0 && (
            <>
              <li aria-hidden="true" className="my-1 border-t border-neutral-100" />
              {row(NO_PEN, t('penNone'), noneCount, { muted: true })}
            </>
          )}
        </ul>
      )}
    </div>
  )
}

/** "Group by pen" — a small on/off switch (the sow and boar lists). */
export function GroupByPenSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-testid="group-by-pen"
      onClick={() => onChange(!on)}
      className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
    >
      <span className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-600' : 'bg-neutral-300'}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
      {t('groupByPen')}
    </button>
  )
}

/** A pen's heading in a grouped list: "PEN 2 (3)" — "NO PEN" last. */
export function PenGroupHeading({ pen, count }: { pen: string; count: number }) {
  const { t } = useLanguage()
  return (
    <h3 data-testid="pen-group" className="mb-2 mt-1 flex items-baseline gap-2 text-sm font-semibold uppercase tracking-wide text-neutral-700">
      <MapPin className="size-4 self-center text-emerald-600" aria-hidden="true" />
      {pen || t('penNone')}
      <span className="font-normal normal-case tracking-normal text-neutral-400">({count})</span>
    </h3>
  )
}

/** "📍 Pen 2" on a card — nothing when the farm has no pens. */
export function PenTag({ pen, farmHasPens }: { pen: string | null | undefined; farmHasPens: boolean }) {
  const { t } = useLanguage()
  if (!farmHasPens) return null
  const p = (pen ?? '').trim()
  return (
    <span data-testid="pen-tag" className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600">
      <MapPin className="size-3.5 text-emerald-600" aria-hidden="true" />
      {p || t('penNone')}
    </span>
  )
}
