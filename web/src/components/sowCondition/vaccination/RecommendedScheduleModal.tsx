import { Modal } from '../../ui/Modal'
import { useLanguage } from '../../../hooks/useLanguage'
import { PHASE_LABEL_KEYS, type TimelineCol } from '../../../lib/vaccinationTimeline'
import {
  groupPendingRecommendationsByPhase,
  type RecommendedVaxItem,
} from '../../../lib/vaccinationRecommendations'
import { RecommendedVaxRow } from './RecommendedVaxRow'

interface Props {
  cols: TimelineCol[]
  pending: RecommendedVaxItem[]
  /** Timing already passed: listed only to record as done. */
  passed?: RecommendedVaxItem[]
  disabled?: boolean
  onAdd: (item: RecommendedVaxItem) => void
  onClose: () => void
}

/** "View Recommended Schedule" — a read-only list of every pending
 *  suggestion, grouped by stage/timing exactly like the timeline's own
 *  phase bands. Lives entirely outside the timeline grid, per the explicit
 *  separation between "Recommended Schedule = suggestions" and
 *  "Timeline = actual saved records". Each row's own "+ Add" is the only
 *  way anything here turns into a real vaccination_records row. */
export function RecommendedScheduleModal({ cols, pending, passed = [], disabled, onAdd, onClose }: Props) {
  const { t } = useLanguage()
  const groups = groupPendingRecommendationsByPhase(cols, pending)
  const passedEntries = groupPendingRecommendationsByPhase(cols, passed).flatMap((g) => g.entries)

  return (
    <Modal open onClose={onClose} title={t('vaxRecommendedScheduleTitle')} size="2xl">
      <div className="space-y-5 p-6">
        {groups.map((group) => (
          <div key={group.phase}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
              {t(PHASE_LABEL_KEYS[group.phase])}
            </p>
            <div className="space-y-2">
              {group.entries.map(({ item, timingLabel }) => (
                <RecommendedVaxRow
                  key={`${item.timingKey}-${item.name}`}
                  entry={{ item, timingLabel }}
                  disabled={disabled}
                  onAdd={() => onAdd(item)}
                />
              ))}
            </div>
          </div>
        ))}
        {passedEntries.length > 0 && (
          <div data-testid="vax-recommended-passed">
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-neutral-400">
              {t('vaxRecommendedPassedTitle')}
            </p>
            <p className="mb-2 text-xs text-neutral-500">{t('vaxRecommendedPassedHint')}</p>
            <div className="space-y-2">
              {passedEntries.map(({ item, timingLabel }) => (
                <RecommendedVaxRow
                  key={`passed-${item.timingKey}-${item.name}`}
                  entry={{ item, timingLabel }}
                  disabled={disabled}
                  passed
                  onAdd={() => onAdd(item)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
