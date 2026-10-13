import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Pencil,
  Save,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ASSESSMENT_QUESTIONS,
  isAssessmentComplete,
  type AssessmentForm,
} from '../../lib/assessment'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { useViewerUid } from '../../hooks/useViewerUid'
import { assessedByText } from '../../lib/assessedBy'
import type { HealthAssessment, HealthAssessmentHistoryEntry } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'
import { groupBySection } from '../../lib/assessmentSections'
import { AssessmentAuditInfo } from './AssessmentAuditInfo'
import { ActionQuickPicks, SavedAsYouHint } from './ActionTaken'
import { actionRecordedByText, assessmentDayText } from '../../lib/actionTaken'
import {
  formFromAssessment,
  isFormV2Complete,
  signsOf,
  suggestionFor,
  toInputV2,
  type AssessmentFormV2,
} from '../../lib/assessmentRules'
import { AssessmentChecklist } from './AssessmentChecklist'
import { AssessmentPhotos } from './AssessmentPhotos'

interface Props {
  /** Her cycle — null for a never-bred sow's (Open-stage) assessments. */
  breedingId: string | null
  sowId: string
  sowNumber: string
  /** Her cycle's number (Cycle #1 = her first) — the same as Reproductive
   *  History. Absent: just the sow. */
  cycleNumber?: number | null
  assessments: HealthAssessment[]
  onClose: () => void
  onChanged: (assessment: HealthAssessment) => void
  onDeleted: (id: string) => void
}

function toForm(a: HealthAssessment): AssessmentForm {
  return {
    appetite: a.appetite,
    activityLevel: a.activityLevel,
    movement: a.movement,
    physicalCondition: a.physicalCondition ?? '',
    behavior: a.behavior as AssessmentForm['behavior'],
    otherSigns: a.otherSigns ?? '',
    notes: a.notes ?? '',
  }
}

function EditOption({
  selected,
  label,
  onChange,
}: {
  selected: boolean
  label: string
  onChange: () => void
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
          : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-4 flex-shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && <span className="size-1.5 rounded-full bg-white" />}
      </span>
      {label}
    </button>
  )
}

// Figma Make `AssessmentHistoryModal`: expandable list of the CURRENT
// gestation cycle's assessments, with inline edit + delete. (A past/completed
// cycle's own history lives in GestationAssessmentsModal instead.) Edits
// persist through `/api/health-assessments`; the backend recomputes the risk
// band from the merged answers.
export function AssessmentHistoryModal({
  breedingId,
  sowId,
  sowNumber,
  cycleNumber,
  assessments,
  onClose,
  onChanged,
  onDeleted,
}: Props) {
  const { t } = useLanguage()
  const viewerUid = useViewerUid()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<AssessmentForm | null>(null)
  // Editing an assessment made with the stage-aware checklist (v2).
  const [editFormV2, setEditFormV2] = useState<AssessmentFormV2 | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionEditId, setActionEditId] = useState<string | null>(null)
  const [actionDraft, setActionDraft] = useState('')

  // The cycle's full history (incl. undone assessments, each with its task +
  // audit trail) — loaded on open and after every change. Until it arrives
  // the current assessments passed in are shown, so nothing flashes empty.
  const [history, setHistory] = useState<HealthAssessmentHistoryEntry[] | null>(null)
  const loadHistory = useCallback(async () => {
    try {
      setHistory(
        breedingId ? await healthAssessmentApi.history(breedingId) : await healthAssessmentApi.historyForSow(sowId),
      )
    } catch {
      // Keep showing the current assessments; history detail is additive.
    }
  }, [breedingId, sowId])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadHistory()
  }, [loadHistory])

  const rows = useMemo(
    () =>
      ((history ?? assessments) as (HealthAssessment | HealthAssessmentHistoryEntry)[])
        .filter((a) => a.breedingId === breedingId && a.sowId === sowId)
        .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate)),
    [history, assessments, breedingId, sowId],
  )

  function startEdit(assessment: HealthAssessment) {
    setEditingId(assessment.id)
    if (assessment.formVersion === 2) setEditFormV2(formFromAssessment(assessment))
    else setEditForm(toForm(assessment))
    setExpandedId(assessment.id)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditForm(null)
    setEditFormV2(null)
  }

  async function saveEditV2(assessment: HealthAssessment) {
    if (!editFormV2 || busy) return
    setBusy(true)
    try {
      const stage = assessment.stage ?? 'gestation'
      // Same answers as a new submission, minus who/what (sow, task, photos).
      const input = toInputV2(editFormV2, stage, assessment.sowId)
      const updated = await healthAssessmentApi.update(assessment.id, {
        appetite: input.appetite,
        activityLevel: input.activityLevel,
        movement: input.movement,
        bodyCondition: input.bodyCondition,
        bodySigns: input.bodySigns,
        pregnancySigns: input.pregnancySigns,
        udderSigns: input.udderSigns,
        behavior: input.behavior,
        notes: editFormV2.notes.trim(),
      })
      onChanged(updated)
      void loadHistory()
      toast.success(t('assessmentUpdated'))
      cancelEdit()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateAssessment'))
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(assessment: HealthAssessment) {
    if (!editForm || busy) return
    setBusy(true)
    try {
      const updated = await healthAssessmentApi.update(assessment.id, {
        appetite: editForm.appetite as HealthAssessment['appetite'],
        activityLevel: editForm.activityLevel as HealthAssessment['activityLevel'],
        movement: editForm.movement as HealthAssessment['movement'],
        physicalCondition:
          editForm.physicalCondition as NonNullable<HealthAssessment['physicalCondition']>,
        behavior: editForm.behavior as HealthAssessment['behavior'],
        otherSigns: editForm.otherSigns as NonNullable<HealthAssessment['otherSigns']>,
        notes: editForm.notes.trim(),
      })
      onChanged(updated)
      void loadHistory()
      toast.success(t('assessmentUpdated'))
      setEditingId(null)
      setEditForm(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateAssessment'),
      )
    } finally {
      setBusy(false)
    }
  }

  function startEditAction(assessment: HealthAssessment) {
    setActionEditId(assessment.id)
    setActionDraft(assessment.actionTaken)
  }

  function cancelEditAction() {
    setActionEditId(null)
    setActionDraft('')
  }

  async function saveAction(assessment: HealthAssessment) {
    if (!actionDraft.trim() || busy) return
    setBusy(true)
    try {
      const updated = await healthAssessmentApi.update(assessment.id, {
        actionTaken: actionDraft.trim(),
      })
      onChanged(updated)
      void loadHistory()
      toast.success(t('actionRecorded'))
      setActionEditId(null)
      setActionDraft('')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveAction'),
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete(id: string) {
    if (busy) return
    setBusy(true)
    try {
      await healthAssessmentApi.remove(id)
      onDeleted(id)
      void loadHistory()
      toast.success(t('assessmentDeleted'))
      setDeletingId(null)
      if (expandedId === id) setExpandedId(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotDeleteAssessment'),
      )
    } finally {
      setBusy(false)
    }
  }

  const editComplete = editForm ? isAssessmentComplete(editForm) : false

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              {t('conditionHistoryTitle')}
            </h2>
            <p className="text-xs text-neutral-500" data-testid="history-cycle">
              {sowNumber}
              {breedingId === null
                ? ` · ${t('beforeFirstBreeding')}`
                : cycleNumber
                  ? ` · ${t('cycleNumber', { n: cycleNumber })}`
                  : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 hover:bg-neutral-100"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="p-6">
          {rows.length === 0 ? (
            <div className="py-12 text-center">
              <ClipboardList className="mx-auto mb-3 size-12 text-neutral-300" />
              <p className="mb-1 font-medium text-neutral-600">
                {t('noAssessmentsYet')}
              </p>
              <p className="text-sm text-neutral-400">
                {t('noHealthAssessmentsRecorded')}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupBySection(rows).map((section) => (
                <div key={section.key} data-testid={`history-section-${section.key}`} className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {t(section.labelKey)} ({section.items.length})
                  </div>
                  {section.items.map((assessment) => {
                const cfg = RISK_STYLES[assessment.riskLevel]
                const isExpanded = expandedId === assessment.id
                const isEditing = editingId === assessment.id
                // An undone assessment stays in History (never erased) but
                // is read-only and no longer the current assessment.
                const isUndone = Boolean(assessment.undone)
                const entry = 'activities' in assessment ? assessment : null
                const signs = signsOf(assessment, t)
                const mainConcern = signs.length > 0 ? signs[0].label : t('noConcernsReported')

                return (
                  <div
                    key={assessment.id}
                    className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!isEditing)
                          setExpandedId(isExpanded ? null : assessment.id)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-neutral-50"
                    >
                      <span
                        className={`size-3 flex-shrink-0 rounded-full ${cfg.dot}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-neutral-900">
                            {formatDate(assessment.assessmentDate)}
                          </span>
                          <span className="flex flex-shrink-0 items-center gap-1.5">
                            {isUndone && (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                                {t('historyUndoneBadge')}
                              </span>
                            )}
                            <span
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.bg} ${cfg.text} ${cfg.border} ${isUndone ? 'opacity-60' : ''}`}
                            >
                              {t(cfg.labelKey)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-neutral-500">
                          {mainConcern}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="size-4 flex-shrink-0 text-neutral-400" />
                      ) : (
                        <ChevronDown className="size-4 flex-shrink-0 text-neutral-400" />
                      )}
                    </button>

                    {/* Expanded — details */}
                    {isExpanded && !isEditing && (
                      <div className="space-y-3 border-t border-neutral-100 px-4 pb-4 pt-3">
                        {entry && <AssessmentAuditInfo entry={entry} />}
                        <div className="text-xs text-neutral-500">
                          {assessmentDayText(assessment, t)}
                          {t('assessedByInline', { who: assessedByText(assessment, viewerUid, t) })}
                        </div>

                        {signs.length > 0 ? (
                          <div>
                            <div className="mb-1.5 text-xs font-semibold text-neutral-700">
                              {t('signsNoticedLabel')}
                            </div>
                            <div className="space-y-1.5">
                              {signs.map((sign) => (
                                <div
                                  key={sign.code}
                                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${cfg.bg} ${cfg.text} ${cfg.border}`}
                                >
                                  <cfg.Icon className={`size-3.5 ${cfg.text}`} />
                                  {sign.soft ? `${sign.label} · ${t('canBeNormalNow')}` : sign.label}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                            <CheckCircle2 className="size-3.5 text-emerald-600" />
                            {t('noRiskIndicatorsObserved')}
                          </div>
                        )}

                        <div>
                          <div className="mb-1.5 text-xs font-semibold text-neutral-700">
                            {t('suggestedNextStepLabel')}
                          </div>
                          <p className="rounded-xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-700">
                            {suggestionFor(assessment, 'owner', t).main}
                          </p>
                        </div>

                        <AssessmentPhotos
                          assessment={assessment}
                          labelClassName="mb-1.5 text-xs font-semibold text-neutral-700"
                          gridClassName="grid grid-cols-3 gap-1.5"
                          tileClassName="aspect-square overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100"
                        />

                        {assessment.notes && (
                          <div>
                            <div className="mb-1 text-xs font-semibold text-neutral-700">
                              {t('notes')}
                            </div>
                            <p className="rounded-lg bg-neutral-50 p-2.5 text-xs text-neutral-600">
                              {assessment.notes}
                            </p>
                          </div>
                        )}

                        {/* Action Taken — always editable */}
                        <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                          <div className="flex items-center justify-between">
                            <div className="text-xs font-semibold text-neutral-700">
                              {t('actionTaken')}
                            </div>
                            {actionEditId !== assessment.id && !isUndone && (
                              <button
                                type="button"
                                onClick={() => startEditAction(assessment)}
                                className="flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-700"
                              >
                                <Pencil className="size-3" />
                                {assessment.actionTaken ? t('edit') : t('add')}
                              </button>
                            )}
                          </div>

                          {actionEditId === assessment.id ? (
                            <>
                              <textarea
                                rows={2}
                                value={actionDraft}
                                onChange={(e) => setActionDraft(e.target.value)}
                                autoFocus
                                className="w-full resize-none rounded-lg border border-neutral-300 px-2.5 py-2 text-xs transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                placeholder={t('describeActionShortPlaceholder')}
                              />
                              <ActionQuickPicks draft={actionDraft} onChange={setActionDraft} />
                              <div className="flex items-center justify-between gap-2">
                                <SavedAsYouHint />
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={cancelEditAction}
                                    className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100"
                                  >
                                    {t('cancel')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveAction(assessment)}
                                    disabled={!actionDraft.trim() || busy}
                                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                                  >
                                    <Save className="size-3" />
                                    {t('save')}
                                  </button>
                                </div>
                              </div>
                            </>
                          ) : assessment.actionTaken ? (
                            <div className="space-y-1.5">
                              <p className="text-xs leading-relaxed text-neutral-700">
                                {assessment.actionTaken}
                              </p>
                              {assessment.actionTakenBy && (
                                <div className="flex items-center gap-1 border-t border-neutral-200 pt-1">
                                  <User className="size-3 text-neutral-400" />
                                  <span className="text-xs text-neutral-500">
                                    {actionRecordedByText(assessment, viewerUid, t)}
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs italic text-neutral-400">
                              {t('noActionRecordedYet')}
                            </p>
                          )}
                        </div>

                        {!isUndone && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => startEdit(assessment)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                          >
                            <Pencil className="size-3.5" />
                            {t('editAssessmentButton')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(assessment.id)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" />
                            {t('delete')}
                          </button>
                        </div>
                        )}
                      </div>
                    )}

                    {/* Expanded — inline edit (stage-aware checklist) */}
                    {isExpanded && isEditing && editFormV2 && (
                      <div className="space-y-4 border-t border-neutral-100 px-4 pb-4 pt-3" data-testid="history-edit-v2">
                        <div className="text-xs font-semibold text-neutral-700">
                          {t('editAssessmentDash', { date: formatDate(assessment.assessmentDate) })}
                        </div>
                        <AssessmentChecklist
                          compact
                          form={editFormV2}
                          onChange={setEditFormV2}
                          days={{
                            stage: assessment.stage ?? 'gestation',
                            gestationDay: assessment.gestationDay,
                            daysAfterFarrowing: assessment.daysAfterFarrowing ?? null,
                          }}
                        />
                        <div>
                          <div className="mb-1.5 text-xs font-medium text-neutral-700">
                            {t('notes')} ({t('optional')})
                          </div>
                          <textarea
                            rows={2}
                            value={editFormV2.notes}
                            onChange={(e) => setEditFormV2({ ...editFormV2, notes: e.target.value })}
                            className="w-full resize-none rounded-xl border border-neutral-300 px-3 py-2 text-xs transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder={t('additionalObservationsPlaceholder')}
                          />
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!isFormV2Complete(editFormV2, assessment.stage ?? 'gestation') || busy}
                            onClick={() => saveEditV2(assessment)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                          >
                            <Save className="size-3.5" />
                            {t('saveChanges')}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="flex-1 rounded-xl border border-neutral-300 py-2.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expanded — inline edit form (the original six questions) */}
                    {isExpanded && isEditing && editForm && (
                      <div className="space-y-4 border-t border-neutral-100 px-4 pb-4 pt-3">
                        <div className="text-xs font-semibold text-neutral-700">
                          {t('editAssessmentDash', { date: formatDate(assessment.assessmentDate) })}
                        </div>

                        {ASSESSMENT_QUESTIONS.map((q) => (
                          <div key={q.key}>
                            <div className="mb-2 text-xs font-medium text-neutral-700">
                              {t(q.labelKey)}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {q.options.map((opt) => (
                                <EditOption
                                  key={opt.value}
                                  selected={editForm[q.key] === opt.value}
                                  label={t(opt.labelKey)}
                                  onChange={() =>
                                    setEditForm({
                                      ...editForm,
                                      [q.key]: opt.value,
                                    })
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        ))}

                        <div>
                          <div className="mb-1.5 text-xs font-medium text-neutral-700">
                            {t('notes')} ({t('optional')})
                          </div>
                          <textarea
                            rows={2}
                            value={editForm.notes}
                            onChange={(e) =>
                              setEditForm({ ...editForm, notes: e.target.value })
                            }
                            className="w-full resize-none rounded-xl border border-neutral-300 px-3 py-2 text-xs transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder={t('additionalObservationsPlaceholder')}
                          />
                        </div>

                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!editComplete || busy}
                            onClick={() => saveEdit(assessment)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                          >
                            <Save className="size-3.5" />
                            {t('saveChanges')}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="flex-1 rounded-xl border border-neutral-300 py-2.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation overlay */}
      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('deleteThisAssessmentTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('deleteAssessmentWarning')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => confirmDelete(deletingId)}
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
