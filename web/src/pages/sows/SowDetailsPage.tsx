import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { METHOD_KEYS, RESULT_KEYS, type PregnancyCheck } from '../../lib/pregnancyCheck'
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
  Syringe,
  Trash2,
  XCircle,
} from 'lucide-react'
import { EditSowModal } from '../../components/sows/EditSowModal'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { RemoveFarrowingModal } from '../../components/gestation/RemoveFarrowingModal'
import { DeleteWithCodeModal } from '../../components/ui/DeleteWithCodeModal'
import { GestationAssessmentsModal } from '../../components/sowCondition/GestationAssessmentsModal'
import { breedingApi } from '../../lib/api/breedings'
import { boarApi } from '../../lib/api/boars'
import { sowApi, type SowDeleteImpact } from '../../lib/api/sows'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { careCountsOf, careItemsOf } from '../../lib/careSummary'
import { StageCareCard } from '../../components/sows/StageCareCard'
import { CareRecordsModal } from '../../components/sows/CareRecordsModal'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { lactationOf, sowLifecycleOf, sowStageOf } from '../../lib/vaccinationTimeline'
import { SowStageChip } from '../../components/sows/SowStageChip'
import {
  LOST_REASON_KEYS,
  attemptOutcomeOf,
  daysBetweenDates,
  gestationDay,
  gestationProgress,
  gestationTagOf,
} from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import { useAuth } from '../../hooks/useAuth'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { ArchiveReason, Boar, Breeding, HealthAssessment, LitterTakenTo, Sow, VaccinationRecord } from '../../lib/types'
import { ARCHIVE_REASONS, ARCHIVE_REASON_KEY } from '../../lib/archiveReason'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { compareChronology } from '../../lib/cycles'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { IdTypeBadge } from '../../components/sows/IdentificationFields'
import { useFlash } from '../../hooks/useFlash'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { litterEndDetails, litterEndSummaryKey } from '../../lib/litterEnd'
import { LitterFixDialog } from '../../components/gestation/LitterFixDialog'

// Cycle numbers: lib/cycles.ts compareChronology (when each cycle was entered,
// breeding date as tie-breaker) — the same rule on every page. The list is
// displayed strictly by that number, highest first.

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
  const { t, language } = useLanguage()
  const flash = useFlash()
  const { user } = useAuth()

  const [sow, setSow] = useState<Sow | null>(null)
  const [breedings, setBreedings] = useState<Breeding[]>([])
  // Other sows' litters taken to her ("Got LW-21's piglets").
  const [gotPiglets, setGotPiglets] = useState<Breeding[]>([])
  // Fix litter record: which litter.
  const [fixingLitter, setFixingLitter] = useState<Breeding | null>(null)
  const [boars, setBoars] = useState<Boar[]>([])
  const [assessments, setAssessments] = useState<HealthAssessment[]>([])
  // Her vaccination / medication / practice records (all cycles).
  const [careRecords, setCareRecords] = useState<VaccinationRecord[]>([])
  // Her heat checks / scans (Reproductive History, per cycle).
  const [pregnancyChecks, setPregnancyChecks] = useState<PregnancyCheck[]>([])
  const [viewCareFor, setViewCareFor] = useState<{ breeding: Breeding; cycleNumber: number } | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showEdit, setShowEdit] = useState(false)
  // Correcting a recorded farrowing (e.g. a caretaker's mistake).
  const [editingFarrowing, setEditingFarrowing] = useState<Breeding | null>(null)
  const [removingFarrowing, setRemovingFarrowing] = useState<Breeding | null>(null)
  const [viewAssessmentsFor, setViewAssessmentsFor] = useState<Breeding | null>(
    null,
  )
  // Opened from "Sell or cull her" (after Mark as lost) or a card's "Sow
  // died?": Archive opens first (Died already picked for the latter).
  const location = useLocation()
  const archiveLaunch = location.state as { openArchive?: boolean; archiveReason?: ArchiveReason } | null
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(Boolean(archiveLaunch?.openArchive))
  /** Archive → Other: why she's leaving, typed (required). */
  const [archiveNote, setArchiveNote] = useState('')
  // Archiving while she's nursing: what happened to her piglets (her litter
  // ends with it). Sold / culled: "went with her" first.
  const [archivePiglets, setArchivePiglets] = useState<LitterTakenTo | 'died' | null>(null)
  /** "Why is she leaving?" — Archive waits until one is picked. */
  const [archiveReason, setArchiveReason] = useState<ArchiveReason | null>(archiveLaunch?.archiveReason ?? null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  // Delete with her records: what will be erased (then the code).
  const [deleteImpact, setDeleteImpact] = useState<SowDeleteImpact | null>(null)
  // "Delete cycle" on a Reproductive History card (warning + code).
  const [deletingCycle, setDeletingCycle] = useState<{ breeding: Breeding; cycleNumber: number } | null>(null)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowData, breedingList, assessmentList, boarList, careList, checkList] = await Promise.all([
        sowApi.get(id),
        breedingApi.list(),
        healthAssessmentApi.list(),
        boarApi.list(),
        // Care is extra: the page still loads if it can't be read.
        vaccinationRecordApi.list().catch(() => [] as VaccinationRecord[]),
        // So are heat checks.
        pregnancyCheckApi.list().catch(() => [] as PregnancyCheck[]),
      ])
      setCareRecords(careList.filter((r) => r.sowId === id))
      setPregnancyChecks((checkList ?? []).filter((c) => c.sowId === id))
      setSow(sowData)
      setBreedings(breedingList.filter((b) => b.sowId === id))
      setGotPiglets(breedingList.filter((b) => b.litterTakenSowId === id && b.weanedOn))
      setAssessments(assessmentList.filter((a) => a.sowId === id))
      setBoars(boarList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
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

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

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

  const today = getTodayString()
  // The cycle whose care is still to do: her confirmed pregnancy (In
  // Gestation) or her litter (After Farrowing). Every other cycle is history.
  const lifecycle = sowLifecycleOf(breedings, today)
  const currentCareBreedingId = lifecycle.status === 'none' ? null : (lifecycle.breeding?.id ?? null)
  const stageCare = useMemo(() => {
    const stage = sowStageOf(breedings, today)
    if (stage === 'awaiting') return { kind: 'awaiting' as const }
    const breeding = lifecycle.breeding
    if ((stage !== 'gestation' && stage !== 'lactating') || !breeding) return null
    const all = careItemsOf(careRecords, breeding, today)
    if (stage === 'gestation') {
      const day = gestationDay(breeding.breedingDate)
      return {
        kind: 'card' as const,
        stage,
        items: all.filter((i) => i.group === 'before'),
        line: `${t('dayXofY', { day, total: breeding.gestationDays })} · ${t('expectedFarrowingLabel')} ${formatDisplayDate(breeding.expectedFarrowingDate, language)}`,
      }
    }
    const lactation = lactationOf(breedings, today)
    return {
      kind: 'card' as const,
      stage,
      items: all.filter((i) => i.group !== 'before'),
      line: lactation
        ? `${t('dayXofY', { day: lactation.day, total: lactation.total })} · ${t('weaningOnLabel', { date: formatDisplayDate(lactation.weaningDate, language) })}`
        : '',
    }
  }, [breedings, careRecords, today, lifecycle.breeding, t, language])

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
    flash('[data-flash-target="sow-info"]', t('flashUpdated'))
  }

  async function handleArchive() {
    if (!sow || !archiveReason) return
    setBusy(true)
    try {
      // Nursing: her litter ends first (today), with where the piglets went.
      const nursing = breedings.find((b) => b.completed && b.farrowingDate && !b.weanedOn)
      if (nursing && archivePiglets) {
        await breedingApi.wean(nursing.id, {
          weanedOn: getTodayString(),
          reason: archivePiglets === 'died' ? 'died' : 'fostered',
          takenTo: archivePiglets === 'died' ? null : archivePiglets,
          why: archiveReason === 'died' ? 'sow-died' : null,
        })
      }
      await sowApi.update(sow.id, {
        archived: true,
        archiveReason,
        ...(archiveReason === 'other' ? { archiveNote: archiveNote.trim() } : {}),
      })
      toast.success(t('sowArchivedToast', { tag: sow.tagId }))
      navigate('/sows')
    } catch (error) {
      fail(error, t('couldNotArchiveSow'))
      setBusy(false)
      setShowArchiveConfirm(false)
      setArchiveReason(null)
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

  // ⋮ → Delete Sow: no records → a simple "Are you sure?"; records → the
  // counted warning with Archive instead and the code.
  async function openDelete() {
    setShowMoreMenu(false)
    if (!sow) return
    try {
      const impact = await sowApi.deleteImpact(sow.id)
      const any = impact.breedings + impact.healthChecks + impact.careRecords + impact.heatChecks + impact.openTasks
      if (any > 0) {
        setDeleteImpact(impact)
        return
      }
    } catch {
      // Couldn't count: the simple confirm (the server still protects her).
    }
    setShowDeleteConfirm(true)
  }

  async function handleDeleteWithRecords() {
    if (!sow) return
    setBusy(true)
    try {
      await sowApi.remove(sow.id, { withRecords: true })
      toast.success(t('sowDeletedSuccess'))
      navigate('/sows')
    } catch (error) {
      fail(error, t('couldNotDeleteSow'))
      setBusy(false)
    }
  }

  async function handleDeleteCycle() {
    if (!deletingCycle) return
    setBusy(true)
    try {
      await breedingApi.remove(deletingCycle.breeding.id, { withRecords: true })
      toast.success(t('cycleDeletedToast'))
      setDeletingCycle(null)
      void loadData()
    } catch (error) {
      fail(error, t('couldNotDeleteBreeding'))
    } finally {
      setBusy(false)
    }
  }

  // Extra warnings when deleting her: pregnant / waiting for her check.
  function sowDeleteNotes(impact: SowDeleteImpact): string[] {
    const notes: string[] = []
    const stage = sowStageOf(breedings, today)
    if (stage === 'gestation' && lifecycle.breeding) {
      notes.push(t('deletePregnantNote', { day: gestationDay(lifecycle.breeding.breedingDate) }))
    } else if (stage === 'awaiting') {
      notes.push(t('deleteWaitingNote'))
    }
    if (impact.openTasks > 0) notes.push(t('deleteCaretakerTasksNote', { n: impact.openTasks }))
    return notes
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
      {fixingLitter && (
        <LitterFixDialog
          breeding={fixingLitter}
          sowTag={sow.tagId}
          onClose={() => setFixingLitter(null)}
          onUpdated={(updated) => setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))}
        />
      )}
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
            {/* How she's identified, how she looks, where she is. */}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <IdTypeBadge kind="sow" type={sow.idType} pen={sow.pen} />
              {sow.idType === 'name' && sow.looks?.trim() && (
                <span data-testid="id-looks" className="text-xs text-neutral-500">· {sow.looks.trim()}</span>
              )}
              {!sow.idType && (
                <button
                  type="button"
                  data-testid="id-type-set"
                  onClick={() => setShowEdit(true)}
                  className="text-xs font-medium text-amber-700 underline-offset-2 hover:underline"
                >
                  {t('idTypeNotSetHint')}
                </button>
              )}
            </div>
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
                    data-testid="delete-sow-menu-item"
                    onClick={() => void openDelete()}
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
            {sow.archivedAt ? ` · ${formatDisplayDate(sow.archivedAt, language)}` : ''}
            {sow.archiveReason ? ` · ${t(ARCHIVE_REASON_KEY[sow.archiveReason])}` : ''}
            {sow.archiveReason === 'other' && sow.archiveNote ? `: ${sow.archiveNote}` : ''}
          </p>
        </div>
      )}

      <div className="space-y-6 px-8 py-6">
        {/* Sow Information */}
        <div data-flash-target="sow-info" className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-semibold text-neutral-900">{t('sowInformation')}</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('registrationDate')}</div>
              <div className="font-medium text-neutral-900">
                {formatDisplayDate(sow.createdAt, language)}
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
                <SowStageChip stage={sowStageOf(breedings, getTodayString())} />
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('totalFarrowings')}</div>
              <div className="font-medium text-neutral-900">{totalFarrowings}</div>
            </div>
            <div>
              <div className="mb-1 text-sm text-neutral-500">{t('previousGestation')}</div>
              <div className="font-medium text-neutral-900">
                {sow.previousGestationDays != null
                  ? t('daysLeftShort', { n: sow.previousGestationDays })
                  : t('noPreviousGestationRecord')}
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

        {/* Her care for the stage she's in now (In Gestation / After
            Farrowing); bred and awaiting her check → a note; Open → nothing. */}
        {stageCare?.kind === 'card' && (
          <StageCareCard
            sowId={sow.id}
            stage={stageCare.stage}
            stageLine={stageCare.line}
            items={stageCare.items}
            onRecordChanged={(record) =>
              setCareRecords((prev) => prev.map((r) => (r.id === record.id ? { ...record, task: record.task ?? r.task } : r)))
            }
          />
        )}
        {stageCare?.kind === 'awaiting' && (
          <div data-testid="care-awaiting-note" className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4 text-sm text-amber-800">
            {t('careAwaitingNote')}
          </div>
        )}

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
                // This cycle's care — view only once it's no longer her current one.
                const cycleCare = careItemsOf(careRecords, breeding, today, {
                  past: breeding.id !== currentCareBreedingId,
                })
                const cycleCounts = careCountsOf(cycleCare)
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
                      <div className="flex items-center gap-2">
                        {/* Correcting a recorded farrowing (Owner) — quiet,
                         *  since it's rare; Remove is inside the form. */}
                        {!isActive && breeding.farrowingDate && (
                          <button
                            type="button"
                            data-testid={`edit-farrowing-${breeding.id}`}
                            onClick={() => setEditingFarrowing(breeding)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
                          >
                            <Pencil className="size-3.5" /> {t('editFarrowingShort')}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`delete-cycle-${breeding.id}`}
                          onClick={() => setDeletingCycle({ breeding, cycleNumber })}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" /> {t('deleteCycleButton')}
                        </button>
                        {badge && (
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${badge.cls}`}
                          >
                            {t(badge.labelKey)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-xs text-neutral-500">{t('breedingDate')}</div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDisplayDate(breeding.breedingDate, language)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-neutral-500">
                          {t('expectedFarrowingLabel')}
                        </div>
                        <div className="text-sm font-medium text-neutral-900">
                          {formatDisplayDate(breeding.expectedFarrowingDate, language)}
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
                                ? formatDisplayDate(breeding.farrowingDate, language)
                                : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-neutral-500">
                              {t('actualGestationDaysLabel')}
                            </div>
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                              {breeding.actualGestationDays != null
                                ? t('daysLeftShort', { n: breeding.actualGestationDays })
                                : '—'}
                              {gestationTagOf(breeding.actualGestationDays) && (
                                <span
                                  data-testid={`gestation-tag-${breeding.id}`}
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                    gestationTagOf(breeding.actualGestationDays) === 'normal'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {t(
                                    gestationTagOf(breeding.actualGestationDays) === 'early'
                                      ? 'gestationTagEarly'
                                      : gestationTagOf(breeding.actualGestationDays) === 'late'
                                        ? 'gestationTagLate'
                                        : 'gestationTagNormal',
                                  )}
                                </span>
                              )}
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
                          {/* How her litter ended: weaned, all died, gone early (or, older, moved). */}
                          {breeding.weanedOn && (
                            <div data-testid={`litter-ended-${breeding.id}`}>
                              <div className="text-xs text-neutral-500">{t('litterEndedLabel')}</div>
                              <div className="text-sm font-semibold text-neutral-900">
                                {t(litterEndSummaryKey(breeding.litterEndReason), {
                                  date: formatDisplayDate(breeding.weanedOn, language),
                                })}
                              </div>
                              {litterEndDetails(breeding, t) && (
                                <div className="text-xs text-neutral-500">{litterEndDetails(breeding, t)}</div>
                              )}
                              {/* Her latest litter, before she's bred again: fixable. */}
                              {!sow.archived &&
                                !breedings.some((b) => b.id !== breeding.id && b.breedingDate > (breeding.farrowingDate ?? '')) && (
                                  <button
                                    type="button"
                                    data-testid={`litter-fix-link-${breeding.id}`}
                                    onClick={() => setFixingLitter(breeding)}
                                    className="mt-0.5 text-xs font-medium text-neutral-500 underline-offset-2 hover:text-emerald-700 hover:underline"
                                  >
                                    {t('litterFixLink')}
                                  </button>
                                )}
                            </div>
                          )}
                          {/* Another sow's piglets taken to her during this litter. */}
                          {gotPiglets
                            .filter(
                              (g) =>
                                breeding.farrowingDate &&
                                g.weanedOn! >= breeding.farrowingDate &&
                                (!breeding.weanedOn || g.weanedOn! <= breeding.weanedOn),
                            )
                            .map((g) => (
                              <div key={g.id} data-testid={`got-piglets-${g.id}`}>
                                <div className="text-xs text-neutral-500">{t('litterHistGotLabel')}</div>
                                <div className="text-sm font-semibold text-neutral-900">
                                  {t('litterHistGot', { sow: g.sowNumber, date: formatDisplayDate(g.weanedOn!, language) })}
                                </div>
                              </div>
                            ))}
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

                    {(breeding.breedingAttempts.length > 1 ||
                      breeding.breedingAttempts.some((a) => a.result === 'unsuccessful')) && (
                      <div className="mb-3 rounded-xl border border-neutral-100 bg-neutral-50 p-3">
                        <div className="mb-2 text-xs font-semibold text-neutral-600">
                          {t('breedingAttemptsLabel')}
                        </div>
                        <div className="space-y-1.5">
                          {breeding.breedingAttempts.map((attempt, i) => (
                            <div key={i} data-testid={`attempt-${breeding.id}-${i}`} className="flex items-start gap-2 text-xs">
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
                                  date: formatDisplayDate(attempt.date, language),
                                })}
                                {attempt.boarId
                                  ? ` — ${boarLabel(attempt.boarId)}`
                                  : ''}
                              </span>
                              <span
                                className={`ml-auto text-right font-medium ${
                                  attempt.result === 'confirmed'
                                    ? 'text-emerald-600'
                                    : attempt.result === 'unsuccessful'
                                      ? 'text-red-500'
                                      : 'text-amber-600'
                                }`}
                              >
                                {(() => {
                                  // "Not pregnant" (never took) ≠ "Pregnancy lost" (she was pregnant).
                                  const out = attemptOutcomeOf(attempt)
                                  if (out.kind === 'pregnant') return t('attemptPregnant')
                                  if (out.kind === 'waiting') return t('attemptWaiting')
                                  if (out.kind === 'not-pregnant')
                                    return t(attempt.reason === 'heat-seen' ? 'attemptNotPregnantHeat' : 'attemptNotPregnant')
                                  return `${t('attemptLost', {
                                    day: out.day ?? 0,
                                    date: formatDisplayDate(attempt.lostDate!, language),
                                    reason: t(LOST_REASON_KEYS[attempt.lostReason ?? 'other'] ?? 'lostReasonOther'),
                                  })}${attempt.lostNote ? ` — ${attempt.lostNote}` : ''}`
                                })()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {breeding.decidedBy && breeding.pregnancyStatus !== 'pending' && (
                      <p data-testid={`cycle-decided-by-${breeding.id}`} className="mb-2 text-xs text-neutral-600">
                        {t(breeding.pregnancyStatus === 'unsuccessful' ? 'unsuccessfulByLine' : 'confirmedByLine', {
                          name:
                            breeding.decidedBy.userId && breeding.decidedBy.userId === user?.uid
                              ? t('decidedByYouName')
                              : `${breeding.decidedBy.name} (${breeding.decidedBy.role})`,
                          date: breeding.decidedBy.at ? formatDisplayDate(breeding.decidedBy.at.slice(0, 10), language) : '—',
                        })}
                      </p>
                    )}

                    {pregnancyChecks.some((c) => c.breedingId === breeding.id) && (
                      <div
                        data-testid={`cycle-heat-checks-${breeding.id}`}
                        className="mb-3 rounded-xl border border-neutral-100 bg-neutral-50 p-3"
                      >
                        <div className="mb-2 text-xs font-semibold text-neutral-600">{t('heatChecksLabel')}</div>
                        <div className="space-y-1.5">
                          {pregnancyChecks
                            .filter((c) => c.breedingId === breeding.id)
                            .map((c) => (
                              <div key={c.id} className="flex items-center gap-2 text-xs text-neutral-700">
                                <span
                                  className={`size-1.5 flex-shrink-0 rounded-full ${
                                    c.result === 'heat' || c.result === 'not-pregnant' ? 'bg-red-500' : 'bg-emerald-500'
                                  }`}
                                />
                                <span>
                                  {formatDisplayDate(c.checkDate, language)} · {t('heatCheckDayLine', { day: c.day })} ·{' '}
                                  <span className="font-medium">{t(RESULT_KEYS[c.result])}</span> · {t(METHOD_KEYS[c.method])} ·{' '}
                                  {c.checkedByUid && c.checkedByUid === user?.uid
                                    ? t('heatCheckByYou')
                                    : t('heatCheckByLine', { name: c.checkedByName })}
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

                    {/* This cycle's care, at a glance */}
                    {cycleCounts.total > 0 && (
                      <p data-testid={`cycle-care-${breeding.id}`} className="mt-1 text-xs text-neutral-600">
                        <Syringe className="mr-1 inline size-3.5 text-neutral-400" />
                        {t('careCycleSummary', { done: cycleCounts.done, total: cycleCounts.total })}
                        {cycleCounts.missed > 0 && ` · ${t('careMissedCount', { n: cycleCounts.missed })}`}
                      </p>
                    )}

                    {/* View Health Assessments / Care Records — this cycle only */}
                    <div className="mt-1 grid grid-cols-1 gap-2 border-t border-neutral-100 pt-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setViewAssessmentsFor(breeding)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
                      >
                        <ClipboardList className="size-3.5 flex-shrink-0 text-neutral-500" />
                        {t('viewHealthAssessments')}
                      </button>
                      <button
                        type="button"
                        data-testid={`view-care-${breeding.id}`}
                        onClick={() => setViewCareFor({ breeding, cycleNumber })}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
                      >
                        <Syringe className="size-3.5 flex-shrink-0 text-neutral-500" />
                        {t('viewCareRecords')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {editingFarrowing && (
        <FarrowingResultModal
          breeding={editingFarrowing}
          editMode
          onClose={() => setEditingFarrowing(null)}
          onSaved={() => {
            setEditingFarrowing(null)
            void loadData()
          }}
          onRemove={
            // Only her latest cycle (bred again since: it stays).
            breedings.some((o) => o.id !== editingFarrowing.id && o.breedingDate > editingFarrowing.breedingDate)
              ? undefined
              : () => {
                  setRemovingFarrowing(editingFarrowing)
                  setEditingFarrowing(null)
                }
          }
        />
      )}

      {removingFarrowing && (
        <RemoveFarrowingModal
          breeding={removingFarrowing}
          doneLitterCare={
            careRecords.filter(
              (r) =>
                r.breedingId === removingFarrowing.id &&
                r.completed &&
                Boolean(removingFarrowing.farrowingDate) &&
                (r.completedDate ?? '') >= removingFarrowing.farrowingDate!,
            ).length
          }
          onClose={() => setRemovingFarrowing(null)}
          onFixDate={() => {
            setEditingFarrowing(removingFarrowing)
            setRemovingFarrowing(null)
          }}
          onRemoved={() => {
            setRemovingFarrowing(null)
            void loadData()
          }}
        />
      )}

      {showEdit && (
        <EditSowModal
          sow={sow}
          onClose={() => setShowEdit(false)}
          onUpdated={handleUpdated}
        />
      )}

      {viewCareFor && (
        <CareRecordsModal
          cycleNumber={viewCareFor.cycleNumber}
          items={careItemsOf(careRecords, viewCareFor.breeding, today, {
            past: viewCareFor.breeding.id !== currentCareBreedingId,
          })}
          onClose={() => setViewCareFor(null)}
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
        <ConfirmDialog
          icon={Archive}
          tone="amber"
          title={t('archiveSowTitle')}
          message={t('archiveSowDescription')}
          cancelLabel={t('cancel')}
          confirmLabel={t('archive')}
          confirmTestId="archive-confirm"
          busy={busy}
          confirmDisabled={
            !archiveReason ||
            (archiveReason === 'other' && !archiveNote.trim()) ||
            (breedings.some((b) => b.completed && b.farrowingDate && !b.weanedOn) && !archivePiglets)
          }
          onCancel={() => {
            setShowArchiveConfirm(false)
            setArchiveReason(null)
            setArchivePiglets(null)
            setArchiveNote('')
          }}
          onConfirm={handleArchive}
        >
          {/* Pregnant / waiting for her check: archiving ends it. */}
          {(() => {
            const active = breedings.find((b) => !b.completed)
            if (!active || !sow || active.pregnancyStatus === 'unsuccessful') return null
            const text =
              active.pregnancyStatus === 'confirmed'
                ? t('archivePregnantWarning', {
                    sow: sow.tagId,
                    n: Math.max(0, daysBetweenDates(active.breedingDate, today)),
                  })
                : t('archivePendingWarning', { sow: sow.tagId })
            return (
              <p
                data-testid="archive-pregnant-warning"
                className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-800"
              >
                {text}
              </p>
            )
          })()}
          {/* Why is she leaving? — kept in her history. */}
          <p className="mb-2 mt-4 text-sm font-semibold text-neutral-800">{t('archiveWhyTitle')}</p>
          <div className="grid grid-cols-2 gap-2">
            {ARCHIVE_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                data-testid={`archive-reason-${reason}`}
                aria-pressed={archiveReason === reason}
                onClick={() => {
                  setArchiveReason(reason)
                  setArchivePiglets(reason === 'sold' || reason === 'culled' ? 'with-her' : null)
                }}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                  archiveReason === reason
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {t(ARCHIVE_REASON_KEY[reason])}
              </button>
            ))}
          </div>
          {/* Other: why she's leaving, in the farmer's words (required). */}
          {archiveReason === 'other' && (
            <div className="mt-3">
              <label htmlFor="archive-note" className={`mb-1.5 block text-sm font-medium text-neutral-700 ${REQUIRED_MARK}`}>
                {t('archiveOtherLabel')}
              </label>
              <textarea
                id="archive-note"
                data-testid="archive-note"
                rows={2}
                maxLength={120}
                value={archiveNote}
                onChange={(e) => setArchiveNote(e.target.value)}
                placeholder={t('archiveOtherPlaceholder')}
                className="w-full resize-y rounded-xl border border-neutral-300 px-3 py-2.5 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}
          {/* Nursing: what happened to her piglets — her litter ends too. */}
          {(() => {
            const nursing = breedings.find((b) => b.completed && b.farrowingDate && !b.weanedOn)
            if (!nursing || !archiveReason) return null
            const options: { value: LitterTakenTo | 'died'; key: TranslationKey }[] = [
              ...(archiveReason === 'sold' || archiveReason === 'culled'
                ? [{ value: 'with-her' as const, key: 'litterTakenWithHer' as const }]
                : []),
              { value: 'bottle', key: 'litterTakenBottle' },
              { value: 'sow', key: 'litterTakenSow' },
              { value: 'farm', key: 'litterTakenFarm' },
              { value: 'died', key: 'litterEndDied' },
            ]
            return (
              <div data-testid="archive-piglets">
                <p className="mb-1 mt-4 text-sm font-semibold text-neutral-800">{t('archivePigletsQuestion')}</p>
                <p className="mb-2 text-xs text-neutral-500">
                  {t('archiveNursingSub', {
                    n: nursing.bornAlive ?? 0,
                    day: Math.max(0, daysBetweenDates(nursing.farrowingDate!, today)),
                  })}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {options.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      data-testid={`archive-piglets-${o.value}`}
                      aria-pressed={archivePiglets === o.value}
                      onClick={() => setArchivePiglets(o.value)}
                      className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                        archivePiglets === o.value
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      {t(o.key)}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-neutral-500">{t('archiveLitterEnds')}</p>
              </div>
            )
          })()}
        </ConfirmDialog>
      )}

      {deleteImpact && sow && (
        <DeleteWithCodeModal
          title={t('deleteSowAllTitle', { tag: sow.tagId })}
          intro={t('deleteErasedForever')}
          items={[
            ...(deleteImpact.breedings > 0
              ? [t('deleteLineBreedings', { n: deleteImpact.breedings, f: deleteImpact.farrowings })]
              : []),
            ...(deleteImpact.heatChecks > 0 ? [t('deleteLineHeatChecks', { n: deleteImpact.heatChecks })] : []),
            ...(deleteImpact.healthChecks > 0 ? [t('deleteLineHealthChecks', { n: deleteImpact.healthChecks })] : []),
            ...(deleteImpact.careRecords > 0 ? [t('deleteLineCareRecords', { n: deleteImpact.careRecords })] : []),
          ]}
          notes={sowDeleteNotes(deleteImpact)}
          hint={t('deleteSowAllHint')}
          busy={busy}
          onConfirm={() => void handleDeleteWithRecords()}
          onClose={() => setDeleteImpact(null)}
          onArchiveInstead={
            sow.archived
              ? undefined
              : () => {
                  setDeleteImpact(null)
                  setShowArchiveConfirm(true)
                }
          }
        />
      )}

      {deletingCycle && (() => {
        const b = deletingCycle.breeding
        const count = (n: number, key: TranslationKey) => (n > 0 ? [t(key, { n })] : [])
        return (
          <DeleteWithCodeModal
            title={t('deleteCycleTitle', { n: deletingCycle.cycleNumber })}
            intro={t('deleteCycleIntro', { date: formatDisplayDate(b.breedingDate, language) })}
            items={[
              t('deleteLineBreeding'),
              ...(b.farrowingDate
                ? [t('deleteLineFarrowing', { date: formatDisplayDate(b.farrowingDate, language), n: b.totalBorn ?? 0 })]
                : []),
              ...count(pregnancyChecks.filter((c) => c.breedingId === b.id).length, 'deleteLineHeatChecks'),
              ...count(assessments.filter((a) => a.breedingId === b.id).length, 'deleteLineHealthChecks'),
              ...count(careRecords.filter((r) => r.breedingId === b.id).length, 'deleteLineCareRecords'),
            ]}
            notes={b.completed ? [] : [t('deleteCycleCurrentNote')]}
            hint={t('deleteCycleHint')}
            busy={busy}
            onConfirm={() => void handleDeleteCycle()}
            onClose={() => setDeletingCycle(null)}
          />
        )
      })()}

      {showDeleteConfirm && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteSowTitle')}
          message={t('deleteSowPermanentWarning')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busy}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  )
}
