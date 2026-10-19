import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

export type StatKey = 'due-today' | 'overdue' | 'upcoming' | 'completed'

const STATS: { key: StatKey; labelKey: TranslationKey; idle: string; active: string; text: string }[] = [
  {
    key: 'due-today',
    labelKey: 'taskStatDueToday',
    idle: 'border-amber-200 bg-amber-50',
    active: 'border-amber-500 bg-amber-50 ring-2 ring-amber-200',
    text: 'text-amber-700',
  },
  {
    key: 'overdue',
    labelKey: 'taskStatOverdue',
    idle: 'border-red-200 bg-red-50',
    active: 'border-red-500 bg-red-50 ring-2 ring-red-200',
    text: 'text-red-700',
  },
  {
    key: 'upcoming',
    labelKey: 'taskStatUpcoming',
    idle: 'border-neutral-200 bg-white',
    active: 'border-neutral-500 bg-white ring-2 ring-neutral-200',
    text: 'text-neutral-700',
  },
  {
    key: 'completed',
    labelKey: 'taskStatCompleted',
    idle: 'border-emerald-200 bg-emerald-50',
    active: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200',
    text: 'text-emerald-700',
  },
]

interface Props {
  counts: Record<StatKey, number>
  /** The tile whose list is shown (a ring), if any. */
  selected?: StatKey | null
  /** Tapping a tile — the screen shows (or clears) that list. */
  onSelect?: (key: StatKey) => void
  /** 'sm': the caretaker card's smaller tiles. */
  size?: 'md' | 'sm'
  /** Each tile's test id (the Tasks page keeps its own). */
  testIdOf?: (key: StatKey) => string
}

/** Due Today · Overdue · Upcoming · Completed — the Tasks page's stat cards,
 *  shared by Tasks, the caretaker card and Caretaker Details so they always
 *  look the same. Each one opens its list; the shown one gets a ring. */
export function TaskStatTiles({ counts, selected = null, onSelect, size = 'md', testIdOf = (k) => `task-stat-${k}` }: Props) {
  const { t } = useLanguage()
  const sm = size === 'sm'
  return (
    <div className={`grid grid-cols-2 sm:grid-cols-4 ${sm ? 'gap-2' : 'gap-4'}`}>
      {STATS.map((stat) => (
        <button
          key={stat.key}
          type="button"
          data-testid={testIdOf(stat.key)}
          aria-pressed={selected === stat.key}
          onClick={(e) => {
            e.stopPropagation()
            onSelect?.(stat.key)
          }}
          className={`rounded-xl border-2 text-left transition-all ${sm ? 'px-3 py-2' : 'p-3'} ${
            selected === stat.key ? stat.active : stat.idle
          }`}
        >
          <div data-testid={`stat-${stat.key}`} className={`font-bold ${sm ? 'text-xl' : 'text-2xl'} ${stat.text}`}>
            {counts[stat.key]}
          </div>
          <div className={`mt-0.5 truncate text-xs font-medium opacity-80 ${stat.text}`}>{t(stat.labelKey)}</div>
        </button>
      ))}
    </div>
  )
}
