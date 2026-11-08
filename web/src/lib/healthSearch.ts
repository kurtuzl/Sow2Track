import type { HealthAssessment } from './types'

/** Each sow's latest check (by date, then when it was saved). */
export function latestCheckBySow(assessments: HealthAssessment[]): Map<string, HealthAssessment> {
  const out = new Map<string, HealthAssessment>()
  for (const a of [...assessments].sort((x, y) =>
    `${x.assessmentDate}${x.createdAt}`.localeCompare(`${y.assessmentDate}${y.createdAt}`),
  ))
    out.set(a.sowId, a)
  return out
}

export const hasHealthIssue = (a: HealthAssessment | null | undefined): boolean =>
  a?.riskLevel === 'high' || a?.riskLevel === 'medium'
