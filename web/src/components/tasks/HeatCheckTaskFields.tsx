import { Check } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate } from '../../lib/dates'
import type { OpenHeatTask } from '../../lib/pregnancyCheck'
import type { Caretaker, Sow } from '../../lib/types'
import { WhoPicker } from './WhoPicker'

/** Who will do it: '' = Me (the Owner), else a caretaker's id (any active
 *  caretaker of the farm — no sow assignment any more). */
export type HeatWho = string

interface HeatCheckTaskFieldsProps {
  /** Sows waiting for their pregnancy check (the only ones a Heat Check task
   *  can be for). */
  sows: Sow[]
  caretakers: Caretaker[]
  openTasks: OpenHeatTask[]
  selectedSowIds: string[]
  onSelect: (ids: string[]) => void
  who: HeatWho
  onWho: (who: HeatWho) => void
  /** The selected sow's check window (one sow selected), for the hint. */
  windowHint: { round: 1 | 2; from: string; to: string } | null
  dayOf: (sowId: string) => number | null
  error?: string
}

/** Heat Check task: the sow first (only sows waiting for their check; one
 *  with an open Heat Check task can't be picked), then who will do it — Me
 *  (Owner) or any caretaker. */
export function HeatCheckTaskFields({
  sows,
  caretakers,
  openTasks,
  selectedSowIds,
  onSelect,
  who,
  onWho,
  windowHint,
  dayOf,
  error,
}: HeatCheckTaskFieldsProps) {
  const { t, language } = useLanguage()
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const selected = sows.filter((s) => selectedSowIds.includes(s.id))
  const active = caretakers.filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name }))

  function toggle(id: string) {
    onSelect(selectedSowIds.includes(id) ? selectedSowIds.filter((x) => x !== id) : [...selectedSowIds, id])
  }

  return (
    <div className="space-y-5" data-testid="heat-check-task-fields">
      <div>
        <p className="mb-1.5 text-sm font-medium text-neutral-700">
          {t('heatSowLabel')} <span className="text-red-500">*</span>
        </p>
        {sows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-200 px-4 py-3 text-sm text-neutral-500">
            {t('heatNoWaitingSows')}
          </p>
        ) : (
          <ul className="max-h-56 divide-y divide-neutral-100 overflow-y-auto rounded-xl border border-neutral-200">
            {sows.map((sow) => {
              const open = openTasks.find((o) => o.sowId === sow.id)
              const isSelected = selectedSowIds.includes(sow.id)
              const day = dayOf(sow.id)
              const line = open
                ? t('heatCheckTaskExists', {
                    name: open.assignedTo ? open.assigneeName || '—' : t('heatTaskYou'),
                    date: short(open.dueDate),
                  })
                : day !== null
                  ? t('heatCheckDayLine', { day })
                  : ''
              return (
                <li key={sow.id}>
                  <button
                    type="button"
                    disabled={Boolean(open)}
                    onClick={() => toggle(sow.id)}
                    data-testid={`heat-sow-${sow.id}`}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span
                      className={`flex size-4 flex-shrink-0 items-center justify-center rounded border ${
                        isSelected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="size-2.5 text-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-sm font-medium text-neutral-900">{sow.tagId}</span>
                      <span className={`block text-[11px] ${open ? 'font-medium text-amber-700' : 'text-neutral-500'}`}>
                        {line}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {windowHint && (
          <p data-testid="heat-window-hint" className="mt-1.5 text-xs text-neutral-500">
            {t(windowHint.round === 1 ? 'heatWindowHint1' : 'heatWindowHint2', {
              from: short(windowHint.from),
              to: short(windowHint.to),
            })}
          </p>
        )}
        {error && (
          <p role="alert" data-invalid="true" className="mt-1.5 text-sm text-red-600">
            {error}
          </p>
        )}
      </div>

      {selected.length > 0 && <WhoPicker caretakers={active} value={who} onChange={onWho} />}
    </div>
  )
}
