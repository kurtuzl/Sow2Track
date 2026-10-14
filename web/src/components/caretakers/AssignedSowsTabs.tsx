import { useState } from 'react'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import { sowListGroupOf, type SowListGroup } from '../../lib/vaccinationTimeline'
import { SOW_LIST_GROUPS } from '../../lib/sowListGroups'
import type { Breeding, Sow } from '../../lib/types'
import { AssignedSowMiniCard } from './AssignedSowMiniCard'

/**
 * A caretaker's Assigned Sows: In Gestation / Awaiting Check / After
 * Farrowing / Open tabs (from each sow's breeding records — same as Sows &
 * Boars) over a fixed-height list, so the panel never resizes when the tab
 * changes. Used by the Team Member card and Caretaker Details.
 */
export function AssignedSowsTabs({
  sows,
  breedings,
  viewportClassName,
  listClassName,
}: {
  sows: Sow[]
  breedings: Breeding[]
  /** Fixed height of the list window, e.g. "h-[150px]". */
  viewportClassName: string
  /** Layout of the rows, e.g. "space-y-2" or a grid. */
  listClassName: string
}) {
  const { t } = useLanguage()
  const [filter, setFilter] = useState<SowListGroup>('gestation')
  const today = getTodayString()
  const groupOf = (sow: Sow) => sowListGroupOf(sow, breedings, today)
  const shown = sows.filter((sow) => groupOf(sow) === filter)
  const current = SOW_LIST_GROUPS.find((g) => g.group === filter)!

  return (
    <>
      {/* Wraps onto a second line when the panel is narrow. */}
      <div className="mb-2 flex flex-wrap gap-0.5 rounded-lg bg-neutral-100 p-0.5">
        {SOW_LIST_GROUPS.map((g) => (
          <button
            key={g.group}
            type="button"
            data-testid={`assigned-sows-tab-${g.group}`}
            onClick={() => setFilter(g.group)}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              filter === g.group ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            <span className={`size-1.5 rounded-full ${g.dot}`} />
            {t(g.label)} ({sows.filter((sow) => groupOf(sow) === g.group).length})
          </button>
        ))}
      </div>

      <div
        className={`${viewportClassName} overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent`}
        style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
      >
        {shown.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-center text-xs text-neutral-400">{t(current.empty)}</p>
          </div>
        ) : (
          <div className={listClassName}>
            {shown.map((sow) => (
              <AssignedSowMiniCard key={sow.id} sow={sow} group={filter} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}
