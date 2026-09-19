import { useState } from 'react'
import { Calendar, CheckCircle2, ClipboardCheck, Pencil, Save, User, X } from 'lucide-react'
import { toast } from 'sonner'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { HealthAssessment } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'

interface Props {
  assessment: HealthAssessment
  onClose: () => void
  /** Called after the Action Taken block saves an edit, so the caller can
   *  keep its own assessment list/state in sync. */
  onChanged: (assessment: HealthAssessment) => void
}

// Figma Make `AssessmentViewModal`: hero view of a single assessment (risk
// band, indicators, recommendation, photos, notes) plus an always-editable
// Action Taken block — persists through `PATCH /api/health-assessments/:id`.
export function AssessmentViewModal({ assessment, onClose, onChanged }: Props) {
  const { t } = useLanguage()
  const cfg = RISK_STYLES[assessment.riskLevel]
  const [editingAction, setEditingAction] = useState(!assessment.actionTaken)
  const [actionDraft, setActionDraft] = useState(assessment.actionTaken)
  const [savingAction, setSavingAction] = useState(false)

  async function saveAction() {
    if (!actionDraft.trim() || savingAction) return
    setSavingAction(true)
    try {
      const updated = await healthAssessmentApi.update(assessment.id, {
        actionTaken: actionDraft.trim(),
      })
      onChanged(updated)
      setEditingAction(false)
      toast.success(t('actionRecorded'))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveAction'),
      )
    } finally {
      setSavingAction(false)
    }
  }

  function cancelAction() {
    setActionDraft(assessment.actionTaken)
    setEditingAction(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex justify-end px-5 pb-2 pt-4">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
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
                {t('healthAssessmentTitle')}
              </div>
              <div className="text-xl font-bold text-white">{t(cfg.labelKey)}</div>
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
            <span>{t('gestationDayLabel')} {assessment.gestationDay}</span>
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
              {t('riskIndicatorsLabel')}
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
                  {t('noRiskIndicatorsObserved')}
                </span>
              </div>
            )}
          </div>

          {/* Recommendation */}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {t('recommendationLabel')}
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
                {t('photosCountParen', { n: assessment.photos.length })}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {assessment.photos.map((photo, i) => (
                  <div
                    key={i}
                    className="aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
                  >
                    <img
                      src={photo}
                      alt={t('assessmentPhotoAlt', { n: i + 1 })}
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
                {t('notes')}
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                <p className="text-sm leading-relaxed text-neutral-700">
                  {assessment.notes}
                </p>
              </div>
            </div>
          )}

          {/* Action Taken — always present, editable */}
          <div className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t('actionTaken')}
              </div>
              {!editingAction && assessment.actionTaken && (
                <button
                  type="button"
                  onClick={() => setEditingAction(true)}
                  className="flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-700"
                >
                  <Pencil className="size-3" />
                  {t('edit')}
                </button>
              )}
            </div>

            {editingAction ? (
              <>
                <textarea
                  rows={3}
                  value={actionDraft}
                  onChange={(e) => setActionDraft(e.target.value)}
                  autoFocus
                  className="w-full resize-none rounded-xl border border-neutral-300 px-3 py-2.5 text-sm transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder={t('describeActionPlaceholder')}
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                    <User className="size-3" />
                    {assessment.submittedByName || '—'}
                  </div>
                  <div className="flex gap-2">
                    {assessment.actionTaken && (
                      <button
                        type="button"
                        onClick={cancelAction}
                        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
                      >
                        {t('cancel')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={saveAction}
                      disabled={!actionDraft.trim() || savingAction}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                    >
                      <Save className="size-3" />
                      {savingAction ? t('savingEllipsis') : t('save')}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="flex items-start gap-2.5">
                  <ClipboardCheck className="mt-0.5 size-4 flex-shrink-0 text-emerald-600" />
                  <p className="text-sm leading-relaxed text-neutral-700">
                    {assessment.actionTaken}
                  </p>
                </div>
                {assessment.actionTakenBy && (
                  <div className="flex items-center gap-1.5 border-t border-neutral-200 pt-1">
                    <User className="size-3 text-neutral-400" />
                    <span className="text-xs text-neutral-500">
                      {assessment.actionTakenBy}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-neutral-900 py-3.5 font-semibold text-white transition-colors hover:bg-neutral-800"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  )
}
