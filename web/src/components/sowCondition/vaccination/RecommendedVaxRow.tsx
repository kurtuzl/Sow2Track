import { CheckCircle2, Plus } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import type { RecommendedScheduleEntry } from '../../../lib/vaccinationRecommendations'
import { CATEGORY_STYLES } from './categoryStyles'

interface Props {
  entry: RecommendedScheduleEntry
  disabled?: boolean
  /** Timing has passed: the button records it as done instead of planning. */
  passed?: boolean
  onAdd: () => void
}

/** One row inside the Recommended Schedule modal/panel — a suggestion, not
 *  a record, so it lives entirely outside the timeline grid (see
 *  RecommendedScheduleModal.tsx). Its own "+ Add" opens the existing
 *  Add/Edit Vax Record modal pre-filled; nothing is created just by this
 *  row being shown. */
export function RecommendedVaxRow({ entry, disabled, passed, onAdd }: Props) {
  const { t } = useLanguage()
  const cat = CATEGORY_STYLES[entry.item.category]

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-100 bg-white px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <cat.Icon className="size-4 flex-shrink-0 text-neutral-400" />
        <p className="min-w-0 truncate text-sm font-semibold text-neutral-800">
          <span className="font-normal text-neutral-400">{entry.timingLabel} — </span>
          <span>{entry.item.name}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onAdd}
        disabled={disabled}
        className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-600 transition-colors hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {passed ? <CheckCircle2 className="size-3.5" /> : <Plus className="size-3.5" />}
        {t(passed ? 'vaxRecordDoneShort' : 'vaxAddShort')}
      </button>
    </div>
  )
}
