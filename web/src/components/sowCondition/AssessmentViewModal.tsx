import { ScrollHint } from '../ui/ScrollHint'
import type { HealthAssessment } from '../../lib/types'
import { AssessmentDetails, CheckWindowFooter, CheckWindowHeader, type NextCheckInfo } from './AssessmentDetails'

interface Props {
  assessment: HealthAssessment
  onClose: () => void
  /** Called after the follow-up saves, so the caller can keep its own
   *  assessment list/state in sync. */
  onChanged: (assessment: HealthAssessment) => void
  /** Opened from 👁 on her card: a small "Last check" label in the header. */
  lastBadge?: boolean
  /** "View history" at the bottom (with Done). */
  onViewHistory?: () => void
  /** Her next check — only for her latest check. */
  next?: NextCheckInfo | null
  /** "Also add to her care records" — her current cycle, when allowed. */
  careBreedingId?: string | null
}

// The check window: the sow (and "stage · when · by who") over
// AssessmentDetails — the same content as the result right after a new
// check — with View history and Done at the bottom.
export function AssessmentViewModal({
  assessment,
  onClose,
  onChanged,
  lastBadge = false,
  onViewHistory,
  next = null,
  careBreedingId = null,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div className="flex max-h-[90vh] w-full max-w-[420px] flex-col overflow-hidden rounded-[18px] bg-white shadow-2xl anim-pop">
        <CheckWindowHeader assessment={assessment} lastBadge={lastBadge} onClose={onClose} />
        <ScrollHint>
          <AssessmentDetails
            assessment={assessment}
            onChanged={onChanged}
            next={next}
            careBreedingId={careBreedingId}
          />
        </ScrollHint>
        <CheckWindowFooter onViewHistory={onViewHistory} onDone={onClose} />
      </div>
    </div>
  )
}
