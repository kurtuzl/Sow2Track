import { type ReactNode } from 'react'
import { Info, Sparkles } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import type { TranslationKey } from '../../../lib/i18n/translations'

// Small building blocks for the stage-based Vaccination layout: In Gestation
// (Before Farrowing + Farrowing), Lactating (After Farrowing + Piglets), and
// view-only history. Kept separate so VaccinationTab stays readable.

type Tone = 'emerald' | 'pink' | 'blue'

const NOTE_TONES: Record<Tone, string> = {
  emerald: 'border-emerald-100 bg-emerald-50 text-emerald-800',
  pink: 'border-pink-100 bg-pink-50 text-pink-800',
  blue: 'border-blue-100 bg-blue-50 text-blue-800',
}
const NOTE_ICON_TONES: Record<Tone, string> = {
  emerald: 'text-emerald-500',
  pink: 'text-pink-500',
  blue: 'text-blue-500',
}

/** "What can be done for this sow right now" — a visible callout, not a
 *  footnote. */
export function StageNote({ tone, testId, children }: { tone: Tone; testId?: string; children: ReactNode }) {
  return (
    <div data-testid={testId} className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${NOTE_TONES[tone]}`}>
      <Info className={`mt-0.5 size-3.5 flex-shrink-0 ${NOTE_ICON_TONES[tone]}`} />
      <p className="text-xs leading-relaxed">{children}</p>
    </div>
  )
}

const BAR_TONES: Record<Tone, { fill: string; knob: string; text: string }> = {
  emerald: { fill: 'from-emerald-400 to-emerald-600', knob: 'border-emerald-600', text: 'text-emerald-600' },
  pink: { fill: 'from-pink-300 to-pink-500', knob: 'border-pink-500', text: 'text-pink-600' },
  blue: { fill: 'from-blue-300 to-blue-500', knob: 'border-blue-500', text: 'text-blue-600' },
}

/** Thin labelled progress bar (gestation day / lactation day). */
export function StageProgress({
  tone,
  progress,
  start,
  middle,
  end,
}: {
  tone: Tone
  progress: number
  start: string
  middle: string
  end: string
}) {
  const pct = Math.max(0, Math.min(100, progress))
  const c = BAR_TONES[tone]
  return (
    <div>
      <div className="mb-1 flex justify-between text-[10px] text-neutral-400">
        <span>{start}</span>
        <span className={`font-semibold ${c.text}`}>{middle}</span>
        <span>{end}</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-neutral-100">
        <div className={`h-full rounded-full bg-gradient-to-r ${c.fill} transition-all`} style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 flex items-center" style={{ left: `${pct}%`, transform: 'translateX(-50%)' }}>
          <div className={`size-2.5 rounded-full border-2 bg-white shadow-sm ${c.knob}`} />
        </div>
      </div>
    </div>
  )
}

export type VaxSectionState = 'now' | 'waiting' | 'done' | 'viewOnly'

const SECTION_BADGE: Record<VaxSectionState, { cls: string; key: TranslationKey }> = {
  now: { cls: 'bg-emerald-100 text-emerald-700', key: 'vaxSectionNow' },
  waiting: { cls: 'bg-pink-100 text-pink-700', key: 'vaxDateAfterFarrowing' },
  done: { cls: 'bg-neutral-100 text-neutral-600', key: 'vaxSectionDone' },
  viewOnly: { cls: 'bg-neutral-100 text-neutral-500', key: 'vaxViewOnlyTag' },
}

/** The Before Farrowing / After Farrowing / Piglets filter. Same three
 *  options for every sow stage; each says where the work is — "Now", a pink
 *  dot while it waits for farrowing, or how many plans are still open. */
export function VaxSectionFilter<K extends string>({
  options,
  selected,
  onSelect,
}: {
  options: { key: K; title: string; state: VaxSectionState; openCount: number }[]
  selected: K
  onSelect: (key: K) => void
}) {
  const { t } = useLanguage()
  return (
    <div
      role="group"
      aria-label={t('vaxSectionFilterLabel')}
      data-testid="vax-section-filter"
      className="flex gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1"
    >
      {options.map((o) => {
        const active = o.key === selected
        return (
          <button
            key={o.key}
            type="button"
            data-testid={`vax-filter-${o.key}`}
            aria-pressed={active}
            onClick={() => onSelect(o.key)}
            className={`flex min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            {o.state === 'waiting' && (
              <span className="size-2 flex-shrink-0 rounded-full bg-pink-500" title={t('vaxDateAfterFarrowing')} />
            )}
            <span className="truncate">{o.title}</span>
            {o.state === 'now' ? (
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                {t('vaxSectionNow')}
              </span>
            ) : (
              o.openCount > 0 && (
                <span className="rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600">
                  {o.openCount}
                </span>
              )
            )}
          </button>
        )
      })}
    </div>
  )
}

/** The selected stage section — Before Farrowing, After Farrowing or
 *  Piglets. Same look for every sow stage; only its state badge (Now / Waits
 *  for farrowing / Done / View only) and its Recommended actions change. */
export function VaxSection({
  testId,
  title,
  state,
  summary,
  recommended,
  children,
}: {
  testId: string
  title: string
  state: VaxSectionState
  summary: string
  recommended: { count: number; onView: () => void; onApply?: () => void } | null
  children: ReactNode
}) {
  const { t } = useLanguage()
  const badge = SECTION_BADGE[state]
  return (
    <section data-testid={testId} data-state={state} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {/* The section tab above already shows its name. */}
          <h3 className="sr-only">{title}</h3>
          <span data-testid={`${testId}-badge`} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
            {t(badge.key)}
          </span>
          <span className="truncate text-xs text-neutral-500">{summary}</span>
        </div>
        {recommended && (
          <div className="flex flex-shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={recommended.onView}
              className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
            >
              <Sparkles className="size-3.5 text-emerald-500" />
              {t('vaxRecommendedCount', { n: recommended.count })}
            </button>
            {recommended.onApply && (
              <button
                type="button"
                onClick={recommended.onApply}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                {t('vaxApplyAll')}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="border-t border-neutral-100">{children}</div>
    </section>
  )
}
