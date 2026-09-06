import { Calendar, CheckCircle2, User, X } from 'lucide-react'
import { formatDate } from '../../lib/dates'
import type { HealthAssessment } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'

interface Props {
  assessment: HealthAssessment
  onClose: () => void
}

// Figma Make `AssessmentViewModal`: read-only hero view of a single assessment
// (risk band, indicators, recommendation, photos, notes).
export function AssessmentViewModal({ assessment, onClose }: Props) {
  const cfg = RISK_STYLES[assessment.riskLevel]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex justify-end px-5 pb-2 pt-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 hover:bg-neutral-100"
          >
            <X className="size-5 text-neutral-500" />
          </button>
        </div>

        {/* Hero result block */}
        <div className={`mx-5 mb-5 rounded-2xl ${cfg.headerBg} p-5`}>
          <div className="mb-2 flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-full bg-white/20">
              <cfg.Icon className="size-7 text-white" />
            </div>
            <div>
              <div className="text-xs font-medium text-white/75">
                Health Assessment
              </div>
              <div className="text-xl font-bold text-white">{cfg.label}</div>
            </div>
          </div>
          <div className="text-xs font-medium text-white/80">
            {assessment.sowNumber}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-white/70">
            <span className="flex items-center gap-1">
              <Calendar className="size-3" />
              {formatDate(assessment.assessmentDate)}
            </span>
            <span>·</span>
            <span>Gestation Day {assessment.gestationDay}</span>
            {assessment.submittedByName && (
              <>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <User className="size-3" />
                  {assessment.submittedByName}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="space-y-5 px-5 pb-8">
          {/* Risk indicators */}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Risk Indicators
            </div>
            {assessment.riskIndicators.length > 0 ? (
              <div className="space-y-2">
                {assessment.riskIndicators.map((ind) => (
                  <div
                    key={ind}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 ${cfg.bg} ${cfg.border}`}
                  >
                    <cfg.Icon className={`size-4 flex-shrink-0 ${cfg.text}`} />
                    <span className={`text-sm font-medium ${cfg.text}`}>
                      {ind}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                <CheckCircle2 className="size-4 text-emerald-600" />
                <span className="text-sm font-medium text-emerald-700">
                  No risk indicators observed
                </span>
              </div>
            )}
          </div>

          {/* Recommendation */}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Recommendation
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
              <p className="text-sm italic leading-relaxed text-blue-900">
                &ldquo;{assessment.recommendation}&rdquo;
              </p>
            </div>
          </div>

          {/* Photos */}
          {assessment.photos.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Photos ({assessment.photos.length})
              </div>
              <div className="grid grid-cols-3 gap-2">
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

          {/* Notes */}
          {assessment.notes && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Notes
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                <p className="text-sm leading-relaxed text-neutral-700">
                  {assessment.notes}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-neutral-900 py-3.5 font-semibold text-white transition-colors hover:bg-neutral-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
