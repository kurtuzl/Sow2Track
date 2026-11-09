import { BoarHeadIcon } from '../icons/PigIcons'
import { RowChevron } from '../shortList/ShortList'
import type { Boar, Breeding } from '../../lib/types'
import { useLanguage } from '../../hooks/useLanguage'

/** His short row on Sow & Boar (Short list on): BoarCard's own colours, name,
 *  breed · pen, and his card's status line. Tap: his card. */
export function BoarShortRow({ boar, breedings, onOpen }: { boar: Boar; breedings: Breeding[]; onOpen: () => void }) {
  const { t } = useLanguage()
  // Same as BoarCard: has he been used for breeding?
  const used = breedings.some((b) => b.boarId === boar.id || b.breedingAttempts.some((a) => a.boarId === boar.id))
  return (
    <button
      type="button"
      data-testid={`boar-row-${boar.id}`}
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-neutral-300"
    >
      <span className="flex size-9 flex-shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600">
        <BoarHeadIcon className="size-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-neutral-900">{boar.boarNumber}</span>
        <span className="block truncate text-xs text-neutral-500">
          {boar.breed || '—'}
          {boar.pen?.trim() && <> · {t('penShort', { pen: boar.pen.trim() })}</>}
        </span>
      </span>
      <span className="hidden min-w-0 max-w-[55%] items-center gap-2 text-xs text-neutral-600 sm:flex">
        <span aria-hidden="true" className="size-2 flex-shrink-0 rounded-full bg-emerald-500" />
        <span data-testid="boar-row-status" className="truncate">
          <span className="font-semibold text-neutral-800">{t('activeBoarBadge')}</span>
          {!used && <> · {t('boarCardNotUsed')}</>}
        </span>
      </span>
      <RowChevron />
    </button>
  )
}
