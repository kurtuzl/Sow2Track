import type { HealthAssessment, HealthAssessmentHistoryEntry, RiskLevel } from './types'

export type AssessmentTrend = 'better' | 'same' | 'worse'

const RANK: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 }

/** Compared with the sow's previous assessment in the same cycle (undone ones
 *  skipped): better / same / worse, and that previous assessment. Null for
 *  her first one. */
export function compareWithPrevious(
  current: Pick<HealthAssessment, 'id' | 'riskLevel' | 'assessmentDate' | 'createdAt'>,
  history: HealthAssessmentHistoryEntry[],
): { trend: AssessmentTrend; previous: HealthAssessmentHistoryEntry } | null {
  const key = (a: { assessmentDate: string; createdAt?: string | null }) => `${a.assessmentDate}|${a.createdAt ?? ''}`
  const currentKey = key(current)
  const previous = history
    .filter((e) => e.id !== current.id && !e.undone && key(e) < currentKey)
    .sort((a, b) => (key(a) < key(b) ? 1 : -1))[0]
  if (!previous) return null
  const diff = RANK[current.riskLevel] - RANK[previous.riskLevel]
  return { trend: diff < 0 ? 'better' : diff > 0 ? 'worse' : 'same', previous }
}
