import { useRef, useState } from 'react'
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  History,
  ImagePlus,
  Save,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ASSESSMENT_QUESTIONS,
  EMPTY_ASSESSMENT_FORM,
  calculateAssessmentRisk,
  isAssessmentComplete,
  type AssessmentForm,
} from '../../lib/assessment'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate, getTodayString } from '../../lib/dates'
import { gestationDay as gestationDayOf } from '../../lib/gestation'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import type { Breeding, HealthAssessment, Sow } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'

interface Props {
  breeding: Breeding
  sow?: Sow
  onClose: () => void
  onSaved: (assessment: HealthAssessment) => void
  onViewHistory: () => void
  /** The breeding's latest existing assessment, if any — shown as a reference
   *  card on the checklist step when reassessing. */
  previousAssessment?: HealthAssessment
}

type Step = 'checklist' | 'result'

// Compress a picked image to a <=900px JPEG data URL — ported verbatim from the
// Figma Make `HealthAssessmentModal`.
async function compressImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const MAX = 900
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
      resolve(canvas.toDataURL('image/jpeg', 0.72))
    }
    img.src = url
  })
}

function RadioOption({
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
      className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-sm font-medium transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-5 flex-shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && <span className="size-2 rounded-full bg-white" />}
      </span>
      {label}
    </button>
  )
}

function Question({
  number,
  label,
  value,
  options,
  onChange,
}: {
  number: number
  label: string
  value: string
  options: ReadonlyArray<{ value: string; label: string }>
  onChange: (v: string) => void
}) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
          {number}
        </span>
        <span className="font-semibold text-neutral-800">{label}</span>
      </div>
      <div className="space-y-2">
        {options.map((opt) => (
          <RadioOption
            key={opt.value}
            selected={value === opt.value}
            label={opt.label}
            onChange={() => onChange(opt.value)}
          />
        ))}
      </div>
    </div>
  )
}

// Figma Make `HealthAssessmentModal`: a six-question daily checklist + optional
// notes/photos, then an "Assessment Result" screen with the derived risk band,
// indicators and recommendation. Persists through the real
// `/api/health-assessments` endpoint.
export function HealthAssessmentModal({
  breeding,
  sow,
  onClose,
  onSaved,
  onViewHistory,
  previousAssessment,
}: Props) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const [step, setStep] = useState<Step>('checklist')
  const [form, setForm] = useState<AssessmentForm>(EMPTY_ASSESSMENT_FORM)
  const [saved, setSaved] = useState<HealthAssessment | null>(null)
  const [photos, setPhotos] = useState<string[]>([])
  const [photoLoading, setPhotoLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [actionTaken, setActionTaken] = useState('')
  const [actionTakenSaved, setActionTakenSaved] = useState(false)
  const [savingAction, setSavingAction] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const day = gestationDayOf(breeding.breedingDate)
  const preview = calculateAssessmentRisk(form)
  const complete = isAssessmentComplete(form)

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

  function setField(key: keyof AssessmentForm, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit() {
    if (!complete || submitting) return
    setSubmitting(true)
    try {
      const assessment = await healthAssessmentApi.create({
        breedingId: breeding.id,
        appetite: form.appetite as Exclude<AssessmentForm['appetite'], ''>,
        activityLevel: form.activityLevel as Exclude<
          AssessmentForm['activityLevel'],
          ''
        >,
        movement: form.movement as Exclude<AssessmentForm['movement'], ''>,
        physicalCondition: form.physicalCondition as Exclude<
          AssessmentForm['physicalCondition'],
          ''
        >,
        behavior: form.behavior as Exclude<AssessmentForm['behavior'], ''>,
        otherSigns: form.otherSigns as Exclude<AssessmentForm['otherSigns'], ''>,
        notes: form.notes.trim() || undefined,
        photos: photos.length > 0 ? photos : undefined,
      })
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

  async function handleSaveAction() {
    if (!saved || !actionTaken.trim() || savingAction) return
    setSavingAction(true)
    try {
      const updated = await healthAssessmentApi.update(saved.id, {
        actionTaken: actionTaken.trim(),
      })
      setSaved(updated)
      setActionTakenSaved(true)
      onSaved(updated)
      toast.success(t('actionRecorded'))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveAction'),
      )
    } finally {
      setSavingAction(false)
    }
  }

  const cfg = saved ? RISK_STYLES[saved.riskLevel] : null
  const previousCfg = previousAssessment
    ? RISK_STYLES[previousAssessment.riskLevel]
    : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="z-10 flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            {step === 'result' && (
              <button
                type="button"
                onClick={() => setStep('checklist')}
                className="-ml-2 rounded-full p-2 hover:bg-neutral-100"
                aria-label={t('backToChecklist')}
              >
                <ChevronLeft className="size-5" />
              </button>
            )}
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">
                {step === 'checklist' ? t('healthAssessmentTitle') : t('assessmentResultTitle')}
              </h2>
              <p className="text-xs text-neutral-500">
                {breeding.sowNumber} · {t('gestationDayInline', { day })}
              </p>
            </div>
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
                {previousAssessment.riskIndicators.length > 0 && (
                  <p className="text-xs text-neutral-600">
                    {previousAssessment.riskIndicators.join(' · ')}
                  </p>
                )}
                {previousAssessment.actionTaken && (
                  <div className="mt-2 border-t border-neutral-200 pt-2">
                    <span className="text-xs font-semibold text-neutral-500">
                      {t('actionTakenColon')}
                    </span>
                    <span className="text-xs text-neutral-700">
                      {previousAssessment.actionTaken}
                    </span>
                    {previousAssessment.actionTakenBy && (
                      <span className="ml-1 text-xs text-neutral-400">
                        {t('byName', { name: previousAssessment.actionTakenBy })}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Sow info summary */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-emerald-900">
                    {breeding.sowNumber}
                    {sow?.breed ? ` — ${sow.breed}` : ''}
                  </div>
                  <div className="mt-1 text-sm text-emerald-700">
                    {t('gestationDayInline', { day })}
                  </div>
                  <div className="text-sm text-emerald-700">
                    {t('expectedFarrowingInline', {
                      date: formatDate(breeding.expectedFarrowingDate),
                    })}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-emerald-600">{t('assessmentDate')}</div>
                  <div className="text-sm font-semibold text-emerald-900">
                    {formatDate(getTodayString())}
                  </div>
                </div>
              </div>
            </div>

            {/* Questions */}
            {ASSESSMENT_QUESTIONS.map((q, i) => (
              <Question
                key={q.key}
                number={i + 1}
                label={t(q.labelKey)}
                value={form[q.key]}
                options={q.options.map((opt) => ({ value: opt.value, label: t(opt.labelKey) }))}
                onChange={(v) => setField(q.key, v)}
              />
            ))}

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
                      <img
                        src={photo}
                        alt={t('assessmentPhotoAlt', { n: index + 1 })}
                        className="h-full w-full object-cover"
                      />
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

            <button
              type="button"
              disabled={!complete || submitting}
              onClick={handleSubmit}
              className="w-full rounded-xl bg-emerald-600 py-4 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {submitting ? t('savingEllipsis') : t('submitAssessment')}
            </button>

            {!complete && (
              <p className="-mt-3 text-center text-xs text-neutral-400">
                {t('answerAllQuestions')}
              </p>
            )}
            {complete && (
              <p className="-mt-3 text-center text-xs text-neutral-400">
                {t('previewLabel', { label: t(RISK_STYLES[preview.riskLevel].labelKey) })}
              </p>
            )}
          </div>
        )}

        {/* Result step */}
        {step === 'result' && saved && cfg && (
          <div className="space-y-5 p-6">
            <div
              className={`flex items-center gap-4 rounded-2xl border ${cfg.bg} ${cfg.border} p-5`}
            >
              <cfg.Icon className={`size-8 ${cfg.text}`} />
              <div>
                <div className="mb-0.5 text-xs font-medium text-neutral-500">
                  {t('overallStatus')}
                </div>
                <div className={`text-2xl font-bold ${cfg.text}`}>
                  {t(cfg.labelKey)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-neutral-50 p-4 text-sm">
              <div>
                <div className="mb-0.5 text-xs text-neutral-500">{t('sow')}</div>
                <div className="font-semibold text-neutral-900">
                  {saved.sowNumber}
                </div>
              </div>
              <div>
                <div className="mb-0.5 text-xs text-neutral-500">
                  {t('gestationDayLabel')}
                </div>
                <div className="font-semibold text-neutral-900">
                  {saved.gestationDay}
                </div>
              </div>
              <div>
                <div className="mb-0.5 text-xs text-neutral-500">
                  {t('assessmentDate')}
                </div>
                <div className="font-semibold text-neutral-900">
                  {formatDate(saved.assessmentDate)}
                </div>
              </div>
              <div>
                <div className="mb-0.5 text-xs text-neutral-500">
                  {t('submittedBy')}
                </div>
                <div className="font-semibold text-neutral-900">
                  {saved.submittedByName ||
                    user?.displayName ||
                    user?.email ||
                    '—'}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-neutral-800">
                {t('riskIndicatorsLabel')}
              </div>
              {saved.riskIndicators.length > 0 ? (
                <div className="space-y-2">
                  {saved.riskIndicators.map((indicator) => (
                    <div
                      key={indicator}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${cfg.bg} ${cfg.border}`}
                    >
                      <cfg.Icon className={`size-4 flex-shrink-0 ${cfg.text}`} />
                      <span className={`text-sm ${cfg.text}`}>{indicator}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                  <CheckCircle2 className="size-4 flex-shrink-0 text-emerald-600" />
                  <span className="text-sm text-emerald-700">
                    {t('noRiskIndicatorsObserved')}
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-neutral-800">
                {t('smartRecommendation')}
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                <p className="text-sm italic leading-relaxed text-blue-900">
                  &ldquo;{saved.recommendation}&rdquo;
                </p>
              </div>
            </div>

            {/* Action Taken — captured once, then locked after saving */}
            <div className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
              <div className="text-sm font-semibold text-neutral-800">
                {t('actionTaken')}
              </div>
              <div>
                <label
                  htmlFor="assessment-action-taken"
                  className="mb-1.5 block text-xs font-medium text-neutral-500"
                >
                  {t('whatWasDone')}{' '}
                  <span className="font-normal text-neutral-400">
                    ({t('optional')})
                  </span>
                </label>
                <textarea
                  id="assessment-action-taken"
                  rows={3}
                  value={actionTaken}
                  onChange={(e) => {
                    setActionTaken(e.target.value)
                    setActionTakenSaved(false)
                  }}
                  disabled={actionTakenSaved}
                  className="w-full resize-none rounded-xl border border-neutral-300 px-3 py-2.5 text-sm transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-neutral-100 disabled:text-neutral-500"
                  placeholder={t('describeActionPlaceholder')}
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="text-xs text-neutral-500">
                  <span className="font-medium text-neutral-700">
                    {t('actionByLabel')}
                  </span>
                  {saved.submittedByName || user?.displayName || user?.email || '—'}
                </div>
                {!actionTakenSaved ? (
                  <button
                    type="button"
                    onClick={handleSaveAction}
                    disabled={!actionTaken.trim() || savingAction}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                  >
                    <Save className="size-3.5" />
                    {savingAction ? t('savingEllipsis') : t('save')}
                  </button>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3.5" />
                    {t('savedLabel')}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={onViewHistory}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-emerald-600 py-3.5 font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
              >
                <History className="size-4" />
                {t('viewHistoryButton')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-emerald-600 py-3.5 font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                {t('done')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
