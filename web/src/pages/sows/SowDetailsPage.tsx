import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { EditSowModal } from '../../components/sows/EditSowModal'
import { GestationAssessmentsModal } from '../../components/sowCondition/GestationAssessmentsModal'
import { breedingApi } from '../../lib/api/breedings'
import { boarApi } from '../../lib/api/boars'
import { sowApi } from '../../lib/api/sows'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { formatDate } from '../../lib/dates'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import { useAuth } from '../../hooks/useAuth'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Boar, Breeding, HealthAssessment, Sow } from '../../lib/types'

// Parse a date string to a comparable epoch; unparseable / missing values sort
// as the oldest possible (epoch 0), matching the mobile client.
function timeValue(value: string | null | undefined): number {
  const t = value ? new Date(value).getTime() : Number.NaN
  return Number.isNaN(t) ? 0 : t
}

// Orders two breeding records oldest -> newest by the actual sequence of the
// sow's reproductive cycles: primarily the record's creation time (`createdAt`),
// which reflects the order the cycles were entered, with `breedingDate` only as
// a tie-breaker. `breedingDate` is intentionally NOT the primary key — it can be
// back-dated, so it does not reliably reflect cycle order. Used only to assign
// the chronological cycle number (Cycle #1 = the sow's first reproductive cycle,
// highest number = most recent). The list is then displayed strictly by that
// cycle number, highest first.
function compareChronology(a: Breeding, b: Breeding): number {
  const byCreated = timeValue(a.createdAt) - timeValue(b.createdAt)
  if (byCreated !== 0) return byCreated
  return timeValue(a.breedingDate) - timeValue(b.breedingDate)
}

// Active cycles carry a status badge; completed cycles show their farrowing
// result instead (matches the Figma `SowDetails` Reproductive History).
function cycleBadge(breeding: Breeding): { labelKey: TranslationKey; cls: string } | null {
  if (breeding.completed) return null
  if (breeding.pregnancyStatus === 'pending')
    return { labelKey: 'pendingConfirmation', cls: 'bg-amber-50 text-amber-700' }
  if (breeding.pregnancyStatus === 'unsuccessful')
    return { labelKey: 'unsuccessful', cls: 'bg-red-50 text-red-700' }
  return { labelKey: 'inGestation', cls: 'bg-emerald-50 text-emerald-700' }
}

export function SowDetailsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { user } = useAuth()

  const [sow, setSow] = useState<Sow | null>(null)
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [boars, setBoars] = useState<Boar[]>([])
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showEdit, setShowEdit] = useState(false)
  const [viewAssessmentsFor, setViewAssessmentsFor] = useState<Breeding | null>(
    null,
  )
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
    try {
      const [sowData, breedingList, assessmentList, boarList] = await Promise.all([
        sowApi.get(id),
        breedingApi.list(),
        healthAssessmentApi.list(),
        boarApi.list(),
      ])
      setSow(sowData)
      setBreedings(breedingList.filter((b) => b.sowId === id))
      setAssessments(assessmentList.filter((a) => a.sowId === id))
      setBoars(boarList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t('couldNotLoadSow'),
      )
      setStatus('error')
    }
  }, [id, t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (!showMoreMenu) return
    function onClick(event: MouseEvent) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [showMoreMenu])

  const reproductiveHistory = useMemo(() => {
    // Chronological cycle numbers (Cycle #1 = the sow's first breeding),
    // computed independently of the display order.
    const chronological = [...breedings].sort(compareChronology)
    const cycleNumberById = new Map(
      chronological.map((breeding, index) => [breeding.id, index + 1]),
    )
    // Display strictly by cycle number, highest first: #4 → #3 → #2 → #1.
    return breedings
      .map((breeding) => ({
        breeding,
        cycleNumber: cycleNumberById.get(breeding.id) ?? 0,
      }))
      .sort((a, b) => b.cycleNumber - a.cycleNumber)
  }, [breedings])

  const activeBreeding = useMemo(
    () => breedings.find((b) => !b.completed),
    [breedings],
  )
  const derivedStatus =
    activeBreeding?.pregnancyStatus === 'confirmed' ? 'In Gestation' : 'Open'
  const totalFarrowings = breedings.filter((b) => b.completed).length

  // Resolve a stored boarId (the boar's document id) to its human-readable
  // number; fall back to the raw value for legacy free-text records.
  const boarLabel = useCallback(
    (boarId: string) => boars.find((b) => b.id === boarId)?.boarNumber ?? boarId,
    [boars],
  )

  function fail(error: unknown, fallback: string) {
    toast.error(error instanceof Error ? error.message : fallback)
  }

  function handleUpdated(updated: Sow) {
    setSow(updated)
    setShowEdit(false)
  }

  async function handleArchive() {
    if (!sow) return
    setBusy(true)
    try {
      await sowApi.update(sow.id, { archived: true })
      toast.success(t('sowArchivedToast', { tag: sow.tagId }))
      navigate('/sows')
    } catch (error) {
      fail(error, t('couldNotArchiveSow'))
      setBusy(false)
      setShowArchiveConfirm(false)
    }
  }

  async function handleRestore() {
    if (!sow || busy) return
    setBusy(true)
    try {
      const updated = await sowApi.update(sow.id, { archived: false })
      setSow(updated)
      toast.success(t('sowRestoredToast', { tag: updated.tagId }))
    } catch (error) {
      fail(error, t('couldNotRestoreSow'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!sow) return
    setBusy(true)
    try {
      await sowApi.remove(sow.id)
      toast.success(t('sowDeletedSuccess'))
      navigate('/sows')
    } catch (error) {
      fail(error, t('couldNotDeleteSow'))
      setBusy(false)
      setShowDeleteConfirm(false)
    }
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-full items-center justify-center bg-neutral-50">
        <span
          aria-hidden="true"
          className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
        />
      </div>
    )
  }

  if (status === 'error' || !sow) {
    return (
      <div className="min-h-full bg-neutral-50 px-8 py-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>{t('back')}</span>
        </button>
        <p className="text-neutral-500">{errorMessage || t('sowNotFound')}</p>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Header band */}
      <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-4 flex items-center gap-2 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span>{t('back')}</span>
        </button>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-neutral-900">{sow.tagId}</h1>
            <p className="mt-1 text-neutral-600">{sow.breed || '—'}</p>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <Pencil className="size-4" />
              {t('edit')}
            </button>

            {sow.archived ? (
              <button
                type="button"
                onClick={handleRestore}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw className="size-4" />
                {t('restore')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowArchiveConfirm(true)}
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-600"
              >
                <Archive className="size-4" />
                {t('archive')}
              </button>
            )}

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label={t('moreActions')}
                aria-haspopup="menu"
                aria-expanded={showMoreMenu}
                className="rounded-xl p-2 text-neutral-600 transition-colors hover:bg-neutral-100"
              >
                <MoreVertical className="size-5" />
              </button>
              {showMoreMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-10 mt-1 w-40 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMoreMenu(false)
                      setShowDeleteConfirm(true)
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-sm text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-4" />
                    {t('deleteSowMenuItem')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {sow.archived && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-8 py-3">
          <Archive className="size-4 flex-shrink-0 text-amber-600" />
          <p className="text-sm font-medium text-amber-800">
            {t('thisSowIsArchived')}
            {sow.archivedAt ? ` · ${formatDate(sow.archivedAt)}` : ''}
          </p>
        </div>
      )}

      <div className="space-y-6 px-8 py-6">
        {/* Sow Information */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">{t('sowInformation')}</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('registrationDate')}</div>
              <div className="font-medium text-neutral-900">
                {formatDate(sow.createdAt)}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('weight')}</div>
              <div className="font-medium text-neutral-900">
                {sow.weight ? `${sow.weight} kg` : '—'}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('status')}</div>
              <div className="font-medium text-neutral-900">
                {t(derivedStatus === 'In Gestation' ? 'inGestation' : 'openStatus')}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('totalFarrowings')}</div>
              <div className="font-medium text-neutral-900">{totalFarrowings}</div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('gestationPeriod')}</div>
              <div className="font-medium text-neutral-900">
                {t('daysLeftShort', { n: sow.previousGestationDays ?? 114 })}
              </div>
              <div className="text-xs text-neutral-400">
                {sow.previousGestationDays != null ? t('previousRecord') : t('standard')}
              </div>
            </div>
          </div>
          {sow.notes && (
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <div className="mb-1 text-sm text-neutral-500">{t('notes')}</div>
              <div className="text-neutral-900">{sow.notes}</div>
            </div>
          )}
        </div>

        {/* Reproductive History */}
        <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">{t('reproductiveHistory')}</h2>
          {reproductiveHistory.length === 0 ? (
            <p className="text-sm text-neutral-500">{t('noReproductiveHistory')}</p>
          ) : (
            <div className="space-y-3">
              {reproductiveHistory.map(({ breeding, cycleNumber }) => {
                const badge = cycleBadge(breeding)
                const isActive = !breeding.completed
                const day = gestationDay(breeding.breedingDate)
                const progress = gestationProgress(day, breeding.gestationDays)

                return (
                  <div
                    key={breeding.id}
                    className={`rounded-xl border p-4 ${
                      isActive
                        ? 'border-neutral-200 bg-white'
                        : 'border-neutral-100 bg-neutral-50/60'
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-neutral-700">
                        {t('cycleNumber', { n: cycleNumber })}
                      </span>
                      {badge && (
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${badge.cls}`}
                        >
                          {t(badge.labelKey)}
                        </span>
                      )}
                    </div>

                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-xs text-neutral-500">{t('breedingDate')}</div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDate(breeding.breedingDate)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-neutral-500">
                          {t('expectedFarrowingLabel')}
                        </div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDate(breeding.expectedFarrowingDate)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-neutral-500">
                          {t('expectedGestationDaysLabel')}
                        </div>
                        <div className="text-sm font-medium text-neutral-900">
                          {t('daysLeftShort', { n: breeding.gestationDays })}
                        </div>
                      </div>

                      {!isActive && (
                        <>
                          <div>
                            <div className="text-xs text-neutral-500">
                              {t('actualFarrowingLabel')}
                            </div>
                            <div className="text-sm font-semibold text-neutral-900">
                              {breeding.farrowingDate
                                ? formatDate(breeding.farrowingDate)
                                : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-neutral-500">
                              {t('actualGestationDaysLabel')}
                            </div>
                            <div className="text-sm font-semibold text-neutral-900">
                              {breeding.actualGestationDays != null
                                ? t('daysLeftShort', { n: breeding.actualGestationDays })
                                : '—'}
                            </div>
                          </div>
                          {breeding.farrowedBy && (
                            <div>
                              <div className="text-xs text-neutral-500">
                                {t('farrowedByLabel')}
                              </div>
                              <div className="text-sm font-semibold text-neutral-900">
                                {breeding.farrowedBy.userId === user?.uid
                                  ? t('youLabel')
                                  : `${breeding.farrowedBy.name} (${breeding.farrowedBy.role})`}
                              </div>
                            </div>
                          )}
                          <div>
                            <div className="text-xs text-neutral-500">{t('totalBorn')}</div>
                            <div className="text-sm font-bold text-neutral-900">
                              {breeding.totalBorn ?? '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-emerald-600">{t('bornAlive')}</div>
                            <div className="text-sm font-bold text-emerald-700">
                              {breeding.bornAlive ?? '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-neutral-500">{t('stillborn')}</div>
                            <div className="text-sm font-semibold text-neutral-700">
                              {breeding.stillborn ?? 0}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-neutral-500">{t('mummified')}</div>
                            <div className="text-sm font-semibold text-neutral-700">
                              {breeding.mummified ?? 0}
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {isActive && breeding.pregnancyStatus === 'confirmed' && (
                      <div className="mb-3">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-xs text-neutral-600">
                            {t('dayXofY', { day, total: breeding.gestationDays })}
                          </span>
                          <span className="text-xs font-semibold text-emerald-600">
                            {progress}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                          <div
                            className="h-full bg-emerald-600 transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {breeding.breedingAttempts.length > 1 && (
                      <div className="mb-3 rounded-xl border border-neutral-100 bg-neutral-50 p-3">
                        <div className="mb-2 text-xs font-semibold text-neutral-600">
                          {t('breedingAttemptsLabel')}
                        </div>
                        <div className="space-y-1.5">
                          {breeding.breedingAttempts.map((attempt, i) => (
                            <div key={i} className="flex items-center gap-2 text-xs">
                              {attempt.result === 'confirmed' ? (
                                <CheckCircle2 className="size-3.5 flex-shrink-0 text-emerald-600" />
                              ) : attempt.result === 'unsuccessful' ? (
                                <XCircle className="size-3.5 flex-shrink-0 text-red-500" />
                              ) : (
                                <Clock className="size-3.5 flex-shrink-0 text-amber-500" />
                              )}
                              <span className="text-neutral-700">
                                {t('attemptLabel', {
                                  n: i + 1,
                                  date: formatDate(attempt.date),
                                })}
                                {attempt.boarId
                                  ? ` — ${boarLabel(attempt.boarId)}`
                                  : ''}
                              </span>
                              <span
                                className={`ml-auto font-medium capitalize ${
                                  attempt.result === 'confirmed'
                                    ? 'text-emerald-600'
                                    : attempt.result === 'unsuccessful'
                                      ? 'text-red-500'
                                      : 'text-amber-600'
                                }`}
                              >
                                {attempt.result}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(isActive ? breeding.notes : breeding.farrowingNotes) && (
                      <div className="border-t border-neutral-100 pt-2">
                        <div className="mb-0.5 text-xs text-neutral-500">{t('notes')}</div>
                        <div className="text-sm text-neutral-800">
                          {isActive ? breeding.notes : breeding.farrowingNotes}
                        </div>
                      </div>
                    )}

                    {/* View Health Assessments — links to this specific cycle */}
                    <div className="mt-1 border-t border-neutral-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setViewAssessmentsFor(breeding)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
                      >
                        <ClipboardList className="size-3.5 flex-shrink-0 text-neutral-500" />
                        {t('viewHealthAssessments')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {showEdit && (
        <EditSowModal
          sow={sow}
          onClose={() => setShowEdit(false)}
          onUpdated={handleUpdated}
        />
      )}

      {viewAssessmentsFor && (
        <GestationAssessmentsModal
          breeding={viewAssessmentsFor}
          cycleNumber={
            reproductiveHistory.find(
              (entry) => entry.breeding.id === viewAssessmentsFor.id,
            )?.cycleNumber ?? 0
          }
          assessments={assessments}
          onClose={() => setViewAssessmentsFor(null)}
        />
      )}

      {showArchiveConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100">
                <Archive className="size-5 text-amber-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('archiveSowTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('archiveSowDescription')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowArchiveConfirm(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleArchive}
                disabled={busy}
                className="flex-1 rounded-xl bg-amber-500 py-3 font-semibold text-white transition-colors hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('archive')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('deleteSowTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('deleteSowPermanentWarning')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleDelete}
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
