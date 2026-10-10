import { useState, type ReactNode } from 'react'
import { ChevronDown, Info, Sparkles } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'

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

export interface ToolbarTab {
  key: string
  label: string
  count: number
  icon: ReactNode
  testId?: string
}

/** The timeline card's own header: Sow / Piglets tabs (or a title when
 *  there's only one view) and a compact Recommended Schedule action. */
export function TimelineToolbar({
  tabs,
  activeKey,
  onTab,
  title,
  subtitle,
  recommended,
}: {
  tabs: ToolbarTab[]
  activeKey: string
  onTab: (key: string) => void
  title?: string
  subtitle?: string
  recommended: { hint: string; onView: () => void; onApply: () => void } | null
}) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-neutral-100 px-4 py-3">
      {tabs.length > 1 ? (
        <div role="tablist" className="inline-flex gap-0 rounded-xl bg-neutral-100 p-1">
          {tabs.map((tab) => {
            const active = tab.key === activeKey
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={tab.testId}
                onClick={() => onTab(tab.key)}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {tab.icon}
                {tab.label}
                <span
                  className={`rounded-full px-1.5 text-[10px] font-bold ${
                    active ? 'bg-neutral-100 text-neutral-600' : 'bg-neutral-200/70 text-neutral-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        title && (
          <div className="min-w-0">
            <span className="text-sm font-semibold text-neutral-800">{title}</span>
            {subtitle && <p className="text-[11px] text-neutral-500">{subtitle}</p>}
          </div>
        )
      )}

      {recommended && (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <div className="hidden min-w-0 text-right lg:block">
            <p className="flex items-center justify-end gap-1 text-xs font-semibold text-neutral-700">
              <Sparkles className="size-3.5 text-emerald-500" />
              {t('vaxRecommendedScheduleTitle')}
            </p>
            <p className="text-[11px] text-neutral-400">{recommended.hint}</p>
          </div>
          <button
            type="button"
            onClick={recommended.onView}
            className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
          >
            {t('vaxViewRecommendedScheduleButton')}
          </button>
          <button
            type="button"
            onClick={recommended.onApply}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            {t('vaxApplyRecommendedScheduleButton')}
          </button>
        </div>
      )}
    </div>
  )
}

/** A titled, collapsible block (e.g. "Before farrowing: 4 done · 1 not
 *  done" under a lactating sow, or each stage of a past cycle). */
export function CollapsibleSection({
  title,
  summary,
  tag,
  defaultOpen = false,
  testId,
  children,
}: {
  title: string
  summary?: string
  tag?: string
  defaultOpen?: boolean
  testId?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div data-testid={testId} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-neutral-50"
      >
        <ChevronDown className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${open ? '' : '-rotate-90'}`} />
        <span className="text-sm font-semibold text-neutral-800">{title}</span>
        {summary && <span className="truncate text-xs text-neutral-500">{summary}</span>}
        {tag && (
          <span className="ml-auto flex-shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">
            {tag}
          </span>
        )}
      </button>
      {open && <div className="border-t border-neutral-100">{children}</div>}
    </div>
  )
}
