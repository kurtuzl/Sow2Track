import { User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { ACTION_QUICK_PICKS, addQuickPick } from '../../lib/actionTaken'

/** Quick-pick chips under the Action Taken box. */
export function ActionQuickPicks({ draft, onChange }: { draft: string; onChange: (next: string) => void }) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="action-quick-picks">
      {ACTION_QUICK_PICKS.map((key) => {
        const label = t(key)
        const used = draft.toLowerCase().includes(label.toLowerCase())
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(addQuickPick(draft, label))}
            aria-pressed={used}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              used
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** While typing: no name yet — it's saved under the viewer's account. */
export function SavedAsYouHint() {
  const { t } = useLanguage()
  return (
    <div className="flex items-center gap-1.5 text-xs text-neutral-500" data-testid="action-saved-as-you">
      <User className="size-3" />
      {t('actionSavedAsYou')}
    </div>
  )
}
