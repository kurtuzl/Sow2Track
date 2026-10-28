import { ScrollHint } from '../ui/ScrollHint'
import { useContext, useRef, useState } from 'react'
import { Camera, ClipboardList, ImagePlus, User, X } from 'lucide-react'
import { AuthContext } from '../../context/auth-context'
import { ActionPicksAndNote } from './ActionTaken'
import { toast } from 'sonner'
import {
  EMPTY_FORM_V2,
  STAGE_LABEL_KEYS,
  isFormV2Complete,
  previewRiskV2,
  signLabel,
  signsOf,
  toInputV2,
  type AssessmentFormV2,
} from '../../lib/assessmentRules'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, formatDateTime, getTodayString } from '../../lib/dates'
import { gestationDay as gestationDayOf } from '../../lib/gestation'
import { lactationOf } from '../../lib/vaccinationTimeline'
import { useLanguage } from '../../hooks/useLanguage'
import type { AssessmentStage, Breeding, HealthAssessment, Sow } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'
import { PhotoViewer } from '../ui/PhotoViewer'
import { AssessmentChecklist } from './AssessmentChecklist'
import {
  AssessmentDetails,
  CheckLabel,
  CheckWindowFooter,
  CheckWindowHeader,
  type NextCheckInfo,
} from './AssessmentDetails'
import { addGivenToCare } from '../../lib/givenToCare'
import { BAND } from './checkWindowStyles'
import { goToFirstProblem } from '../../hooks/useFormCheck'

interface Props {
  sow: Sow
  /** Her stage now — decides the stage-only questions. */
  stage: AssessmentStage
  /** Her current cycle (In Gestation / Bred / After Farrowing), or her last
   *  one when Open (null if never bred) — for the day shown. */
  breeding: Breeding | null
  onClose: () => void
  onSaved: (assessment: HealthAssessment) => void
  onViewHistory: () => void
  /** Her latest existing assessment, if any — shown as a reference card on
   *  the checklist when reassessing. */
  previousAssessment?: HealthAssessment
  /** The previous assessment got its "what was done" from the popup. */
  onPreviousUpdated?: (assessment: HealthAssessment) => void
  /** Opened from a Health Assessment task ("Do Assessment"): saving it
   *  completes that task too. */
  taskId?: string
  /** Her next check (her planned Health Assessment task) — on the result. */
  next?: NextCheckInfo | null
  /** Her current cycle, when she's In Gestation / After Farrowing: "Also
   *  add to her care records" shows. */
  careBreedingId?: string | null
}

type Step = 'previous' | 'checklist' | 'result'

// Compress a picked image to a <=900px JPEG data URL — ported verbatim from the
// Figma Make `HealthAssessmentModal`.
async function compressImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      // ~800px is clear enough for wounds or swelling and keeps each photo
      // light (they are stored with the assessment).
      const MAX = 800
      let { width, height } = img
      if (width > MAX || height > MAX) {
        if (width > height) {
          height = Math.round((height * MAX) / width)
          width = MAX
        } else {
          width = Math.round((width * MAX) / height)
          height = MAX
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.65))
    }
    img.src = url
  })
}

// Figma Make `HealthAssessmentModal` with the Health Assessment v2
// checklist: short stage-aware sections, a live preview, then the same
// content as View Assessment (AssessmentDetails) as its result — so the
// follow-up can be recorded right away. Persists through
// `POST /api/health-assessments` (formVersion 2); the server decides her
// stage, the cycle and the result.
export function HealthAssessmentModal({
  sow,
  stage,
  breeding,
  onClose,
  onSaved,
  onViewHistory,
  previousAssessment,
  onPreviousUpdated,
  taskId,
  next = null,
  careBreedingId = null,
}: Props) {
  const { t } = useLanguage()
  const myUid = useContext(AuthContext)?.user?.uid ?? null
  // Her last check was risky and nothing was written about what was done:
  // ask first (never blocks — Skip goes straight on).
  const askPrevious = Boolean(
    previousAssessment &&
      previousAssessment.riskLevel !== 'low' &&
      !previousAssessment.undone &&
      !previousAssessment.actionTaken?.trim(),
  )
  const previousMine = Boolean(previousAssessment && myUid && previousAssessment.submittedBy === myUid)
  const [step, setStep] = useState<Step>(askPrevious ? 'previous' : 'checklist')
  const [previousDraft, setPreviousDraft] = useState('')
  const [previousSaving, setPreviousSaving] = useState(false)
  const [previousCare, setPreviousCare] = useState(false)
  const myName = useContext(AuthContext)?.user?.displayName ?? ''
  const previousCanCare = Boolean(careBreedingId && previousAssessment?.breedingId === careBreedingId)

  async function savePrevious() {
    if (!previousAssessment || !previousDraft.trim()) {
      setStep('checklist')
      return
    }
    setPreviousSaving(true)
    try {
      const updated = await healthAssessmentApi.update(previousAssessment.id, { actionTaken: previousDraft.trim() })
      onPreviousUpdated?.(updated)
      if (previousCanCare && previousCare) {
        try {
          if (
            await addGivenToCare(
              updated.actionTaken,
              { sowId: sow.id, breedingId: careBreedingId!, completedBy: myName },
              t,
            )
          )
            toast.success(t('givenSavedAlsoCare'))
        } catch {
          toast.error(t('givenCareFailed'))
        }
      }
      setStep('checklist')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveAssessment'))
    } finally {
      setPreviousSaving(false)
    }
  }
  const [form, setForm] = useState<AssessmentFormV2>(EMPTY_FORM_V2)
  const [saved, setSaved] = useState<HealthAssessment | null>(null)
  const [photos, setPhotos] = useState<string[]>([])
  const [openPhotoAt, setOpenPhotoAt] = useState<number | null>(null)
  const [photoLoading, setPhotoLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const today = getTodayString()
  const gestationDay = breeding && stage !== 'open' ? gestationDayOf(breeding.breedingDate) : 0
  const lactation = stage === 'lactating' && breeding ? lactationOf([breeding], today) : null
  const days = { stage, gestationDay, daysAfterFarrowing: lactation?.day ?? null }
  const dayLine =
    stage === 'lactating' && lactation
      ? `${t('lactatingSectionTitle')} · ${t('dayXofY', { day: lactation.day, total: lactation.total })}`
      : stage === 'gestation'
        ? t('gestationDayInline', { day: gestationDay })
        : stage === 'bred'
          ? t('stageBredDay', { day: gestationDay })
          : t(STAGE_LABEL_KEYS.open)
  const complete = isFormV2Complete(form, stage)
  const preview = previewRiskV2(form, days)
  const previewStyle = RISK_STYLES[preview.riskLevel]

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    const remaining = 5 - photos.length
    const toProcess = files.slice(0, remaining)
    setPhotoLoading(true)
    try {
      const compressed = await Promise.all(toProcess.map(compressImage))
      setPhotos((prev) => [...prev, ...compressed])
    } finally {
      setPhotoLoading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index))
  }

  function setField(key: 'notes', value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  // Pressed Submit with questions left: those turn red.
  const [tried, setTried] = useState(false)

  async function handleSubmit() {
    if (submitting) return
    if (!complete) {
      setTried(true)
      requestAnimationFrame(goToFirstProblem)
      return
    }
    setSubmitting(true)
    try {
      const assessment = await healthAssessmentApi.create(
        toInputV2(form, stage, sow.id, { photos, taskId }),
      )
      setSaved(assessment)
      onSaved(assessment)
      toast.success(t('assessmentSavedToHistory'))
      setStep('result')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveAssessment'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const previousCfg = previousAssessment ? RISK_STYLES[previousAssessment.riskLevel] : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden bg-white shadow-2xl anim-pop ${
          step === 'checklist' ? 'max-w-xl rounded-2xl' : 'max-w-[420px] rounded-[18px]'
        }`}
      >
        {/* Header */}
        {step === 'result' && saved ? (
          // The result: the same header as the check window.
          <CheckWindowHeader assessment={saved} onClose={onClose} />
        ) : step === 'previous' ? (
          <div className="flex flex-shrink-0 items-start gap-2.5 border-b border-neutral-100 px-[18px] pb-3 pt-4">
            <div className="min-w-0">
              <h2 className="m-0 text-lg font-bold text-neutral-900">{t('healthAssessmentTitle')}</h2>
              <div className="mt-[3px] text-xs text-neutral-500">
                {sow.tagId} · {dayLine}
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
        ) : (
          <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-white px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">{t('healthAssessmentTitle')}</h2>
              <p className="text-xs text-neutral-500">
                {sow.tagId} · {dayLine}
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
        )}

        <ScrollHint>
        {/* Before a new check: the last risky one has nothing written. */}
        {step === 'previous' && previousAssessment && previousCfg && (
          <div className="flex flex-col gap-3 px-[18px] pb-1 pt-3.5" data-testid="previous-no-action">
            {/* Her last check: its result, its signs — nothing written yet. */}
            <div className="flex flex-col gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-[12.5px] text-neutral-700">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="previous-risk"
                  className={`rounded-full border px-2 py-0.5 text-[11.5px] ${BAND[previousAssessment.riskLevel].sign}`}
                >
                  ● {t(previousCfg.labelKey)}
                </span>
                <span>
                  {previousMine
                    ? t('prevLastCheckYours', { date: formatDate(previousAssessment.assessmentDate) })
                    : t('prevLastCheckTheirs', {
                        name: previousAssessment.submittedByName,
                        date: formatDate(previousAssessment.assessmentDate),
                      })}
                </span>
              </div>
              {signsOf(previousAssessment, t).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {signsOf(previousAssessment, t).map((sign) => (
                    <span
                      key={sign.code}
                      className={`rounded-full border px-2 py-0.5 text-[11.5px] ${BAND[previousAssessment.riskLevel].sign}`}
                    >
                      {sign.label}
                    </span>
                  ))}
                </div>
              )}
              <div className="text-amber-800">{t('prevNoActionNothing')}</div>
            </div>
            {previousMine && (
              <div>
                <CheckLabel
                  count={<span className="font-normal normal-case tracking-normal">{t('optional').toLowerCase()}</span>}
                >
                  {t('actionWhatDidYouDo')}
                </CheckLabel>
                <ActionPicksAndNote
                  value={previousDraft}
                  onChange={setPreviousDraft}
                  care={previousCanCare ? { checked: previousCare, onChange: setPreviousCare } : null}
                />
              </div>
            )}
          </div>
        )}
        {/* Checklist step */}
        {step === 'checklist' && (
          <div className="space-y-6 p-6">
            {/* Previous assessment reference (reassessment mode) */}
            {previousAssessment && previousCfg && (
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <ClipboardList className="size-4 text-neutral-500" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {t('previousAssessmentDash', {
                      date: formatDate(previousAssessment.assessmentDate),
                    })}
                  </span>
                </div>
                <div
                  className={`mb-2 inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${previousCfg.bg} ${previousCfg.text} ${previousCfg.border}`}
                >
                  {t(previousCfg.labelKey)}
                </div>
                {previousAssessment.riskIndicators.length > 0 ? (
                  <p className="text-xs text-neutral-600">
                    {signsOf(previousAssessment, t).map((s) => s.label).join(' · ')}
                  </p>
                ) : (
                  // Normal: say what that means, not just a badge.
                  <p data-testid="previous-normal-line" className="text-xs text-neutral-600">
                    {t('prevNormalNoSigns')}
                  </p>
                )}
                {/* Who checked her, and when. */}
                <p data-testid="previous-assessed-by" className="mt-1.5 flex items-center gap-1 text-xs text-neutral-500">
                  <User aria-hidden="true" className="size-3.5 flex-shrink-0" />
                  {t('assessedByLine', {
                    name: previousMine ? t('youLabel') : previousAssessment.submittedByName || '—',
                    when: previousAssessment.createdAt
                      ? formatDateTime(previousAssessment.createdAt)
                      : formatDate(previousAssessment.assessmentDate),
                  })}
                </p>
                {previousAssessment.actionTaken && (
                  <div className="mt-2 border-t border-neutral-200 pt-2">
                    <span className="text-xs font-semibold text-neutral-500">
                      {t('actionTakenColon')}
                    </span>
                    <span className="text-xs text-neutral-700">
                      {previousAssessment.actionTaken}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Sow info summary */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-emerald-900">
                    {sow.tagId}
                    {sow.breed ? ` — ${sow.breed}` : ''}
                  </div>
                  <div className="mt-1 text-sm text-emerald-700" data-testid="assessment-stage-line">{dayLine}</div>
                  {lactation ? (
                    <div className="text-sm text-emerald-700">
                      {t('weaningOnLabel', { date: formatDate(lactation.weaningDate) })}
                    </div>
                  ) : stage === 'gestation' && breeding ? (
                    <div className="text-sm text-emerald-700">
                      {t('expectedFarrowingInline', { date: formatDate(breeding.expectedFarrowingDate) })}
                    </div>
                  ) : null}
                </div>
                <div className="text-right">
                  <div className="text-xs text-emerald-600">{t('assessmentDate')}</div>
                  <div className="text-sm font-semibold text-emerald-900">
                    {formatDate(today)}
                  </div>
                </div>
              </div>
            </div>

            <AssessmentChecklist form={form} onChange={setForm} days={days} showMissing={tried} />

            {/* Notes */}
            <div>
              <label
                htmlFor="assessment-notes"
                className="mb-2 block text-sm font-medium text-neutral-700"
              >
                {t('additionalNotesLabel')}{' '}
                <span className="font-normal text-neutral-400">({t('optional')})</span>
              </label>
              <textarea
                id="assessment-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setField('notes', e.target.value)}
                className="w-full resize-none rounded-xl border border-neutral-300 px-4 py-3 text-sm transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder={t('additionalObservationsPlaceholder')}
              />
            </div>

            {/* Photos */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-700">
                  {t('photosLabel')}{' '}
                  <span className="font-normal text-neutral-400">({t('optional')})</span>
                </span>
                <span className="text-xs font-medium text-neutral-500">
                  {t('photosCount', { n: photos.length })}
                </span>
              </div>

              {photos.length > 0 && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {photos.map((photo, index) => (
                    <div
                      key={index}
                      className="relative aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
                    >
                      {/* Tap: big, in the photo viewer (check it's clear). */}
                      <button
                        type="button"
                        data-testid="form-photo"
                        onClick={() => setOpenPhotoAt(index)}
                        aria-label={t('openPhoto', { n: index + 1 })}
                        className="h-full w-full cursor-zoom-in p-0"
                      >
                        <img
                          src={photo}
                          alt={t('assessmentPhotoAlt', { n: index + 1 })}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        aria-label={t('removePhotoAria', { n: index + 1 })}
                        className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/60 transition-colors hover:bg-black/80"
                      >
                        <X className="size-3.5 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {openPhotoAt !== null && photos[openPhotoAt] && (
                <PhotoViewer photos={photos} start={openPhotoAt} onClose={() => setOpenPhotoAt(null)} />
              )}

              {photos.length < 5 && (
                <label
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3 text-sm font-medium transition-colors ${
                    photoLoading
                      ? 'cursor-wait border-neutral-200 text-neutral-400'
                      : 'border-neutral-300 text-neutral-600 hover:border-emerald-400 hover:text-emerald-600'
                  }`}
                >
                  {photoLoading ? (
                    <>
                      <Camera className="size-4 animate-pulse" />
                      {t('processingEllipsis')}
                    </>
                  ) : (
                    <>
                      <ImagePlus className="size-4" />
                      {photos.length === 0 ? t('addPhoto') : t('addAnotherPhoto')}
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={photoLoading}
                    onChange={handlePhotoUpload}
                  />
                </label>
              )}

              {photos.length === 5 && (
                <p className="mt-1 text-center text-xs text-neutral-400">
                  {t('maxPhotosReached')}
                </p>
              )}
            </div>

            {/* Live preview — the server gives the final result (it also
                checks whether she's improving since her last check). */}
            {complete && (
              <div data-testid="assessment-risk-preview" className="space-y-2">
                <div className="text-sm font-semibold text-neutral-800">{t('riskResultLabel')}</div>
                <div
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${previewStyle.bg} ${previewStyle.border}`}
                >
                  <previewStyle.Icon className={`size-5 ${previewStyle.text}`} />
                  <span className={`font-bold ${previewStyle.text}`}>{t(previewStyle.labelKey)}</span>
                </div>
                {preview.codes.length > 0 && (
                  <p className="text-xs text-neutral-600" data-testid="assessment-preview-signs">
                    {preview.codes
                      .map((c) => signLabel(c, t))
                      .join(' · ')}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full rounded-xl bg-emerald-600 py-4 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {submitting ? t('savingEllipsis') : t('submitAssessment')}
            </button>

            {!complete && (
              <p className={`-mt-3 text-center text-xs ${tried ? 'font-medium text-red-600' : 'text-neutral-400'}`}>
                {t('answerAllQuestions')}
              </p>
            )}
          </div>
        )}

        {/* Result step — the same content as View Assessment */}
        {step === 'result' && saved && (
          <div data-testid="assessment-result">
            <AssessmentDetails
              assessment={saved}
              next={next}
              careBreedingId={careBreedingId}
              onChanged={(updated) => {
                setSaved(updated)
                onSaved(updated)
              }}
            />
          </div>
        )}
        </ScrollHint>
        {step === 'result' && saved && <CheckWindowFooter onViewHistory={onViewHistory} onDone={onClose} />}
        {step === 'previous' && previousAssessment && (
          <div
            className={`mt-2 grid flex-shrink-0 gap-2 border-t border-neutral-100 px-[18px] pb-4 pt-3 ${
              previousMine ? 'grid-cols-[1fr_1.4fr]' : 'grid-cols-1'
            }`}
          >
            {previousMine ? (
              <>
                <button
                  type="button"
                  data-testid="previous-skip"
                  onClick={() => setStep('checklist')}
                  className="flex h-[42px] items-center justify-center rounded-[11px] border border-neutral-300 bg-white text-[13.5px] font-semibold text-neutral-900 hover:bg-neutral-50"
                >
                  {t('prevNoActionSkip')}
                </button>
                <button
                  type="button"
                  data-testid="previous-save"
                  // Nothing picked or written yet: nothing to save (Skip goes on).
                  disabled={previousSaving || !previousDraft.trim()}
                  onClick={() => void savePrevious()}
                  className="flex h-[42px] items-center justify-center rounded-[11px] bg-emerald-600 text-[13.5px] font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {t('prevNoActionSave')}
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="previous-continue"
                onClick={() => setStep('checklist')}
                className="flex h-[42px] items-center justify-center rounded-[11px] bg-emerald-600 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
              >
                {t('prevNoActionContinue')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
