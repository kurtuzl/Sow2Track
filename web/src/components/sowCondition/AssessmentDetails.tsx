import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Lightbulb,
  Pencil,
  Plus,
  Save,
  TrendingDown,
  TrendingUp,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, formatRecentDateTime, formatTime12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { useViewerUid } from '../../hooks/useViewerUid'
import { assessedByText } from '../../lib/assessedBy'
import { compareWithPrevious } from '../../lib/assessmentTrend'
import type { HealthAssessment, HealthAssessmentHistoryEntry } from '../../lib/types'
import { AssessmentTaskContext } from './AssessmentAuditInfo'
import { ActionQuickPicks, SavedAsYouHint } from './ActionTaken'
import { actionRecordedByText, assessmentDayText } from '../../lib/actionTaken'
import { RISK_STYLES } from './riskStyles'
import { ScheduleRecheck, type RecheckStatus } from './ScheduleRecheck'
import { signsOf, suggestionFor } from '../../lib/assessmentRules'
import { AssessmentPhotos } from './AssessmentPhotos'

interface Props {
  assessment: HealthAssessment
  /** Called after the Action Taken block saves an edit, so the caller can
   *  keep its own assessment list/state in sync. */
  onChanged: (assessment: HealthAssessment) => void
}

// ↘ worse, ↗ better, → the same.
const TREND_ICONS = { better: TrendingUp, same: ArrowRight, worse: TrendingDown } as const
const TREND_KEYS = { better: 'trendBetter', same: 'trendSame', worse: 'trendWorse' } as const

// The content of View Assessment — also the result screen right after
// submitting (HealthAssessmentModal), so both always look the same: the
// result card (with how it
// compares with her last check), Signs noticed, the app's Suggested next
// step, then the Follow-up as a checklist — "What was done?" (Action Taken)
// and "Check her again" (Schedule recheck) — notes, photos and the task it
// completed. Action Taken saves through `PATCH /api/health-assessments/:id`
// and never touches the assessment's completion or its task.
export function AssessmentDetails({ assessment, onChanged }: Props) {
  const { t } = useLanguage()
  const viewerUid = useViewerUid()
  const cfg = RISK_STYLES[assessment.riskLevel]
  // Normal: Action Taken is a light, optional note; otherwise a follow-up.
  const isNormal = assessment.riskLevel === 'low'
  const [editingAction, setEditingAction] = useState(false)
  // The latest saved Action Taken (callers needn't re-pass the assessment).
  const [action, setAction] = useState({
    text: assessment.actionTaken,
    by: assessment.actionTakenBy,
    byUid: assessment.actionTakenByUid ?? null,
    at: assessment.actionTakenAt ?? null,
  })
  // "Check her again" — reported by ScheduleRecheck once it knows.
  const [recheck, setRecheck] = useState<RecheckStatus>({ available: false, scheduled: false })
  const onRecheckStatus = useCallback((status: RecheckStatus) => setRecheck(status), [])
  const [actionDraft, setActionDraft] = useState(assessment.actionTaken)
  const [savingAction, setSavingAction] = useState(false)
  // Her cycle's Condition History (same endpoint Condition History uses):
  // the previous assessment to compare with, and this one's task.
  const [history, setHistory] = useState<HealthAssessmentHistoryEntry[]>([])

  useEffect(() => {
    let cancelled = false
    const load = assessment.breedingId
      ? healthAssessmentApi.history(assessment.breedingId)
      : healthAssessmentApi.historyForSow(assessment.sowId)
    load
      .then((entries) => {
        if (!cancelled) setHistory(entries)
      })
      .catch(() => {
        // Context only — the assessment itself still shows.
      })
    return () => {
      cancelled = true
    }
  }, [assessment.breedingId, assessment.sowId])

  const taskEntry = assessment.taskId
    ? (history.find((e) => e.id === assessment.id && e.task) ?? null)
    : null
  const comparison = compareWithPrevious(assessment, history)

  async function saveAction() {
    if (!actionDraft.trim() || savingAction) return
    setSavingAction(true)
    try {
      const updated = await healthAssessmentApi.update(assessment.id, {
        actionTaken: actionDraft.trim(),
      })
      onChanged(updated)
      setAction({
        text: updated.actionTaken,
        by: updated.actionTakenBy,
        byUid: updated.actionTakenByUid ?? null,
        at: updated.actionTakenAt ?? null,
      })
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
    setActionDraft(action.text)
    setEditingAction(false)
  }

  const recordedBy = actionRecordedByText(
    { actionTakenBy: action.by, actionTakenByUid: action.byUid },
    viewerUid,
    t,
  )
  const assessedAt = assessment.createdAt ? new Date(assessment.createdAt) : null
  const when = [
    formatDate(assessment.assessmentDate) +
      (assessedAt && !Number.isNaN(assessedAt.getTime()) ? `, ${formatTime12h(assessedAt)}` : ''),
    assessmentDayText(assessment, t),
  ].join(' · ')
  const sectionLabel = 'mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500'
  const signs = signsOf(assessment, t)
  // Web is the Owner's — written for the Owner.
  const suggestion = suggestionFor(assessment, 'owner', t)

  const actionEditor = (
    <>
      <textarea
        rows={3}
        value={actionDraft}
        onChange={(e) => setActionDraft(e.target.value)}
        autoFocus
        className="w-full resize-none rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
        placeholder={t('describeActionPlaceholder')}
      />
      <div>
        <div className="mb-1.5 text-[11px] font-medium text-neutral-500">
          {t('actionQuickPicksLabel')}
        </div>
        <ActionQuickPicks draft={actionDraft} onChange={setActionDraft} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <SavedAsYouHint />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={cancelAction}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
          >
            {t('cancel')}
          </button>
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
  )

  const savedAction = (
    <div className="space-y-2">
      <div className="flex items-start gap-2.5">
        <ClipboardCheck className="mt-0.5 size-4 flex-shrink-0 text-emerald-600" />
        <p className="text-sm leading-relaxed text-neutral-700">{action.text}</p>
      </div>
      {(recordedBy || action.at) && (
        <div
          data-testid="action-recorded-by"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-neutral-200 pt-1 text-xs text-neutral-500"
        >
          {recordedBy && (
            <span className="flex items-center gap-1.5">
              <User className="size-3 text-neutral-400" />
              {recordedBy}
            </span>
          )}
          {action.at && (
            <span>{t('actionTakenUpdatedAt', { when: formatRecentDateTime(action.at, t('today')) })}</span>
          )}
        </div>
      )}
    </div>
  )

  // Follow-up checklist: "What was done?" always; "Check her again" when a
  // recheck applies to this assessment.
  const followUpTotal = recheck.available ? 2 : 1
  const followUpDone = (action.text ? 1 : 0) + (recheck.available && recheck.scheduled ? 1 : 0)
  const followUpComplete = followUpDone === followUpTotal

  const checkIcon = (done: boolean) =>
    done ? (
      <CheckCircle2 className="size-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
    ) : (
      <Circle className="size-4 flex-shrink-0 text-neutral-400" aria-hidden="true" />
    )

  return (
    <>
          {/* The result — the headline */}
          <div className={`mx-5 mb-5 rounded-2xl ${cfg.headerBg} p-5`}>
            <div className="flex items-center gap-3">
              <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-full bg-white/20">
                <cfg.Icon className="size-6 text-white" />
              </div>
              <div className="text-xl font-bold text-white">{t(cfg.labelKey)}</div>
            </div>

            <div className="mt-3 space-y-1 text-sm text-white">
              <div className="flex items-center gap-1.5" data-testid="assessment-when">
                <Calendar className="size-3.5 flex-shrink-0" />
                {when}
              </div>
              <div className="flex items-center gap-1.5" data-testid="assessed-by">
                <User className="size-3.5 flex-shrink-0" />
                {t('assessedByLabel')}: {assessedByText(assessment, viewerUid, t)}
              </div>
            </div>

            {assessment.notImproving && (
              <div
                data-testid="assessment-not-improving"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-red-700"
              >
                <TrendingDown className="size-3.5" aria-hidden="true" />
                {t('notImprovingBadge')}
              </div>
            )}

            {comparison && (
              <div
                data-testid="assessment-trend"
                className="mt-3 flex items-start gap-2 rounded-xl bg-black/15 px-3 py-2 text-sm text-white"
              >
                {(() => {
                  const Icon = TREND_ICONS[comparison.trend]
                  return <Icon className="mt-0.5 size-4 flex-shrink-0" aria-hidden="true" />
                })()}
                <div>
                  <div className="font-semibold">{t(TREND_KEYS[comparison.trend])}</div>
                  <div className="text-xs">
                    {t('trendLastCheck', {
                      result: t(RISK_STYLES[comparison.previous.riskLevel].labelKey),
                      date: formatDate(comparison.previous.assessmentDate),
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-5 px-5 pb-6">
            {/* Signs noticed — one compact panel; "None" for a Normal result */}
            <div>
              <div className={sectionLabel}>
                {t('signsNoticedLabel')}
                {signs.length > 0 && ` (${signs.length})`}
              </div>
              {signs.length > 0 ? (
                <div
                  data-testid="risk-indicator-list"
                  className={`flex flex-wrap gap-1.5 rounded-xl border p-3 ${cfg.bg} ${cfg.border}`}
                >
                  {signs.map((sign) =>
                    sign.soft ? (
                      // Can be normal for her stage (e.g. close to farrowing).
                      <span
                        key={sign.code}
                        data-testid="sign-soft"
                        className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-600"
                      >
                        {sign.label}
                        <span className="text-neutral-400">· {t('canBeNormalNow')}</span>
                      </span>
                    ) : (
                      <span
                        key={sign.code}
                        className={`flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-1 text-xs font-medium ${cfg.border} ${cfg.text}`}
                      >
                        <cfg.Icon className="size-3.5 flex-shrink-0" />
                        {sign.label}
                      </span>
                    ),
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-emerald-700" data-testid="no-risk-indicators">
                  <CheckCircle2 className="size-4 flex-shrink-0" />
                  {t('signsNoticedNone')}
                </div>
              )}
            </div>

            {/* The app's suggestion — not something anyone did */}
            <div>
              <div className="mb-2 flex items-baseline gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {t('suggestedNextStepLabel')}
                </span>
                <span className="text-[11px] text-neutral-400">{t('fromTheAppNote')}</span>
              </div>
              <div className="space-y-2 rounded-xl bg-neutral-50 p-3.5" data-testid="assessment-recommendation">
                <div className="flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 size-4 flex-shrink-0 text-amber-500" />
                  <p className="text-sm leading-relaxed text-neutral-700">{suggestion.main}</p>
                </div>
                {suggestion.tips.length > 0 && (
                  <ul className="space-y-1 pl-6" data-testid="assessment-tips">
                    {suggestion.tips.map((tip) => (
                      <li key={tip} className="list-disc text-sm leading-relaxed text-neutral-700">
                        {tip}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="pl-6 text-xs text-neutral-500">{suggestion.disclaimer}</p>
              </div>
            </div>

            {/* Follow-up */}
            {isNormal ? (
              !editingAction && !action.text ? (
                // Normal: nothing needed — just an optional note.
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {t('actionTaken')}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingAction(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    <Plus className="size-3.5" />
                    {t('addActionNote')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      {t('actionTaken')}
                    </div>
                    {!editingAction && (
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
                  {editingAction ? actionEditor : savedAction}
                </div>
              )
            ) : (
              // A checklist: what was done, and when she'll be checked again.
              <div
                data-testid="assessment-follow-up"
                className={`rounded-2xl border ${
                  followUpComplete ? 'border-neutral-200 bg-white' : 'border-amber-300 bg-amber-50/40'
                }`}
              >
                <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {t('followUpLabel')}
                  </div>
                  {followUpTotal > 1 && (
                    <div
                      data-testid="follow-up-progress"
                      className={`text-xs font-medium ${followUpComplete ? 'text-emerald-700' : 'text-amber-700'}`}
                    >
                      {t('followUpProgress', { done: followUpDone, total: followUpTotal })}
                    </div>
                  )}
                </div>

                {/* 1 · What was done? (Action Taken) */}
                <div className="space-y-2.5 px-4 py-3.5" data-testid="follow-up-action">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                      {checkIcon(Boolean(action.text))}
                      {t('followUpWhatWasDone')}
                    </div>
                    {!editingAction && action.text && (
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
                  <div className="pl-6">
                    {editingAction ? (
                      <div className="space-y-3">{actionEditor}</div>
                    ) : action.text ? (
                      savedAction
                    ) : (
                      // Not an error — a follow-up not done yet.
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm text-neutral-500">{t('actionTakenNotRecorded')}</span>
                        <button
                          type="button"
                          onClick={() => setEditingAction(true)}
                          className="flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
                        >
                          <Plus className="size-3.5" />
                          {t('recordActionButton')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2 · Check her again (Schedule recheck) — hidden when it
                    doesn't apply (an older assessment, or past weaning). */}
                <div
                  className={recheck.available ? 'space-y-2.5 border-t border-neutral-200 px-4 py-3.5' : 'hidden'}
                  data-testid="follow-up-recheck"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                    {checkIcon(recheck.scheduled)}
                    {t('followUpCheckAgain')}
                  </div>
                  <div className="pl-6">
                    <ScheduleRecheck assessment={assessment} onStatus={onRecheckStatus} />
                  </div>
                </div>
              </div>
            )}

            {/* Notes */}
            {assessment.notes && (
              <div>
                <div className={sectionLabel}>{t('notes')}</div>
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                  <p className="text-sm leading-relaxed text-neutral-700">{assessment.notes}</p>
                </div>
              </div>
            )}

            {/* Photos */}
            <AssessmentPhotos
              assessment={assessment}
              labelClassName={sectionLabel}
              gridClassName="grid grid-cols-3 gap-2"
              tileClassName="aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
            />

            {/* The task it completed — background detail, last */}
            {taskEntry && <AssessmentTaskContext entry={taskEntry} viewerUid={viewerUid} />}
          </div>
    </>
  )
}
