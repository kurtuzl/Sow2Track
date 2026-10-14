import { User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

/** Who looks after her — easy to see: green with her caretaker's name, or
 *  amber when she has none yet (set on the Caretaker page). Same on the
 *  Gestation and Awaiting cards. */
export function CaretakerBadge({ name }: { name: string | null }) {
  const { t } = useLanguage()
  return (
    <span
      data-testid="caretaker-badge"
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${
        name ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'
      }`}
    >
      <User className="size-4" />
      {name ? t('caretakerBadge', { name }) : t('noCaretakerBadge')}
    </span>
  )
}
