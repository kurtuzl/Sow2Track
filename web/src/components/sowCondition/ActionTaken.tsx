import { useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { Check, Eye, Hourglass, House, Phone, Pill, User, Wheat } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { ACTION_QUICK_PICKS, NOTHING_YET_KEY, composeAction, splitAction } from '../../lib/actionTaken'
import type { TranslationKey } from '../../lib/i18n/translations'

/** Each pick's own icon, so it reads at a glance. */
const PICK_ICON: Partial<Record<TranslationKey, ComponentType<{ className?: string }>>> = {
  actionPickCalledVet: Phone,
  actionPickGaveMedication: Pill,
  actionPickIsolatedSow: House,
  actionPickIncreasedMonitoring: Eye,
  actionPickChangedFeedWater: Wheat,
  actionPickNothingYet: Hourglass,
}

/** "What was done?": tap what you did (tap again to drop it), plus an
 *  optional note of other details. `value`/`onChange` carry the one saved
 *  text ("Called the vet; Gave medication — vet comes tomorrow"). */
export function ActionPicksAndNote({
  value,
  onChange,
  compact = false,
}: {
  value: string
  onChange: (next: string) => void
  /** Smaller (History). */
  compact?: boolean
}) {
  const { t } = useLanguage()
  const labels = ACTION_QUICK_PICKS.map((k) => t(k))
  const nothingYet = t(NOTHING_YET_KEY)
  const [state, setState] = useState(() => splitAction(value, labels))
  // Our own last text — so a reset from outside (Cancel) is picked up, but
  // our own changes don't re-split while typing.
  const last = useRef(composeAction(state.picks, state.note))
  useEffect(() => {
    if (value !== last.current) {
      const next = splitAction(value, labels)
      last.current = value
      setState(next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function update(picks: string[], note: string) {
    // In the list's order, whatever order they were tapped in.
    const ordered = labels.filter((l) => picks.includes(l))
    setState({ picks: ordered, note })
    const text = composeAction(ordered, note)
    last.current = text
    onChange(text)
  }

  function toggle(label: string) {
    const on = state.picks.includes(label)
    let picks = on ? state.picks.filter((p) => p !== label) : [...state.picks, label]
    // "Nothing yet" can't sit with anything that was done.
    if (!on) picks = label === nothingYet ? [label] : picks.filter((p) => p !== nothingYet)
    update(picks, state.note)
  }

  return (
    <div className="space-y-2.5" data-testid="action-picks-and-note">
      <div className={`font-medium text-neutral-500 ${compact ? 'text-[11px]' : 'text-xs'}`}>{t('actionQuickPicksLabel')}</div>
      <div className="flex flex-wrap gap-1.5" data-testid="action-quick-picks">
        {ACTION_QUICK_PICKS.map((key) => {
          const label = t(key)
          const on = state.picks.includes(label)
          // Picked: green with a ✓; else its own icon.
          const Icon = on ? Check : (PICK_ICON[key] ?? Check)
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(label)}
              aria-pressed={on}
              aria-label={label}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                on
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <Icon className={`size-3.5 ${on ? 'text-emerald-600' : 'text-neutral-500'}`} />
              {label}
            </button>
          )
        })}
      </div>
      <textarea
        data-testid="action-note"
        rows={compact ? 2 : 2}
        value={state.note}
        onChange={(e) => update(state.picks, e.target.value)}
        placeholder={t('actionOtherDetails')}
        className={`w-full resize-none rounded-xl border border-neutral-300 bg-white px-3 py-2 placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      />
    </div>
  )
}

/** A saved "What was done": the picks as green tags, then the note. */
export function SavedActionText({ text, compact = false }: { text: string; compact?: boolean }) {
  const { t } = useLanguage()
  const { picks, note } = splitAction(text, ACTION_QUICK_PICKS.map((k) => t(k)))
  // "Nothing yet" is a to-do, not a done thing: amber, no check.
  const nothingYet = t(NOTHING_YET_KEY)
  return (
    <div className="space-y-1.5" data-testid="saved-action">
      {picks.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {picks.map((p) => (
            <span
              key={p}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                p === nothingYet
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              } ${compact ? 'text-[11px]' : 'text-xs'}`}
            >
              {p === nothingYet ? <Hourglass className="size-3" /> : <Check className="size-3" />}
              {p}
            </span>
          ))}
        </div>
      )}
      {note && <p className={`leading-relaxed text-neutral-700 ${compact ? 'text-xs' : 'text-sm'}`}>{note}</p>}
    </div>
  )
}

/** While typing: no name yet — it's saved under the viewer's account. */
export function SavedAsYouHint() {
  const { t } = useLanguage()
  return (
    <div className="flex items-center gap-1.5 text-xs text-neutral-500" data-testid="action-saved-as-you">
      <User className="size-3" />
      {t('actionSavedAsYou')}
    </div>
  )
}
