import { useLanguage } from '../../hooks/useLanguage'

/** "Sow died?" — a small grey link under a Sows in Gestation card's buttons
 *  (never mistaken for her main action). Opens her Archive window with Died
 *  already picked. */
export function SowDiedLink({ onClick }: { onClick: () => void }) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      data-testid="sow-died"
      onClick={onClick}
      className="text-xs text-neutral-500 underline-offset-2 hover:text-red-600 hover:underline"
    >
      {t('sowDiedLink')}
    </button>
  )
}
