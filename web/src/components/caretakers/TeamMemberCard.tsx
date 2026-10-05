import { useState } from 'react'
import { ChevronRight, ClipboardList, PiggyBank, Plus, UserPlus, UserX } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { CaretakerMetricsRow } from './CaretakerMetricsRow'
import { AssignedSowMiniCard } from './AssignedSowMiniCard'
import type { Caretaker, Sow } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  assignedSows: Sow[]
  activeTaskCount: number
  overdueTaskCount: number
  completedTaskCount: number
  busy: boolean
  onAssignSows: () => void
  onRemove: () => void
  onAssignTask: () => void
  onCreateTask: () => void
  onReviewLeaveRequest: () => void
  onViewDetails: () => void
  /** Opens the same Caretaker Details modal as `onViewDetails`, but scrolled
   *  straight to its Overdue Tasks section (reuses that existing scroll
   *  behavior rather than adding a second one). */
  onViewOverdueTasks: () => void
}

/** Figma `Caretaker.tsx`'s Team Members card — redesigned as a compact
 *  caretaker *summary*, not an action panel: profile, the same 4-metric row
 *  used in `CaretakerDetailModal`, a trimmed Assigned Sows preview, two
 *  small secondary task actions, and a single primary "View Full Details"
 *  action. Farrowing is an Owner-granted permission (Phase 2 of the
 *  Caretaker Access redesign — lives in the modal's own Permissions
 *  section), kept off this card to avoid a duplicate toggle in two places. */
export function TeamMemberCard({
  caretaker,
  assignedSows,
  activeTaskCount,
  overdueTaskCount,
  completedTaskCount,
  busy,
  onAssignSows,
  onRemove,
  onAssignTask,
  onCreateTask,
  onReviewLeaveRequest,
  onViewDetails,
  onViewOverdueTasks,
}: Props) {
  const { t } = useLanguage()
  const hasPendingLeave = caretaker.leaveRequest?.status === 'pending'

  // Same In Gestation / Open split used by Sow Management → Sows, filtered
  // client-side over this caretaker's own assigned sows (no new data, no
  // backend call).
  const [sowFilter, setSowFilter] = useState<'inGestation' | 'open'>('inGestation')
  const sowsInGestation = assignedSows.filter((sow) => sow.status === 'In Gestation')
  const openSows = assignedSows.filter((sow) => sow.status !== 'In Gestation')
  const filteredAssignedSows = sowFilter === 'inGestation' ? sowsInGestation : openSows

  return (
    <div
      className={`rounded-2xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        hasPendingLeave ? 'border-amber-200' : 'border-neutral-100'
      }`}
    >
      {hasPendingLeave && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
          <span className="size-2 flex-shrink-0 rounded-full bg-amber-500" />
          <p className="flex-1 text-sm font-semibold text-amber-800">
            {t('leaveRequestBannerText', { name: caretaker.name })}
          </p>
          <button
            type="button"
            onClick={onReviewLeaveRequest}
            className="whitespace-nowrap text-sm font-bold text-amber-700 underline hover:text-amber-900"
          >
            {t('reviewButton')}
          </button>
        </div>
      )}

      {/* Profile — name and Active status stay grouped together (identity +
          current status read as one fact); Remove sits at the card's
          top-right, a small subtle destructive action that never competes
          with identity for attention. */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-sm ring-2 ring-emerald-50">
            <span className="text-base font-bold text-white">{caretaker.name.charAt(0).toUpperCase()}</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-bold leading-tight text-neutral-900">{caretaker.name}</h3>
              <span className="flex flex-shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {t('activeStatusLabel')}
              </span>
            </div>
            <p className="truncate text-xs text-neutral-500">{caretaker.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="flex flex-shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-red-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserX className="size-3.5" />
          {t('removeCaretaker')}
        </button>
      </div>

      {/* Metrics — identical treatment to the Details modal. A single
          divider here separates "who" from "workload", the one deliberate
          line on this card. */}
      <div className="mt-4 border-t border-neutral-100 pt-4">
        <CaretakerMetricsRow
          assignedSows={assignedSows.length}
          activeTasks={activeTaskCount}
          overdueTasks={overdueTaskCount}
          completedTasks={completedTaskCount}
          onOverdueClick={onViewOverdueTasks}
        />
      </div>

      {/* Assigned Sows */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-400">
            <PiggyBank className="size-3.5" />
            {t('assignedSowsLabel')}
          </h4>
          <button
            type="button"
            onClick={onAssignSows}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserPlus className="size-3.5" />
            {t('assignSowButton')}
          </button>
        </div>
        {assignedSows.length === 0 ? (
          <p className="text-xs text-neutral-400">{t('noSowsAssignedYet')}</p>
        ) : (
          <>
            {/* In Gestation / Open — same pill-switch visual language as
                Sow Management → Sows, scaled down to fit this compact
                section. */}
            <div className="mb-2 inline-flex gap-0 rounded-lg bg-neutral-100 p-0.5">
              <button
                type="button"
                onClick={() => setSowFilter('inGestation')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  sowFilter === 'inGestation'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <span className="size-1.5 rounded-full bg-emerald-600" />
                {t('inGestation')} ({sowsInGestation.length})
              </button>
              <button
                type="button"
                onClick={() => setSowFilter('open')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  sowFilter === 'open'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <span className="size-1.5 rounded-full bg-blue-600" />
                {t('openStatus')} ({openSows.length})
              </button>
            </div>

            {/* Fixed viewport — a controlled-height window onto the list,
                not a cap: In Gestation (1) and Open (8) render at the exact
                same height, so the card itself never resizes when the
                filter changes. `content-start` + `items-start` keep rows
                pinned to the top instead of stretching to fill the
                viewport when there's only one sow. */}
            <div
              className="h-[150px] overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-thumb:hover]:bg-neutral-300 [&::-webkit-scrollbar-track]:bg-transparent"
              style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
            >
              {filteredAssignedSows.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-xs text-neutral-400">
                    {sowFilter === 'inGestation' ? t('noAssignedSowsInGestation') : t('noAssignedSowsOpen')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 content-start items-start gap-2">
                  {filteredAssignedSows.map((sow) => (
                    <AssignedSowMiniCard key={sow.id} sow={sow} />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Secondary task actions — compact, equal-width pills, intentionally
          quieter than Assign Sows; the card's job is to summarize this
          Caretaker, not to surface every action. */}
      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onAssignTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ClipboardList className="size-3.5" />
          {t('assignTask')}
        </button>
        <button
          type="button"
          onClick={onCreateTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="size-3.5" />
          {t('newTaskButton')}
        </button>
      </div>

      {/* Footer — View Full Details is the only action here now (Remove
          moved to the header, top-right), so it can be the clear, single
          secondary action the card ends on. */}
      <div className="mt-4 border-t border-neutral-100 pt-3.5">
        <button
          type="button"
          onClick={onViewDetails}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
        >
          {t('viewFullDetails')}
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}
