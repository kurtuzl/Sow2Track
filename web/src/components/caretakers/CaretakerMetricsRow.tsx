import { AlertTriangle, CheckCircle2, ClipboardList, PiggyBank } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

interface Props {
  assignedSows: number
  activeTasks: number
  overdueTasks: number
  completedTasks: number
  /** When set, the Overdue column becomes a button (used by the Team Member
   *  card and the modal to open/scroll to the Overdue Tasks section) instead
   *  of a plain figure. */
  onOverdueClick?: () => void
}

type Tone = 'neutral' | 'emerald' | 'amber' | 'red'

// One subtle tint per tone, applied identically to icon/number/label/cell
// background across all four stats — the same semantic-color idea the
// Overdue cell already used, now shared by all four: 0 = neutral, >0 = the
// stat's meaning (assigned/completed = green, active work = amber,
// overdue = red). Kept deliberately light (a faint cell wash, not a
// saturated card) so the row still reads as ONE group, not four competing
// colored cards.
const TONES: Record<Tone, { cell: string; icon: string; value: string; label: string }> = {
  neutral: { cell: '', icon: 'text-neutral-400', value: 'text-neutral-900', label: 'text-neutral-500' },
  emerald: {
    cell: 'bg-emerald-50/60',
    icon: 'text-emerald-500',
    value: 'text-emerald-700',
    label: 'text-emerald-600',
  },
  amber: {
    cell: 'bg-amber-50/60',
    icon: 'text-amber-500',
    value: 'text-amber-700',
    label: 'text-amber-600',
  },
  red: { cell: 'bg-red-50/60', icon: 'text-red-500', value: 'text-red-600', label: 'text-red-500' },
}

function Stat({
  icon: Icon,
  value,
  label,
  tone,
}: {
  icon: typeof PiggyBank
  value: number
  label: string
  tone: Tone
}) {
  const c = TONES[tone]
  return (
    <div className={`px-2 py-3 text-center transition-colors ${c.cell}`}>
      <Icon className={`mx-auto size-4 ${c.icon}`} />
      <div className={`mt-1.5 text-xl font-bold leading-none ${c.value}`}>{value}</div>
      <div className={`mt-1 text-[11px] ${c.label}`}>{label}</div>
    </div>
  )
}

/** One unified 4-cell metrics row — shared verbatim between the Team Member
 *  card and the Caretaker Details modal so the two always look like the same
 *  component system. A SINGLE coherent group (one neutral container, hairline
 *  dividers between cells): each cell stays neutral at zero and picks up a
 *  soft semantic tint only once it has something to report — Assigned Sows
 *  and Completed in green, Active Tasks in amber, Overdue in red. The number
 *  is the strongest element in each cell, the label secondary. */
export function CaretakerMetricsRow({
  assignedSows,
  activeTasks,
  overdueTasks,
  completedTasks,
  onOverdueClick,
}: Props) {
  const { t } = useLanguage()
  const hasOverdue = overdueTasks > 0

  const overdueContent = (
    <Stat icon={AlertTriangle} value={overdueTasks} label={t('overdueTasksLabel')} tone={hasOverdue ? 'red' : 'neutral'} />
  )

  return (
    <div className="grid grid-cols-4 divide-x divide-neutral-200/70 overflow-hidden rounded-xl border border-neutral-100 bg-neutral-50">
      <Stat
        icon={PiggyBank}
        value={assignedSows}
        label={t('assignedSowsLabel')}
        tone={assignedSows > 0 ? 'emerald' : 'neutral'}
      />
      <Stat
        icon={ClipboardList}
        value={activeTasks}
        label={t('activeTasksLabel')}
        tone={activeTasks > 0 ? 'amber' : 'neutral'}
      />
      {onOverdueClick ? (
        <button type="button" onClick={onOverdueClick} className="transition-colors hover:brightness-95">
          {overdueContent}
        </button>
      ) : (
        overdueContent
      )}
      <Stat
        icon={CheckCircle2}
        value={completedTasks}
        label={t('completedLabel')}
        tone={completedTasks > 0 ? 'emerald' : 'neutral'}
      />
    </div>
  )
}
