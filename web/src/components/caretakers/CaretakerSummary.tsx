import { useLanguage } from '../../hooks/useLanguage'
import { caretakerTone, type CaretakerTone } from '../../lib/caretakerTasks'

/** The colours of each status — pill, dot and the card's edge stripe. */
const TONE: Record<CaretakerTone, { pill: string; dot: string; stripe: string }> = {
  ok: { pill: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', stripe: 'bg-emerald-500' },
  today: { pill: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500', stripe: 'bg-amber-400' },
  late: { pill: 'border-red-200 bg-red-50 text-red-700', dot: 'bg-red-500', stripe: 'bg-red-500' },
}

/** On track (green) / Due today (amber) / N overdue (red). */
export function CaretakerStatusPill({ overdue, dueToday, testId }: { overdue: number; dueToday: number; testId?: string }) {
  const { t } = useLanguage()
  const tone = caretakerTone(overdue, dueToday)
  const text =
    tone === 'late' ? t('vaxOverdueCount', { n: overdue }) : tone === 'today' ? t('ctStatusDueToday') : t('ctStatusOnTrack')
  return (
    <span
      data-testid={testId}
      className={`flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE[tone].pill}`}
    >
      <span className={`size-1.5 rounded-full ${TONE[tone].dot}`} />
      {text}
    </span>
  )
}

/** The thin coloured edge on the left of a card — who's behind, at a glance. */
export function CaretakerStripe({ overdue, dueToday }: { overdue: number; dueToday: number }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-y-0 left-0 w-1 ${TONE[caretakerTone(overdue, dueToday)].stripe}`}
    />
  )
}

/** Tasks done as a green ring with the percentage inside. */
export function ProgressRing({ done, total, size = 56 }: { done: number; total: number; size?: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  const stroke = size >= 64 ? 7 : 6
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div data-testid="progress-ring" className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-emerald-100" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          className="stroke-emerald-500 transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-emerald-800">
        {pct}%
      </span>
    </div>
  )
}

/** Sows · Open · Done — numbers in one row, no boxes; Open amber when
 *  something is due today, red when overdue; Done green. */
export function CaretakerStats({
  sows,
  open,
  done,
  overdue,
  dueToday = 0,
}: {
  sows: number
  open: number
  done: number
  overdue: number
  dueToday?: number
}) {
  const { t } = useLanguage()
  const tone = caretakerTone(overdue, dueToday)
  const cells = [
    { key: 'sows', value: sows, label: t('assignedSowsLabel'), num: 'text-neutral-900' },
    {
      key: 'tasks',
      value: open,
      label: t('navTasks'),
      num: tone === 'late' ? 'text-red-600' : tone === 'today' ? 'text-amber-600' : 'text-neutral-900',
    },
    { key: 'completed', value: done, label: t('taskStatCompleted'), num: 'text-emerald-700' },
  ]
  return (
    <div className="grid flex-1 grid-cols-3 divide-x divide-neutral-100">
      {cells.map((c) => (
        <div key={c.key} className="min-w-0 px-3 first:pl-0">
          <div data-testid={`stat-${c.key}`} className={`text-xl font-semibold leading-none ${c.num}`}>
            {c.value}
          </div>
          <div className="mt-1 truncate text-xs text-neutral-500">{c.label}</div>
        </div>
      ))}
    </div>
  )
}

/** The green circle with their first letter (a soft green ring). */
export function CaretakerAvatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <div
      className={`flex flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 font-semibold text-white ring-4 ring-white ${
        size === 'lg' ? 'size-12 text-lg' : 'size-10 text-base'
      }`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  )
}
