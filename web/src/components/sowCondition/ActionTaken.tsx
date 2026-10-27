import { useEffect, useRef, useState } from 'react'
import { User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import {
  ACTION_QUICK_PICKS,
  GIVEN_MEDICINES,
  GIVEN_VITAMINS,
  MEDICINE_KEY,
  NOTHING_YET_KEY,
  VITAMINS_KEY,
  actionLine,
  composeAction,
  joinGiven,
  pickWords,
  splitAction,
  splitGiven,
} from '../../lib/actionTaken'
import type { TranslationKey } from '../../lib/i18n/translations'

/** "Also add to her care records" — only while she's In Gestation or After
 *  Farrowing (care records exist only then). */
export interface CareChoice {
  checked: boolean
  onChange: (checked: boolean) => void
}

/** The quick choices' chip (mockup `.act`). */
function actChip(on: boolean) {
  return `rounded-full border px-2.5 py-[5px] text-xs transition-colors ${
    on
      ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800'
      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
  }`
}

/** "What was done?": tap what you did (tap again to drop it). Medicine or
 *  vitamins also asks "What did you give?" (optional, with suggestions);
 *  then an optional note of other details. `value`/`onChange` carry the one
 *  saved text ("Gave medicine / injection; Asked vet / technician —
 *  Oxytetracycline, 5 ml — vet comes tomorrow"). */
export function ActionPicksAndNote({
  value,
  onChange,
  compact = false,
  care = null,
}: {
  value: string
  onChange: (next: string) => void
  /** Smaller (History). */
  compact?: boolean
  care?: CareChoice | null
}) {
  const { t } = useLanguage()
  const { labels, aliases } = pickWords(t)
  const nothingYet = t(NOTHING_YET_KEY)
  const medicineWord = t(MEDICINE_KEY)
  const vitaminsWord = t(VITAMINS_KEY)
  const load = (text: string) => {
    const { picks, note } = splitAction(text, labels, aliases)
    const asks = picks.includes(medicineWord) || picks.includes(vitaminsWord)
    return { picks, ...splitGiven(note, asks) }
  }
  const [state, setState] = useState(() => load(value))
  // Our own last text — so a reset from outside (Cancel) is picked up, but
  // our own changes don't re-split while typing.
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setState(load(value))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const medicine = state.picks.includes(medicineWord)
  const vitamins = state.picks.includes(vitaminsWord)
  const asksGiven = medicine || vitamins

  function update(next: { picks: string[]; given: string; details: string }) {
    // In the list's order, whatever order they were tapped in.
    const picks = labels.filter((l) => next.picks.includes(l))
    setState({ ...next, picks })
    const asks = picks.includes(medicineWord) || picks.includes(vitaminsWord)
    const text = composeAction(picks, asks ? joinGiven(next.given, next.details) : next.details)
    last.current = text
    onChange(text)
  }

  function toggle(label: string) {
    const on = state.picks.includes(label)
    let picks = on ? state.picks.filter((p) => p !== label) : [...state.picks, label]
    // "Nothing yet" can't sit with anything that was done.
    if (!on) picks = label === nothingYet ? [label] : picks.filter((p) => p !== nothingYet)
    update({ ...state, picks })
  }

  function suggest(word: string) {
    const given = state.given.trim()
    update({ ...state, given: given ? `${given.replace(/,$/, '')}, ${word}` : word })
  }

  const suggestions = [...(medicine ? GIVEN_MEDICINES : []), ...(vitamins ? GIVEN_VITAMINS : [])].map((w) =>
    w.startsWith('given') ? t(w as TranslationKey) : w,
  )
  const field = `w-full rounded-[10px] border border-neutral-300 bg-white px-2.5 py-2 placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
    compact ? 'text-xs' : 'text-[13px]'
  }`

  return (
    <div className="flex flex-col gap-2" data-testid="action-picks-and-note">
      <div className="flex flex-wrap gap-1.5" data-testid="action-quick-picks">
        {ACTION_QUICK_PICKS.map((key) => {
          const label = t(key)
          const on = state.picks.includes(label)
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(label)}
              aria-pressed={on}
              aria-label={label}
              className={actChip(on)}
            >
              {label}
            </button>
          )
        })}
      </div>

      {asksGiven && (
        <div
          data-testid="action-given"
          className="flex w-full flex-col gap-2 rounded-xl border border-dashed border-emerald-200 bg-[#f6fffb] px-3 py-2.5"
        >
          <div className="flex justify-between text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
            {t('givenLabel')}
            <span className="font-normal normal-case tracking-normal">{t('optional').toLowerCase()}</span>
          </div>
          <input
            data-testid="action-given-input"
            value={state.given}
            onChange={(e) => update({ ...state, given: e.target.value })}
            placeholder={medicine ? t('givenPlaceholderMed') : t('givenPlaceholderVit')}
            className={field}
          />
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((word) => (
              <button
                key={word}
                type="button"
                data-testid="action-given-suggestion"
                onClick={() => suggest(word)}
                className="rounded-full border border-neutral-200 bg-white px-[9px] py-[3px] text-[11.5px] text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                + {word}
              </button>
            ))}
          </div>
          {care && (
            <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-neutral-700">
              <input
                type="checkbox"
                data-testid="action-add-care"
                checked={care.checked}
                onChange={(e) => care.onChange(e.target.checked)}
                className="mt-0.5 accent-emerald-600"
              />
              <span>
                {t('givenAddCare')}
                <small className="block text-neutral-500">{t('givenAddCareHint')}</small>
              </span>
            </label>
          )}
          {medicine && <div className="text-[11.5px] text-amber-800">{t('givenAntibioticNote')}</div>}
        </div>
      )}

      <textarea
        data-testid="action-note"
        rows={2}
        value={state.details}
        onChange={(e) => update({ ...state, details: e.target.value })}
        placeholder={t('actionOtherDetails')}
        className={`min-h-[54px] resize-y ${field}`}
      />
    </div>
  )
}

/** A saved "What was done": the choices in bold, then what was given / the
 *  note — "Gave medicine / injection · Asked vet / technician — Oxytetracycline". */
export function SavedActionText({ text, compact = false }: { text: string; compact?: boolean }) {
  const { t } = useLanguage()
  const { picks, note } = actionLine(text, t)
  return (
    <div data-testid="saved-action" className={`text-neutral-700 ${compact ? 'text-xs' : 'text-[12.5px]'}`}>
      {picks && <b className="font-semibold text-neutral-900">{picks}</b>}
      {picks && note && ' — '}
      {note}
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
