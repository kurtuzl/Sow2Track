import { useLanguage } from '../../hooks/useLanguage'

interface WhoPickerProps {
  /** Caretakers who can take the task. */
  caretakers: { id: string; name: string }[]
  /** '' = Me (the Owner). */
  value: string
  onChange: (value: string) => void
  /** Show "Me" (default true). */
  allowMe?: boolean
  disabled?: boolean
}

/** "Who will do it?" — Me or a caretaker, as big buttons (a list when there
 *  are many caretakers). Used by every Owner task form. */
export function WhoPicker({ caretakers, value, onChange, allowMe = true, disabled }: WhoPickerProps) {
  const { t } = useLanguage()
  const options = [...(allowMe ? [{ id: '', name: t('taskWhoMe') }] : []), ...caretakers]

  if (options.length > 5) {
    return (
      <div>
        <label htmlFor="task-who" className="mb-1.5 block text-sm font-medium text-neutral-700">
          {t('assignTo')}
        </label>
        <select
          id="task-who"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          {options.map((o) => (
            <option key={o.id || 'me'} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>
    )
  }

  return (
    <div role="radiogroup" aria-label={t('assignTo')}>
      <p className="mb-2 text-sm font-medium text-neutral-700">{t('assignTo')}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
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
              className={`flex items-center gap-2 rounded-xl border-2 px-3.5 py-2.5 text-sm font-medium transition-colors disabled:opacity-60 ${
                on ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700 hover:border-neutral-300'
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${on ? 'border-emerald-600' : 'border-neutral-300'}`}
              >
                {on && <span className="h-2 w-2 rounded-full bg-emerald-600" />}
              </span>
              {o.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
