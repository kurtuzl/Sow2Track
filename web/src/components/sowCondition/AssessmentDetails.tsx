import { useContext, useEffect, useState } from 'react'
import { History, X } from 'lucide-react'
import { toast } from 'sonner'
import { AuthContext } from '../../context/auth-context'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, formatRecentDateTime, formatTime12h } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import { useViewerUid } from '../../hooks/useViewerUid'
import { assessedByText } from '../../lib/assessedBy'
import { compareWithPrevious } from '../../lib/assessmentTrend'
import type { HealthAssessment, HealthAssessmentHistoryEntry } from '../../lib/types'
import { BAND, shortDate } from './checkWindowStyles'
import { AssessmentTaskContext } from './AssessmentAuditInfo'
import { ActionPicksAndNote, SavedActionText } from './ActionTaken'
import { actionRecordedByText, assessmentDayText, isNothingYetAction } from '../../lib/actionTaken'
import { addGivenToCare } from '../../lib/givenToCare'
import { RISK_STYLES } from './riskStyles'
import { signsOf } from '../../lib/assessmentRules'
import { AssessmentPhotos } from './AssessmentPhotos'

/** "Next check" in the window — her planned Health Assessment task (the same
 *  one her card shows); only on her latest check. */
export interface NextCheckInfo {
  /** "Oct 29, 2026 · 8:00 AM", or null when none is planned. */
  when: string | null
  /** Who checks her: "You" or the caretaker's name. */
  who: string
  /** A caretaker checks her (green). */
  caretaker: boolean
  /** "+ Plan check" / "Change" — the same planner as her card. */
  onPlan: () => void
}

interface Props {
  assessment: HealthAssessment
  /** Called after the follow-up saves, so the caller can keep its own
   *  assessment list/state in sync. */
  onChanged: (assessment: HealthAssessment) => void
  /** Her next check — only for her latest check (hidden otherwise). */
  next?: NextCheckInfo | null
  /** Her current cycle, when she's In Gestation / After Farrowing and this
   *  check is from it: "Also add to her care records" shows. */
  careBreedingId?: string | null
}

// ↘ worse, → the same, ↗ better, ★ her first check.
const TREND = {
  worse: { arrow: '↘', key: 'trendWorse', color: 'text-red-700' },
  same: { arrow: '→', key: 'trendSame', color: 'text-amber-700' },
  better: { arrow: '↗', key: 'trendBetter', color: 'text-emerald-700' },
  first: { arrow: '★', key: 'trendFirst', color: 'text-blue-700' },
} as const

/** Section label (mockup `.lbl`): small caps, the count on the right. */
export function CheckLabel({ children, count }: { children: React.ReactNode; count?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex justify-between text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
      <span>{children}</span>
      {count !== undefined && <span>{count}</span>}
    </div>
  )
}

/** The window's header: the sow (with "Last check" when opened from 👁),
 *  then "stage · when · by who". */
export function CheckWindowHeader({
  assessment,
  lastBadge = false,
  onClose,
}: {
  assessment: HealthAssessment
  lastBadge?: boolean
  onClose: () => void
}) {
  const { t } = useLanguage()
  const viewerUid = useViewerUid()
  const at = assessment.createdAt ? new Date(assessment.createdAt) : null
  const when =
    formatDate(assessment.assessmentDate) +
    (at && !Number.isNaN(at.getTime()) ? ` · ${formatTime12h(at)}` : '')
  return (
    <div className="flex flex-shrink-0 items-start gap-2.5 border-b border-neutral-100 px-[18px] pb-3 pt-4">
      <div className="min-w-0">
        <h2 className="m-0 truncate text-lg font-bold text-neutral-900" data-testid="assessment-sow">
          {assessment.sowNumber}
          {lastBadge && (
            <span
              data-testid="assessment-last-badge"
              className="ml-1.5 rounded-full bg-neutral-100 px-2 py-0.5 align-middle text-[11px] font-semibold text-neutral-600"
            >
              {t('lastCheckBadge')}
            </span>
          )}
        </h2>
        <div className="mt-[3px] text-xs text-neutral-500" data-testid="assessment-when">
          {t('checkMetaBy', {
            stage: assessmentDayText(assessment, t),
            when,
            who: assessedByText(assessment, viewerUid, t),
          })}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        className="-mr-1.5 ml-auto rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100"
      >
        <X className="size-5" />
      </button>
    </div>
  )
}

/** The window's bottom: View history and Done side by side. */
export function CheckWindowFooter({ onViewHistory, onDone }: { onViewHistory?: () => void; onDone: () => void }) {
  const { t } = useLanguage()
  const btn = 'flex h-[42px] items-center justify-center gap-1.5 rounded-[11px] border text-[13.5px] font-semibold transition-colors'
  return (
    <div
      className={`mt-2 grid flex-shrink-0 gap-2 border-t border-neutral-100 px-[18px] pb-4 pt-3 ${
        onViewHistory ? 'grid-cols-[1fr_1.4fr]' : 'grid-cols-1'
      }`}
    >
      {onViewHistory && (
        <button
          type="button"
          data-testid="assessment-view-history"
          onClick={onViewHistory}
          className={`${btn} border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-50`}
        >
          <History className="size-4" />
          {t('viewHistoryButton')}
        </button>
      )}
      <button
        type="button"
        data-testid="assessment-done"
        onClick={onDone}
        className={`${btn} border-transparent bg-emerald-600 text-white hover:bg-emerald-700`}
      >
        {t('done')}
      </button>
    </div>
  )
}

// The content of the check window — also the result right after a new
// check (HealthAssessmentModal), so both always look the same: a soft
// coloured band (the result, how many signs, one line comparing with her
// last check), Signs noticed, the Follow-up card ("What was done?" right
// here, and her next check with the same planner as her card), notes,
// photos and the task it completed. What was done saves through
// `PATCH /api/health-assessments/:id` and never touches the check or its task.
export function AssessmentDetails({ assessment, onChanged, next = null, careBreedingId = null }: Props) {
  const { t } = useLanguage()
  const viewerUid = useViewerUid()
  const myName = useContext(AuthContext)?.user?.displayName ?? ''
  const band = BAND[assessment.riskLevel]
  const isNormal = assessment.riskLevel === 'low'
  // The latest saved "What was done" (callers needn't re-pass the assessment).
  const [action, setAction] = useState({
    text: assessment.actionTaken,
    by: assessment.actionTakenBy,
    byUid: assessment.actionTakenByUid ?? null,
    at: assessment.actionTakenAt ?? null,
  })
  // Nothing written yet: the choices are open right away.
  const [editingAction, setEditingAction] = useState(!assessment.actionTaken?.trim())
  const [actionDraft, setActionDraft] = useState(assessment.actionTaken)
  const [addCare, setAddCare] = useState(false)
  const [savingAction, setSavingAction] = useState(false)
  // Her cycle's history (same endpoint History uses): the previous check to
  // compare with, and this one's task.
  const [history, setHistory] = useState<HealthAssessmentHistoryEntry[] | null>(null)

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
        // Context only — the check itself still shows.
        if (!cancelled) setHistory([])
      })
    return () => {
      cancelled = true
    }
  }, [assessment.breedingId, assessment.sowId])

  const taskEntry = assessment.taskId
    ? (history?.find((e) => e.id === assessment.id && e.task) ?? null)
    : null
  const comparison = history ? compareWithPrevious(assessment, history) : null

  const canCare = Boolean(careBreedingId && assessment.breedingId === careBreedingId)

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
      let addedToCare = false
      if (canCare && addCare) {
        try {
          addedToCare = await addGivenToCare(
            updated.actionTaken,
            { sowId: assessment.sowId, breedingId: careBreedingId!, completedBy: myName },
            t,
          )
        } catch {
          toast.error(t('givenCareFailed'))
        }
      }
      setAddCare(false)
      toast.success(addedToCare ? t('givenSavedAlsoCare') : t('actionRecorded'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveAction'))
    } finally {
      setSavingAction(false)
    }
  }

  function cancelAction() {
    setActionDraft(action.text)
    setAddCare(false)
    setEditingAction(false)
  }

  const recordedBy = actionRecordedByText(
    { actionTakenBy: action.by, actionTakenByUid: action.byUid },
    viewerUid,
    t,
  )
  const signs = signsOf(assessment, t)
  // "Nothing yet" is written down, but not done.
  const followUpDone = Boolean(action.text) && !isNothingYetAction(action.text, t)
  // Normal: nothing to do — only an older note, if one was saved.
  const showAction = !isNormal || Boolean(action.text)

  const trend = comparison ? TREND[comparison.trend] : TREND.first
  const trendSub = comparison
    ? `${t(RISK_STYLES[comparison.previous.riskLevel].labelKey)} · ${shortDate(comparison.previous.assessmentDate)}${
        assessment.notImproving ? ` — ${t('trendNotImproving')}` : ''
      }`
    : t('trendFirstSub')
  const mini =
    'rounded-[9px] border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45'

  return (
    <div className="flex flex-col gap-3 px-[18px] pb-1 pt-3.5">
      {/* The result — a soft tinted band */}
      <div data-testid="assessment-band" className={`flex flex-col gap-2 rounded-[14px] border px-3.5 py-3 ${band.box}`}>
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`grid size-[34px] flex-shrink-0 place-items-center rounded-full font-bold text-white ${band.icon}`}
          >
            {band.glyph}
          </span>
          <div>
            <div className={`text-base font-bold ${band.title}`} data-testid="assessment-result-title">
              {t(RISK_STYLES[assessment.riskLevel].labelKey)}
            </div>
            <div className="mt-px text-xs text-neutral-600" data-testid="assessment-why">
              {signs.length === 0
                ? t('checkNoProblems')
                : signs.length === 1
                  ? t('checkSignOne')
                  : t('checkSignsMany', { n: signs.length })}
            </div>
          </div>
        </div>
        {history && (
          <div
            data-testid="assessment-trend"
            className="flex items-center gap-2 rounded-[10px] border border-neutral-200 bg-white px-2.5 py-[7px] text-[12.5px] text-neutral-700"
          >
            <span className={`w-[18px] text-center text-sm ${trend.color}`}>{trend.arrow}</span>
            <span>
              <b className={`font-semibold ${trend.color}`}>{t(trend.key)}</b> · {trendSub}
            </span>
          </div>
        )}
      </div>

      {/* Signs noticed — once */}
      {signs.length > 0 && (
        <div>
          <CheckLabel count={signs.length}>{t('signsNoticedLabel')}</CheckLabel>
          <div data-testid="risk-indicator-list" className="flex flex-wrap gap-1.5">
            {signs.map((sign) => (
              <span
                key={sign.code}
                data-testid={sign.soft ? 'sign-soft' : undefined}
                className={`rounded-full border px-2.5 py-1 text-[12.5px] ${
                  // Can be normal for her stage (e.g. close to farrowing).
                  sign.soft ? 'border-neutral-200 bg-white text-neutral-600' : band.sign
                }`}
              >
                {sign.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Follow-up (or just "Next" for a Normal check) */}
      {(showAction || next) && (
        <div>
          <CheckLabel>{showAction ? t('followUpLabel') : t('nextSectionLabel')}</CheckLabel>
          <div data-testid="assessment-follow-up" className="overflow-hidden rounded-[14px] border border-neutral-200">
            {showAction && (
              <div className="flex flex-col gap-2 px-[13px] py-[11px]" data-testid="follow-up-action">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold">
                  {t('followUpWhatWasDone')}
                  <span
                    data-testid="follow-up-tag"
                    className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      followUpDone ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {followUpDone ? t('followUpDoneTag') : t('followUpTodoTag')}
                  </span>
                </div>
                {editingAction ? (
                  <>
                    <ActionPicksAndNote
                      value={actionDraft}
                      onChange={setActionDraft}
                      care={canCare ? { checked: addCare, onChange: setAddCare } : null}
                    />
                    <div className="flex justify-end gap-1.5">
                      {action.text && (
                        <button
                          type="button"
                          onClick={cancelAction}
                          className={`${mini} border-neutral-300 bg-white text-neutral-600`}
                        >
                          {t('cancel')}
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="save-action"
                        onClick={() => void saveAction()}
                        disabled={!actionDraft.trim() || savingAction}
                        className={`${mini} border-emerald-600 bg-emerald-600 text-white`}
                      >
                        {savingAction ? t('savingEllipsis') : t('save')}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <SavedActionText text={action.text} />
                      {(recordedBy || action.at) && (
                        <small data-testid="action-recorded-by" className="mt-0.5 block text-[12.5px] text-neutral-500">
                          {[recordedBy, action.at ? formatRecentDateTime(action.at, t('today')) : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                    </div>
                    <div>
                      <button
                        type="button"
                        data-testid="edit-action"
                        onClick={() => {
                          setActionDraft(action.text)
                          setEditingAction(true)
                        }}
                        className={`${mini} border-neutral-300 bg-white text-neutral-600`}
                      >
                        {t('changeLink')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {next && (
              <div
                data-testid="follow-up-next-check"
                className={`px-[13px] py-[11px] ${showAction ? 'border-t border-neutral-100' : ''}`}
              >
                <div className="flex items-center gap-2.5 text-[12.5px]">
                  <span aria-hidden="true" className="text-base">
                    📅
                  </span>
                  <span className="min-w-0 flex-1 text-neutral-600">
                    {t('nextCheckLabel')}
                    {next.when ? (
                      <b
                        data-testid="recheck-scheduled"
                        className={`block text-[13px] font-semibold ${next.caretaker ? 'text-emerald-700' : 'text-neutral-900'}`}
                      >
                        {next.when} · {next.who}
                      </b>
                    ) : (
                      <b data-testid="next-check-not-planned" className="block text-[13px] font-medium text-neutral-500">
                        {t('nextNotPlanned')}
                      </b>
                    )}
                  </span>
                  <button
                    type="button"
                    data-testid="next-check-plan"
                    onClick={next.onPlan}
                    className={`${mini} ${
                      next.when ? 'border-neutral-300 bg-white text-neutral-600' : 'border-emerald-200 bg-white text-emerald-700'
                    }`}
                  >
                    {next.when ? t('changeLink') : t('planCheckPlus')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Notes */}
      {assessment.notes && (
        <div>
          <CheckLabel>{t('notes')}</CheckLabel>
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-[13px] leading-relaxed text-neutral-700">
            {assessment.notes}
          </p>
        </div>
      )}

      {/* Photos */}
      <AssessmentPhotos
        splitCount
        assessment={assessment}
        labelClassName="mb-1.5 flex justify-between text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500"
        gridClassName="flex flex-wrap gap-2"
        tileClassName="size-[74px] overflow-hidden rounded-[10px] border border-neutral-200 bg-neutral-100"
      />

      {/* The task it completed — background detail, last */}
      {taskEntry && <AssessmentTaskContext entry={taskEntry} viewerUid={viewerUid} />}
    </div>
  )
}
