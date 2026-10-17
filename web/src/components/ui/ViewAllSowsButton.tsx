import { SowHeadIcon } from '../icons/PigIcons'
import { useLanguage } from '../../hooks/useLanguage'

/** "🐖 View all sows" — leaves a one-sow view (Vaccination & Care, Health,
 *  a heat check from Tasks). One look everywhere: a green outlined button —
 *  easy to see, without competing with the page's main green button. */
export function ViewAllSowsButton({ onClick, testId }: { onClick: () => void; testId?: string }) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
    >
      <SowHeadIcon className="size-4" aria-hidden="true" />
      {t('careViewAllSows')}
    </button>
  )
}
