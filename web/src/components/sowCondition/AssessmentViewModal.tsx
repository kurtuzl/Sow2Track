import { X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import type { HealthAssessment } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'
import { AssessmentDetails } from './AssessmentDetails'

interface Props {
  assessment: HealthAssessment
  onClose: () => void
  /** Called after the Action Taken block saves an edit, so the caller can
   *  keep its own assessment list/state in sync. */
  onChanged: (assessment: HealthAssessment) => void
}

// Figma Make `AssessmentViewModal`: the sow with her result (kept in the
// header while scrolling) over AssessmentDetails — the same content as the
// result screen right after submitting.
export function AssessmentViewModal({ assessment, onClose, onChanged }: Props) {
  const { t } = useLanguage()
  const cfg = RISK_STYLES[assessment.riskLevel]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl anim-pop">
        {/* The sow + her result, always visible while the content scrolls. */}
        <div className="flex flex-shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="min-w-0 truncate text-lg font-bold text-neutral-900" data-testid="assessment-sow">
              {assessment.sowNumber}
            </h2>
            <span
              data-testid="assessment-header-result"
              className={`flex flex-shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.border} ${cfg.text}`}
            >
              <cfg.Icon className="size-3.5" />
              {t(cfg.labelKey)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="-mr-2 rounded-full p-2 hover:bg-neutral-100"
          >
            <X className="size-5 text-neutral-500" />
          </button>
        </div>

        <div className="overflow-y-auto">
          <AssessmentDetails assessment={assessment} onChanged={onChanged} />
        </div>
      </div>
    </div>
  )
}
