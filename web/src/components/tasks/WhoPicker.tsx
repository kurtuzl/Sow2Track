import { useState } from 'react'
import { Search, User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { CaretakerAvatar } from '../caretakers/CaretakerSummary'

/** One person who can take it; [note] shows on the right (e.g. "2 farrowings"). */
export interface WhoOption {
  id: string
  name: string
  note?: string
}

interface WhoPickerProps {
  /** Caretakers who can take the task. */
  caretakers: WhoOption[]
  /** '' = Me (the Owner). */
  value: string
  onChange: (value: string) => void
  /** Show "Me" (default true). */
  allowMe?: boolean
  disabled?: boolean
  /** The heading; null hides it (when the window's title already asks). */
  label?: string | null
}

/** More people than this: a search box above the list. */
const SEARCH_FROM = 7

/** "Who will do it?" — Me or a caretaker, as one list going down (the same
 *  with 1 caretaker or 10; a search box when there are many). Used by every
 *  Owner window that gives work to someone, so they all look the same. */
export function WhoPicker({ caretakers, value, onChange, allowMe = true, disabled, label }: WhoPickerProps) {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const heading = label === undefined ? t('assignTo') : label
  const options: (WhoOption & { me?: boolean })[] = [
    ...(allowMe ? [{ id: '', name: t('whoMeOwner'), me: true }] : []),
    ...caretakers,
  ]
  const searchable = options.length >= SEARCH_FROM
  const q = query.trim().toLowerCase()
  // The picked one always stays in view while searching.
  const shown = q ? options.filter((o) => o.me || o.id === value || o.name.toLowerCase().includes(q)) : options

  return (
    <div>
      {heading && <p className="mb-2 text-sm font-medium text-neutral-700">{heading}</p>}
      {searchable && (
        <div className="relative mb-2">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            data-testid="who-search"
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('whoSearchPlaceholder')}
            className="w-full rounded-xl border border-neutral-300 py-2.5 pl-9 pr-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      )}
      <div
        role="radiogroup"
        aria-label={heading ?? t('assignTo')}
        className="max-h-72 divide-y divide-neutral-100 overflow-y-auto rounded-xl border border-neutral-200"
      >
        {shown.map((o) => {
          const on = value === o.id
          return (
            <button
              key={o.id || 'me'}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              data-testid={`who-${o.id || 'me'}`}
              onClick={() => onChange(o.id)}
              className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm transition-colors disabled:opacity-60 ${
                on ? 'bg-emerald-50' : 'bg-white hover:bg-neutral-50'
              }`}
            >
              <span
                className={`flex size-4 flex-shrink-0 items-center justify-center rounded-full border-2 ${
                  on ? 'border-emerald-600' : 'border-neutral-300'
                }`}
              >
                {on && <span className="size-2 rounded-full bg-emerald-600" />}
              </span>
              {o.me ? (
                <span
                  data-testid="who-me-avatar"
                  // The Owner: a person on saturated slate grey (caretakers are green).
                  className="flex size-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-600 text-white ring-2 ring-white"
                >
                  <User aria-hidden="true" className="size-4" />
                </span>
              ) : (
                <CaretakerAvatar name={o.name} size="sm" />
              )}
              <span className={`min-w-0 flex-1 truncate ${on ? 'font-semibold text-emerald-800' : 'font-medium text-neutral-800'}`}>
                {o.name}
              </span>
              {o.note && <span className="flex-shrink-0 text-xs text-neutral-500">{o.note}</span>}
            </button>
          )
        })}
        {shown.length === 0 && <p className="px-3.5 py-3 text-sm text-neutral-400">{t('noResultsFound')}</p>}
      </div>
    </div>
  )
}
