import { useEffect, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, formatTimeString12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { AssessmentRecheckState, HealthAssessment } from '../../lib/types'

/** Whether the "Next check" line shows, and whether one is planned. */
export interface NextCheckStatus {
  available: boolean
  planned: boolean
}

interface Props {
  assessment: HealthAssessment
  onStatus?: (status: NextCheckStatus) => void
}

// "Next check" under a Monitor / Needs Attention result — read-only. Her next
// check is planned in one place: "Next check · Plan check / Change" on her
// card (Health page). Nothing for Normal results or older assessments.
export function NextCheckNote({ assessment, onStatus }: Props) {
  const { t } = useLanguage()
  const isNormal = assessment.riskLevel === 'low'
  const [state, setState] = useState<AssessmentRecheckState | null>(null)

  useEffect(() => {
    if (isNormal) return
    let cancelled = false
    healthAssessmentApi
      .recheck(assessment.id)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch(() => {
        // Optional — the assessment still shows without it.
      })
    return () => {
      cancelled = true
    }
  }, [assessment.id, isNormal])

  const recheck = state?.recheck ?? null
  // An older assessment / a sow that can't be assessed: nothing to plan.
  const available = Boolean(state) && (Boolean(recheck) || state!.canSchedule || state!.reason === 'noCaretaker')

  useEffect(() => {
    if (state) onStatus?.({ available, planned: Boolean(recheck) })
  }, [state, available, recheck, onStatus])

  if (isNormal || !state || !available) return null

  if (!recheck) {
    return (
      <p data-testid="next-check-not-planned" className="text-sm text-neutral-500">
        {t('nextCheckPlanFromCard')}
      </p>
    )
  }
  const when = `${formatDate(recheck.dueDate)}, ${formatTimeString12h(recheck.dueTime)}`
  return (
    <div
      data-testid="recheck-scheduled"
      className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-800"
    >
      <CalendarClock className="mt-0.5 size-3.5 flex-shrink-0" />
      <div>
        <div className="font-semibold">{when}</div>
        <div className="text-blue-700/80">
          {recheck.assignedTo
            ? recheck.assigneeName && t('recheckAssignedTo', { name: recheck.assigneeName })
            : t('recheckAssignedToYou')}
        </div>
      </div>
    </div>
  )
}
