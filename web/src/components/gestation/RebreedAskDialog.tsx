import { RefreshCw } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

/** Right after "Mark as lost": breed her again now, or wait. The same box
 *  as the app's ConfirmDialog, with two choices. Closing
 *  it counts as "Not yet" (she waits in Needs Rebreeding). Same as Mobile. */
export function RebreedAskDialog({
  sowTag,
  onRebreed,
  onNotYet,
}: {
  sowTag: string
  onRebreed: () => void
  onNotYet: () => void
}) {
  const { t } = useLanguage()
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 anim-fade" onClick={onNotYet}>
      <div
        role="dialog"
        aria-modal="true"
        data-testid="rebreed-ask"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 text-center shadow-xl anim-pop"
      >
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-emerald-100">
          <RefreshCw className="size-5 text-emerald-600" />
        </div>
        <h3 className="mb-1 font-semibold text-neutral-900">{t('askRebreedTitle', { sow: sowTag })}</h3>
        <p className="text-sm leading-relaxed text-neutral-500">{t('askRebreedBody')}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            data-testid="rebreed-ask-rebreed"
            onClick={onRebreed}
            className="rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            {t('askRebreedYes')}
          </button>
          <button
            type="button"
            data-testid="rebreed-ask-not-yet"
            onClick={onNotYet}
            className="rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            {t('askRebreedNotYet')}
          </button>
        </div>
      </div>
    </div>
  )
}
