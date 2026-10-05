import { useLanguage } from '../../hooks/useLanguage'
import type { Sow } from '../../lib/types'

/** Compact sow card for the Caretaker Team Member card and Details modal —
 *  mirrors `SowCard`'s real visual language (bold tag, neutral breed
 *  subtitle, a small status dot/text) instead of the old pink-outlined chip,
 *  shared between both so Assigned Sows looks identical in each place. Not a
 *  link — unlike `SowCard`, this stays a static display row; navigating away
 *  from the Caretaker page/modal on click would be a functional change, not
 *  a visual one. */
export function AssignedSowMiniCard({ sow }: { sow: Sow }) {
  const { t } = useLanguage()
  const inGestation = sow.status === 'In Gestation'
  return (
    <div className="rounded-xl border border-neutral-100 bg-white p-3 shadow-sm">
      <h4 className="text-sm font-semibold text-neutral-900">{sow.tagId}</h4>
      <p className="text-xs text-neutral-500">{sow.breed || '—'}</p>
      <span
        className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-medium ${
          inGestation ? 'text-emerald-600' : 'text-blue-600'
        }`}
      >
        <span className={`size-1.5 flex-shrink-0 rounded-full ${inGestation ? 'bg-emerald-500' : 'bg-blue-500'}`} />
        {t(inGestation ? 'inGestation' : 'openStatus')}
      </span>
    </div>
  )
}
