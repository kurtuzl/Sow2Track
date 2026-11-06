import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { METHOD_KEYS, RESULT_KEYS, type PregnancyCheck } from '../../lib/pregnancyCheck'
import { toast } from 'sonner'
import {
  Archive,
  ArrowLeft,
  HeartCrack,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  MoreHorizontal,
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
import { breedingApi, type LitterEndInput } from '../../lib/api/breedings'
import { PregnancyLostModal } from '../../components/gestation/PregnancyLostModal'
import { LitterEndWindow } from '../../components/gestation/LitterEndWindow'
import { SowWithPigletIcon } from '../../components/icons/PigIcons'
import { boarApi } from '../../lib/api/boars'
import { sowApi, type SowDeleteImpact } from '../../lib/api/sows'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { careCountsOf, careItemsOf } from '../../lib/careSummary'
import { StageCareCard } from '../../components/sows/StageCareCard'
import { SowNowCard } from '../../components/sows/SowNowCard'
import { caretakerApi } from '../../lib/api/caretakers'
import { getMyProfile } from '../../lib/api/users'
import type { OpenHeatTask } from '../../lib/pregnancyCheck'
import { CareRecordsModal } from '../../components/sows/CareRecordsModal'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { sowLifecycleOf, sowStageOf } from '../../lib/vaccinationTimeline'
import {
  LOST_REASON_KEYS,
  attemptOutcomeOf,
  gestationDay,
  gestationTagOf,
} from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import { useAuth } from '../../hooks/useAuth'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { ArchiveReason, Boar, Breeding, Caretaker, HealthAssessment, LostReason, Sow, VaccinationRecord } from '../../lib/types'
import { ARCHIVE_REASON_KEY, archiveLine } from '../../lib/archiveReason'
import { ArchiveSowDialog } from '../../components/sows/ArchiveSowDialog'
import { compareChronology } from '../../lib/cycles'
import { cycleStatusOf } from '../../lib/cycleStatus'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { IdTypeBadge } from '../../components/sows/IdentificationFields'
import { useFlash } from '../../hooks/useFlash'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { litterEndDetails, litterEndSummaryKey } from '../../lib/litterEnd'
import { farmPens } from '../../lib/pens'
import { LitterFixDialog } from '../../components/gestation/LitterFixDialog'

// Cycle numbers: lib/cycles.ts compareChronology (when each cycle was entered,
// breeding date as tie-breaker) — the same rule on every page. The list is
// displayed strictly by that number, highest first.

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
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  // Delete with her records: what will be erased (then the code).
  const [deleteImpact, setDeleteImpact] = useState<SowDeleteImpact | null>(null)
  // "Delete cycle" on a Reproductive History card (warning + code).
  const [deletingCycle, setDeletingCycle] = useState<{ breeding: Breeding; cycleNumber: number } | null>(null)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  // Her history: older cycles opened by tap; the cycle whose ⋮ is open.
  const [openCycles, setOpenCycles] = useState<Set<string>>(new Set())
  const [cycleMenu, setCycleMenu] = useState<string | null>(null)
  // ⋮ → Archive / Sow died? (Died already picked).
  const [archivePreset, setArchivePreset] = useState<ArchiveReason | null>(archiveLaunch?.archiveReason ?? null)
  // The Now card: who can be given work, her open Heat Check tasks, and the
  // heat check reminder setting.
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [openHeatTasks, setOpenHeatTasks] = useState<OpenHeatTask[]>([])
  const [heatRemindersOn, setHeatRemindersOn] = useState<boolean | undefined>(undefined)
  const [heatReminderHour, setHeatReminderHour] = useState<number | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  // ⋮ "Pregnancy lost?" (pregnant) / "Record weaning" (nursing) — the same
  // windows as her gestation card's.
  const [losing, setLosing] = useState<Breeding | null>(null)
  const [endingLitter, setEndingLitter] = useState<Breeding | null>(null)
  // The farm's pens — asked when she goes back after farrowing.
  const [pens, setPens] = useState<string[]>([])

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowData, breedingList, assessmentList, boarList, careList, checkList, caretakerList, profile] = await Promise.all([
        sowApi.get(id),
        breedingApi.list(),
        healthAssessmentApi.list(),
        boarApi.list(),
        // Care is extra: the page still loads if it can't be read.
        vaccinationRecordApi.list().catch(() => [] as VaccinationRecord[]),
        // So are heat checks (and her open Heat Check tasks).
        pregnancyCheckApi.overview().catch(() => ({ checks: [] as PregnancyCheck[], openTasks: [] as OpenHeatTask[] })),
        // The Now card's extras: who can be given work, the reminder setting.
        caretakerApi.list().catch(() => null),
        getMyProfile().catch(() => null),
      ])
      // The farm's pens (extra: the page loads without them).
      void sowApi
        .list()
        .then((all) => setPens(farmPens(all.filter((x) => !x.archived).map((x) => x.pen))))
        .catch(() => {})
      if (caretakerList) setCaretakers(caretakerList)
      if (profile) {
        setHeatRemindersOn(profile.user.notificationSettings?.heatCheckReminders !== false)
        setHeatReminderHour(profile.user.notificationSettings?.heatCheckReminderHour)
      }
      setCareRecords(careList.filter((r) => r.sowId === id))
      setPregnancyChecks((checkList?.checks ?? []).filter((c) => c.sowId === id))
      setOpenHeatTasks((checkList?.openTasks ?? []).filter((o) => o.sowId === id))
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

  useEffect(() => {
    if (!cycleMenu) return
    function onClick(event: MouseEvent) {
      if (!(event.target as HTMLElement).closest('[role="menu"], [aria-haspopup="menu"]')) setCycleMenu(null)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [cycleMenu])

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
      return {
        kind: 'card' as const,
        stage,
        items: all.filter((i) => i.group === 'before'),
      }
    }
    return {
      kind: 'card' as const,
      stage,
      items: all.filter((i) => i.group !== 'before'),
    }
  }, [breedings, careRecords, today, lifecycle.breeding])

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
  // Her latest farrowing in Sow2Track; none → what the Owner typed at
  // registration (her history before Sow2Track).
  const lastFarrowing =
    [...breedings]
      .filter((b) => b.completed && b.farrowingDate)
      .sort((a, b) => (b.farrowingDate ?? '').localeCompare(a.farrowingDate ?? ''))[0] ?? null
  const facts: { label: string; value: string; muted?: boolean; note?: string; testId: string }[] = sow
    ? [
        { label: t('factRegistered'), value: formatDisplayDate(sow.createdAt, language), testId: 'fact-registered' },
        sow.weight
          ? { label: t('weight'), value: `${sow.weight} kg`, testId: 'fact-weight' }
          : { label: t('weight'), value: t('factNotAdded'), muted: true, testId: 'fact-weight' },
        { label: t('factFarrowings'), value: String(totalFarrowings), testId: 'fact-farrowings' },
        lastFarrowing?.bornAlive != null
          ? { label: t('factLastLitter'), value: t('factBornAlive', { n: lastFarrowing.bornAlive }), testId: 'fact-last-litter' }
          : {
              label: t('factLastLitter'),
              value: t(sow.previousGestationDays != null || totalFarrowings > 0 ? 'factNotRecorded' : 'factFirstPregnancy'),
              muted: true,
              testId: 'fact-last-litter',
            },
        lastFarrowing?.actualGestationDays != null
          ? { label: t('factLastGestation'), value: t('daysLeftShort', { n: lastFarrowing.actualGestationDays }), testId: 'fact-last-gestation' }
          : sow.previousGestationDays != null
            ? {
                label: t('factLastGestation'),
                value: t('daysLeftShort', { n: sow.previousGestationDays }),
                note: t('factFromRegistration'),
                testId: 'fact-last-gestation',
              }
            : { label: t('factLastGestation'), value: t('factFirstPregnancy'), muted: true, testId: 'fact-last-gestation' },
      ]
    : []

  /** An older cycle in one line: "Farrowed Feb 26, 2026 · 11 born alive · weaned". */
  function cycleLineOf(b: Breeding): string {
    const st = cycleStatusOf(b, today)
    if (!b.completed) return `${t('nowBredTick', { date: formatDisplayDate(b.breedingDate, language) })} · ${t(st.key)}`
    return [
      b.farrowingDate ? t('nowFarrowedTick', { date: formatDisplayDate(b.farrowingDate, language) }) : null,
      b.bornAlive != null ? t('factBornAlive', { n: b.bornAlive }) : null,
      t(st.key).charAt(0).toLowerCase() + t(st.key).slice(1),
    ]
      .filter(Boolean)
      .join(' · ')
  }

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

  // Archived: back to the list, with Undo on the message (everything back).
  function handleArchived(undo: () => Promise<Sow>) {
    if (!sow) return
    const tag = sow.tagId
    toast.success(t('sowArchivedToast', { tag }), {
      duration: 10000,
      action: {
        label: t('undoAction'),
        onClick: () =>
          void undo()
            .then((restored) => {
              toast.success(t('archiveUndone', { tag }))
              navigate(`/sows/${restored.id}`, { replace: true })
            })
            .catch((error) => fail(error, t('couldNotRestoreSow'))),
      },
    })
    navigate('/sows')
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

  // ⋮ "Pregnancy lost?": same as her gestation card — Undo puts it back.
  async function handleLost(input: { lostDate: string; reason: LostReason; note?: string; backPen?: string }): Promise<boolean> {
    if (!losing || !sow) return false
    const lostId = losing.id
    try {
      await breedingApi.markLost(lostId, input)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding'))
      return false
    }
    setLosing(null)
    toast.success(t('pregnancyLostToast', { sow: sow.tagId }), {
      duration: 10000,
      action: {
        label: t('undoAction'),
        onClick: () =>
          void breedingApi
            .undoLost(lostId)
            .then(() => toast.success(t('lostUndone', { sow: sow.tagId })))
            .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding')))
            .finally(() => void loadData(true)),
      },
    })
    void loadData(true)
    return true
  }

  // ⋮ "Record weaning": her litter ends (weaned / all died / gone early) —
  // same as her After farrowing card; Undo makes her nursing again.
  async function handleLitterEnd(input: LitterEndInput): Promise<boolean> {
    if (!endingLitter || !sow) return false
    const id = endingLitter.id
    try {
      await breedingApi.wean(id, input)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      return false
    }
    setEndingLitter(null)
    toast.success(`${t('litterSavedFor', { sow: sow.tagId })} ${t('litterHeatLine')}`, {
      duration: 10000,
      action: {
        label: t('undoAction'),
        onClick: () =>
          void breedingApi
            .clearWean(id)
            .then(() => toast.success(t('weanUndone', { sow: sow.tagId })))
            .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning')))
            .finally(() => void loadData(true)),
      },
    })
    void loadData(true)
    return true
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

  /** One cycle of her history, opened. [latest]: her newest (open by default). */
  function renderCycle(breeding: Breeding, cycleNumber: number, latest: boolean) {
    const status = cycleStatusOf(breeding, today)
    const menuOpen = cycleMenu === breeding.id
    const canFixLitter =
      Boolean(breeding.weanedOn) &&
      !sow!.archived &&
      !breedings.some((b) => b.id !== breeding.id && b.breedingDate > (breeding.farrowingDate ?? ''))
    const isActive = !breeding.completed
    // This cycle's care — view only once it's no longer her current one.
    const cycleCare = careItemsOf(careRecords, breeding, today, {
      past: breeding.id !== currentCareBreedingId,
    })
    const cycleCounts = careCountsOf(cycleCare)

    return (
      <div
        key={breeding.id}
        data-testid={`cycle-${breeding.id}`}
        className={`rounded-[14px] border p-4 ${latest ? 'border-neutral-200 bg-white' : 'border-neutral-100 bg-neutral-50/60'}`}
      >
        <div className="mb-3 flex items-center gap-2.5">
          <h3 className="flex-1 text-[15px] font-semibold text-neutral-900">
            {latest
              ? t(
                      (isActive && breeding.pregnancyStatus !== 'unsuccessful') || status.key === 'cycleStatusNursing'
                        ? 'cycleNow'
                        : 'cycleLatest',
                      { n: cycleNumber },
                    )
              : t('cycleNumber', { n: cycleNumber })}
          </h3>
          <span data-testid={`cycle-status-${breeding.id}`} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.cls}`}>
            <span className={`size-[7px] rounded-full ${status.dot}`} />
            {t(status.key)}
          </span>
          <div className="relative">
            <button
              type="button"
              data-testid={`cycle-menu-${breeding.id}`}
              aria-label={t('cycleActions')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setCycleMenu(menuOpen ? null : breeding.id)}
              className="flex size-[34px] items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
            >
              <MoreHorizontal className="size-4" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-full z-10 mt-1 w-48 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg">
                {!isActive && breeding.farrowingDate && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={`edit-farrowing-${breeding.id}`}
                    onClick={() => {
                      setCycleMenu(null)
                      setEditingFarrowing(breeding)
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    <Pencil className="size-4" /> {t('editFarrowingShort')}
                  </button>
                )}
                {canFixLitter && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={`litter-fix-link-${breeding.id}`}
                    onClick={() => {
                      setCycleMenu(null)
                      setFixingLitter(breeding)
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    <Pencil className="size-4" /> {t('litterFixLink')}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`delete-cycle-${breeding.id}`}
                  onClick={() => {
                    setCycleMenu(null)
                    setDeletingCycle({ breeding, cycleNumber })
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="size-4" /> {t('deleteCycleButton')}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                  <div className="text-xs text-neutral-500">{t('cycleWeaningLabel')}</div>
                  <div className="text-sm font-semibold text-neutral-900">
                    {t(litterEndSummaryKey(breeding.litterEndReason), {
                      date: formatDisplayDate(breeding.weanedOn, language),
                    })}
                  </div>
                  {litterEndDetails(breeding, t) && (
                    <div className="text-xs text-neutral-500">{litterEndDetails(breeding, t)}</div>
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

        {/* Her pen moves this cycle: to the farrowing pen and back. */}
        {(breeding.penMovedTo || breeding.penBackTo) && (
          <div data-testid={`cycle-pen-moves-${breeding.id}`} className="mb-2 space-y-0.5 text-xs text-neutral-600">
            {breeding.penMovedTo && (
              <p>
                🏠 {t('penMovedTo', { pen: breeding.penMovedTo, date: breeding.penMovedOn ? formatDisplayDate(breeding.penMovedOn, language) : '—' })}
              </p>
            )}
            {breeding.penBackTo && (
              <p>
                ↩ {t('penBackTo', { pen: breeding.penBackTo, date: breeding.penBackOn ? formatDisplayDate(breeding.penBackOn, language) : '—' })}
              </p>
            )}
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
            {cycleCounts.total > 0
              ? t('viewCareCount', { done: cycleCounts.done, total: cycleCounts.total }) +
                (cycleCounts.missed > 0 ? ` · ${t('careMissedCount', { n: cycleCounts.missed })}` : '')
              : t('viewCareRecords')}
          </button>
        </div>
      </div>
    )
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
    <div className="min-h-full bg-[#F6F7F5]">
      {fixingLitter && (
        <LitterFixDialog
          breeding={fixingLitter}
          sowTag={sow.tagId}
          onClose={() => setFixingLitter(null)}
          onUpdated={(updated) => setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))}
        />
      )}
      <div className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 pb-14 pt-6 sm:px-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 self-start text-sm text-neutral-700 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-4" />
          <span>{t('back')}</span>
        </button>

        {/* Header: name, breed + how she's identified; Edit and ⋮. */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-900">{sow.tagId}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              <span>{sow.breed || '—'}</span>
              {sow.idType || sow.pen?.trim() ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5">
                  <IdTypeBadge kind="sow" type={sow.idType} pen={sow.pen} />
                  {sow.idType === 'name' && sow.looks?.trim() && (
                    <span data-testid="id-looks" className="text-xs text-neutral-500">· {sow.looks.trim()}</span>
                  )}
                </span>
              ) : null}
              {!sow.idType && (
                <button
                  type="button"
                  data-testid="id-type-set"
                  onClick={() => setShowEdit(true)}
                  className="rounded-full border border-dashed border-neutral-400 bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200"
                >
                  {t('idTypeAddChip')}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Pencil className="size-4" />
              {t('edit')}
            </button>
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label={t('moreActions')}
                aria-haspopup="menu"
                aria-expanded={showMoreMenu}
                data-testid="sow-more-menu"
                className="flex size-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                <MoreVertical className="size-[18px]" />
              </button>
              {showMoreMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-10 mt-1 w-56 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg"
                >
                  {/* Pregnant: "Pregnancy lost?" — nursing: "Record weaning".
                      Awaiting her check: Not pregnant is on her Now card. */}
                  {!sow.archived && lifecycle.breeding && sowStageOf(breedings, today) === 'gestation' && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="pregnancy-lost-menu-item"
                      onClick={() => {
                        setShowMoreMenu(false)
                        setLosing(lifecycle.breeding)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <HeartCrack className="size-4" />
                      {t('pregnancyLostButton')}
                    </button>
                  )}
                  {!sow.archived && lifecycle.breeding && sowStageOf(breedings, today) === 'lactating' && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="record-weaning-menu-item"
                      onClick={() => {
                        setShowMoreMenu(false)
                        setEndingLitter(lifecycle.breeding)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <SowWithPigletIcon className="size-4" />
                      {t('recordWeaningButton')}
                    </button>
                  )}
                  {!sow.archived && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="archive-sow-menu-item"
                      onClick={() => {
                        setShowMoreMenu(false)
                        setArchivePreset(null)
                        setShowArchiveConfirm(true)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <Archive className="size-4" />
                      {t('archive')}
                    </button>
                  )}
                  {!sow.archived && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="sow-died-menu-item"
                      onClick={() => {
                        setShowMoreMenu(false)
                        setArchivePreset('died')
                        setShowArchiveConfirm(true)
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <XCircle className="size-4" />
                      {t('sowDiedLink')}
                    </button>
                  )}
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

        {/* Archived: no "now" — the banner, with Restore. */}
        {sow.archived && (
          <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-amber-200 bg-amber-50 px-5 py-3">
            <Archive className="size-4 flex-shrink-0 text-amber-600" />
            <p className="flex-1 text-sm font-medium text-amber-800">
              {t('thisSowIsArchived')}
              {sow.leftOn ? (
                // "Died Nov 3, 2026 · Sick · Found weak in the morning"
                ` · ${archiveLine(sow, t, (d) => formatDisplayDate(d, language), true)}`
              ) : (
                <>
                  {sow.archivedAt ? ` · ${formatDisplayDate(sow.archivedAt, language)}` : ''}
                  {sow.archiveReason ? ` · ${t(ARCHIVE_REASON_KEY[sow.archiveReason])}` : ''}
                  {sow.archiveReason === 'other' && sow.archiveNote ? `: ${sow.archiveNote}` : ''}
                </>
              )}
            </p>
            <button
              type="button"
              onClick={handleRestore}
              disabled={busy}
              className="flex min-h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <RotateCcw className="size-4" />
              {t('restore')}
            </button>
          </div>
        )}

        {/* Now: where she is, who does it, the one thing to do next. */}
        {!sow.archived && (
          <SowNowCard
            sow={sow}
            breedings={breedings}
            checks={pregnancyChecks}
            careRecords={careRecords}
            boars={boars}
            caretakers={caretakers}
            openHeatTasks={openHeatTasks}
            remindersOn={heatRemindersOn}
            reminderHour={heatReminderHour}
            onReminderSaved={(on, hour) => {
              setHeatRemindersOn(on)
              setHeatReminderHour(hour)
            }}
            userUid={user?.uid}
            onChanged={() => void loadData(true)}
          />
        )}

        {/* Her facts, one row. */}
        <div data-flash-target="sow-info" data-testid="sow-facts" className="rounded-[18px] border border-neutral-200/80 bg-white px-[22px] py-5">
          <div className="grid grid-cols-2 gap-y-4 sm:grid-cols-5 sm:gap-y-0">
            {facts.map((f, i) => (
              <div
                key={f.label}
                data-testid={f.testId}
                className={`flex min-w-0 flex-col gap-1 ${i > 0 ? 'sm:border-l sm:border-neutral-100 sm:pl-4' : ''} ${i > 0 && i < facts.length ? 'sm:pr-2' : ''}`}
              >
                <span className="text-xs text-neutral-500">{f.label}</span>
                <span className={`text-base ${f.muted ? 'font-medium text-neutral-400' : 'font-semibold text-neutral-900'}`}>
                  {f.value}
                  {f.note && <span className="ml-1 text-xs font-normal text-neutral-500">{f.note}</span>}
                </span>
              </div>
            ))}
          </div>
          {sow.notes && (
            <div className="mt-3.5 border-t border-neutral-100 pt-3 text-sm text-neutral-700">
              <span className="mb-0.5 block text-xs font-medium text-neutral-500">{t('notes')}</span>
              {sow.notes}
            </div>
          )}
        </div>

        {/* Her care for the stage she's in now (In Gestation / After Farrowing). */}
        {stageCare?.kind === 'card' && (
          <StageCareCard
            sowId={sow.id}
            stage={stageCare.stage}
            items={stageCare.items}
            onRecordChanged={(record) =>
              setCareRecords((prev) => prev.map((r) => (r.id === record.id ? { ...record, task: record.task ?? r.task } : r)))
            }
          />
        )}

        {/* Reproductive history: her latest cycle open, older ones one line each. */}
        <div className="flex flex-col gap-3 rounded-[18px] border border-neutral-200/80 bg-white px-[22px] py-5">
          <h2 className="text-base font-semibold text-neutral-900">{t('reproductiveHistory')}</h2>
          {reproductiveHistory.length === 0 ? (
            <p className="text-sm text-neutral-500">{t('noReproductiveHistory')}</p>
          ) : (
            reproductiveHistory.map(({ breeding, cycleNumber }, index) =>
              index === 0 || openCycles.has(breeding.id) ? (
                renderCycle(breeding, cycleNumber, index === 0)
              ) : (
                <button
                  key={breeding.id}
                  type="button"
                  data-testid={`cycle-line-${breeding.id}`}
                  onClick={() => setOpenCycles((prev) => new Set(prev).add(breeding.id))}
                  className="flex items-center gap-3 rounded-xl border border-neutral-100 bg-neutral-50 px-4 py-3 text-left text-sm hover:bg-neutral-100"
                >
                  <span className="font-semibold text-neutral-900">{t('cycleNumber', { n: cycleNumber })}</span>
                  <span className="flex-1 text-neutral-600">{cycleLineOf(breeding)}</span>
                  <ChevronRight className="size-4 text-neutral-400" />
                </button>
              ),
            )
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

      {losing && (
        <PregnancyLostModal
          breeding={losing}
          pens={pens}
          sowPen={sow?.pen ?? ''}
          onClose={() => setLosing(null)}
          onSave={handleLost}
        />
      )}
      {endingLitter && sow && (
        <LitterEndWindow
          breeding={endingLitter}
          sowTag={sow.tagId}
          pens={pens}
          sowPen={sow.pen ?? ''}
          busy={false}
          onClose={() => setEndingLitter(null)}
          onSave={handleLitterEnd}
        />
      )}
      {showArchiveConfirm && sow && (
        <ArchiveSowDialog
          sow={sow}
          breedings={breedings}
          reason={archivePreset}
          onCancel={() => setShowArchiveConfirm(false)}
          onArchived={handleArchived}
        />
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
