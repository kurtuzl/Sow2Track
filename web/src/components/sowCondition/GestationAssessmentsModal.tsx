import { useMemo } from 'react'
import { CheckCircle2, ClipboardCheck, ClipboardList, X } from 'lucide-react'
import { ASSESSMENT_QUESTIONS } from '../../lib/assessment'
import { formatDate } from '../../lib/dates'
import type { Breeding, HealthAssessment } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'

interface Props {
  breeding: Breeding
  cycleNumber: number
  /** All of the owner's assessments — this modal filters to `breeding.id`. */
  assessments: HealthAssessment[]
  onClose: () => void
}

const OBSERVATION_FIELDS = [
  { key: 'appetite', label: 'Appetite' },
  { key: 'activityLevel', label: 'Activity Level' },
  { key: 'movement', label: 'Movement' },
  { key: 'physicalCondition', label: 'Physical Condition' },
  { key: 'behavior', label: 'Behavior' },
  { key: 'otherSigns', label: 'Other Signs' },
] as const

// Answer value → human label, from the shared checklist definition.
function optionLabel(key: string, value: string): string {
  const q = ASSESSMENT_QUESTIONS.find((question) => question.key === key)
  return q?.options.find((o) => o.value === value)?.label ?? value
}

const isNormalValue = (value: string) =>
  value === 'normal' || value === 'no-concern' || value === 'none'

function ObservationGrid({ assessment }: { assessment: HealthAssessment }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {OBSERVATION_FIELDS.map(({ key, label }) => {
        const value = assessment[key]
        const normal = isNormalValue(value)
        return (
          <div
            key={key}
            className={`rounded-lg border px-3 py-2 text-xs ${
              normal
                ? 'border-neutral-200 bg-neutral-50 text-neutral-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <div className="mb-0.5 font-semibold text-neutral-500">{label}</div>
            <div className="font-medium">{optionLabel(key, value)}</div>
          </div>
        )
      })}
    </div>
  )
}

// Figma Make `GestationAssessmentsModal`: read-only list of every health
// assessment recorded against ONE gestation cycle (`breeding.id`), reachable
// from Sow Details → Reproductive History. Data comes from the real
// `/api/health-assessments` endpoint.
export function GestationAssessmentsModal({
  breeding,
  cycleNumber,
  assessments,
  onClose,
}: Props) {
  const rows = useMemo(
    () =>
      assessments
        .filter((a) => a.breedingId === breeding.id)
        .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate)),
    [assessments, breeding.id],
  )

  const status = breeding.completed
    ? { label: 'Completed', cls: 'bg-neutral-100 text-neutral-600' }
    : breeding.pregnancyStatus === 'pending'
      ? { label: 'Pending Confirmation', cls: 'bg-amber-50 text-amber-700' }
      : breeding.pregnancyStatus === 'unsuccessful'
        ? { label: 'Unsuccessful', cls: 'bg-red-50 text-red-700' }
        : { label: 'In Gestation', cls: 'bg-emerald-50 text-emerald-700' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-shrink-0 items-start justify-between border-b border-neutral-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              Health Assessments
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500">
              Cycle #{cycleNumber} · {breeding.sowNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ml-4 flex-shrink-0 rounded-full p-2 transition-colors hover:bg-neutral-100"
          >
            <X className="size-5 text-neutral-500" />
          </button>
        </div>

        {/* Gestation cycle info banner */}
        <div className="flex-shrink-0 border-b border-neutral-200 bg-neutral-50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div>
              <div className="text-xs text-neutral-500">Breeding Date</div>
              <div className="text-sm font-semibold text-neutral-900">
                {formatDate(breeding.breedingDate)}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500">Expected Farrowing</div>
              <div className="text-sm font-semibold text-neutral-900">
                {formatDate(breeding.expectedFarrowingDate)}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500">Breed</div>
              <div className="text-sm font-semibold text-neutral-900">
                {breeding.breed || '—'}
              </div>
            </div>
            <div className="ml-auto">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.cls}`}
              >
                {status.label}
              </span>
            </div>
          </div>
        </div>

        {/* Count line */}
        <div className="flex-shrink-0 px-6 pb-2 pt-4">
          <span className="text-xs font-medium text-neutral-500">
            {rows.length === 0
              ? 'No assessments recorded'
              : `${rows.length} assessment${rows.length !== 1 ? 's' : ''} recorded`}
          </span>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {rows.length === 0 ? (
            <div className="py-16 text-center">
              <ClipboardList className="mx-auto mb-3 size-12 text-neutral-300" />
              <p className="mb-1 font-medium text-neutral-700">
                No Health Assessments
              </p>
              <p className="text-sm text-neutral-400">
                No health assessments recorded for this gestation cycle.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {rows.map((assessment) => {
                const cfg = RISK_STYLES[assessment.riskLevel]
                return (
                  <div
                    key={assessment.id}
                    className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
                  >
                    {/* Card header */}
                    <div
                      className={`flex items-center gap-3 border-b px-4 py-3 ${cfg.bg} ${cfg.border}`}
                    >
                      <span
                        className={`size-2.5 flex-shrink-0 rounded-full ${cfg.dot}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-neutral-900">
                            {formatDate(assessment.assessmentDate)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${cfg.bg} ${cfg.text} ${cfg.border}`}
                          >
                            {cfg.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-neutral-500">
                          Gestation Day {assessment.gestationDay}
                          {assessment.submittedByName
                            ? ` · Submitted by ${assessment.submittedByName}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    {/* Card body */}
                    <div className="space-y-4 px-4 py-4">
                      {/* Risk indicators */}
                      {assessment.riskIndicators.length > 0 ? (
                        <div>
                          <div className="mb-2 text-xs font-semibold text-neutral-700">
                            Risk Indicators
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {assessment.riskIndicators.map((ind) => (
                              <span
                                key={ind}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${cfg.bg} ${cfg.text} ${cfg.border}`}
                              >
                                <cfg.Icon className={`size-3.5 ${cfg.text}`} />
                                {ind}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                          <CheckCircle2 className="size-3.5 flex-shrink-0 text-emerald-600" />
                          No risk indicators observed
                        </div>
                      )}

                      {/* Observations */}
                      <div>
                        <div className="mb-2 text-xs font-semibold text-neutral-700">
                          Observations
                        </div>
                        <ObservationGrid assessment={assessment} />
                      </div>

                      {/* Recommendation */}
                      <div>
                        <div className="mb-1.5 text-xs font-semibold text-neutral-700">
                          Recommendation
                        </div>
                        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs italic leading-relaxed text-blue-900">
                          &ldquo;{assessment.recommendation}&rdquo;
                        </p>
                      </div>

                      {/* Notes */}
                      {assessment.notes && (
                        <div>
                          <div className="mb-1 text-xs font-semibold text-neutral-700">
                            Notes
                          </div>
                          <p className="rounded-lg border border-neutral-100 bg-neutral-50 p-2.5 text-xs text-neutral-700">
                            {assessment.notes}
                          </p>
                        </div>
                      )}

                      {/* Action Taken — read-only here */}
                      {assessment.actionTaken && (
                        <div>
                          <div className="mb-1 text-xs font-semibold text-neutral-700">
                            Action Taken
                          </div>
                          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                            <ClipboardCheck className="mt-0.5 size-3.5 flex-shrink-0 text-emerald-600" />
                            <div>
                              <p className="text-xs text-emerald-900">
                                {assessment.actionTaken}
                              </p>
                              {assessment.actionTakenBy && (
                                <p className="mt-1 text-xs text-emerald-600">
                                  {assessment.actionTakenBy}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Photos */}
                      {assessment.photos.length > 0 && (
                        <div>
                          <div className="mb-1.5 text-xs font-semibold text-neutral-700">
                            Photos ({assessment.photos.length})
                          </div>
                          <div className="grid grid-cols-4 gap-2">
                            {assessment.photos.map((photo, i) => (
                              <div
                                key={i}
                                className="aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
                              >
                                <img
                                  src={photo}
                                  alt={`Assessment ${i + 1}`}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 border-t border-neutral-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
