import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, History, Info, PiggyBank, Plus, Sparkles, Syringe } from 'lucide-react'
import { toast } from 'sonner'
import { vaccinationRecordApi } from '../../../lib/api/vaccinationRecords'
import { formatDate, getTodayString } from '../../../lib/dates'
import {
  canUsePigletView,
  colDateOf,
  computeGestationInfo,
  computePigletAgeInfo,
  daysBetween,
  mostRecentFarrowingOf,
  timingLabelOf,
  PIGLET_COLS,
  SOW_COLS,
} from '../../../lib/vaccinationTimeline'
import {
  pendingRecommendations,
  RECOMMENDED_PIGLET_SCHEDULE,
  RECOMMENDED_SOW_SCHEDULE,
  type RecommendedVaxItem,
} from '../../../lib/vaccinationRecommendations'
import { useLanguage } from '../../../hooks/useLanguage'
import type { Breeding, Sow, VaccinationCategory, VaccinationRecord, VaccinationRecordType } from '../../../lib/types'
import { VaxTimeline } from './VaxTimeline'
import { VaxRecordCard } from './VaxRecordCard'
import { AddEditVaxRecordModal } from './AddEditVaxRecordModal'
import { RecommendedScheduleModal } from './RecommendedScheduleModal'

interface Props {
  sows: Sow[]
  breedings: Breeding[]
  /** Pre-selects a sow (e.g. arriving from a sow's own detail page), mirrors
   *  SowConditionPage's own `focusedSowId` handling for the Assessment tab. */
  initialSowId?: string
}

interface AddingContext {
  type: VaccinationRecordType
  /** Set when opened from a timeline column's own "+ Add"; omitted for the
   *  plain "Add Record" button (no-cycle sow) or "Add Custom" footer. */
  timingKey?: string
  timingLabel?: string
  scheduledDate?: string
  /** Set when opened from a Recommended Schedule card's own "+ Add" — the
   *  Add modal pre-fills Name/Category with these, still freely editable. */
  initialName?: string
  initialCategory?: VaccinationCategory
}

/** Vaccination & Medication tab — Owner-only (the Web app is the Owner
 *  Portal). A faithful restore of the Figma prototype's `VaxSowCentricView` +
 *  `VaxTimeline` information architecture (Gestation History pill picker,
 *  Gestation Summary / Litter Info panels, the real horizontal timeline grid
 *  with its legend/today-indicator/per-slot Add/Other Records/Add Custom),
 *  now backed by the real `/api/vaccination-records` endpoints instead of
 *  localStorage. A sow with no breeding cycle at all is a deliberate,
 *  approved departure from Figma (which excludes such sows entirely): it
 *  gets a flat scheduled-date list instead of being forced into a
 *  farrowing-relative timeline it has no anchor date for (see Phase 1's
 *  `chk_vax_breeding_required_for_piglet` — only a `type: 'sow'` record may
 *  stand outside a cycle). */
export function VaccinationTab({ sows, breedings, initialSowId }: Props) {
  const { t } = useLanguage()
  const today = getTodayString()

  const [records, setRecords] = useState<VaccinationRecord[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const activeSows = useMemo(
    () => [...sows].filter((s) => !s.archived).sort((a, b) => a.tagId.localeCompare(b.tagId)),
    [sows],
  )

  // "In Gestation" = an unfinished breeding with a confirmed pregnancy — the
  // same rule Sow Details uses for its own status badge. Only a sow in
  // gestation can get NEW sow-type records (timeline "+ Add", Recommended
  // Schedule, no-cycle "Add Record"); existing records stay fully actionable,
  // and the Piglet view (a farrowed litter) is unaffected.
  const inGestationSowIds = useMemo(
    () =>
      new Set(
        breedings.filter((b) => !b.completed && b.pregnancyStatus === 'confirmed').map((b) => b.sowId),
      ),
    [breedings],
  )
  const sowsInGestation = useMemo(
    () => activeSows.filter((s) => inGestationSowIds.has(s.id)),
    [activeSows, inGestationSowIds],
  )
  const sowsNotInGestation = useMemo(
    () => activeSows.filter((s) => !inGestationSowIds.has(s.id)),
    [activeSows, inGestationSowIds],
  )

  // Initial selection only (never re-runs after mount, so it never overrides
  // a manual pick) — prefers a sow with an active/current (not yet
  // completed) breeding cycle, so the tab doesn't open by default on a
  // read-only historical cycle with every Add control hidden. The sow
  // selector's own list/order is untouched; this only changes which sow
  // starts selected.
  const [selectedSowId, setSelectedSowId] = useState(() => {
    if (initialSowId) return initialSowId
    const activeSowIds = new Set(breedings.filter((b) => !b.completed).map((b) => b.sowId))
    return activeSows.find((s) => activeSowIds.has(s.id))?.id ?? activeSows[0]?.id ?? ''
  })
  const [view, setView] = useState<'sow' | 'piglet'>('sow')
  const [cycleId, setCycleId] = useState<string>('current')

  const [addingContext, setAddingContext] = useState<AddingContext | null>(null)
  const [editingRecord, setEditingRecord] = useState<VaccinationRecord | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [viewingSchedule, setViewingSchedule] = useState(false)
  const [confirmingApplySchedule, setConfirmingApplySchedule] = useState(false)
  const [applyingSchedule, setApplyingSchedule] = useState(false)

  const loadRecords = useCallback(async () => {
    try {
      const list = await vaccinationRecordApi.list()
      setRecords(list)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadVaxRecords'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRecords()
  }, [loadRecords])

  const sowBreedings = useMemo(
    () =>
      breedings
        .filter((b) => b.sowId === selectedSowId)
        .sort((a, b) => a.breedingDate.localeCompare(b.breedingDate)),
    [breedings, selectedSowId],
  )
  const currentBreeding = sowBreedings.find((b) => !b.completed) ?? null
  const completedBreedingsDesc = useMemo(
    () =>
      sowBreedings
        .filter((b) => b.completed && b.farrowingDate)
        .sort((a, b) => b.breedingDate.localeCompare(a.breedingDate)),
    [sowBreedings],
  )
  const cycleNumbers = useMemo(() => {
    const map: Record<string, number> = {}
    sowBreedings.forEach((b, i) => {
      map[b.id] = i + 1
    })
    return map
  }, [sowBreedings])
  const mostRecentFarrowing = useMemo(() => mostRecentFarrowingOf(sowBreedings), [sowBreedings])
  const pigletViewAvailable = canUsePigletView(mostRecentFarrowing)
  const hasAnyCycle = sowBreedings.length > 0

  // Reset to a sensible default whenever the selected sow changes — "Sow"
  // view, and the active cycle if there is one, else the most recent
  // (completed) cycle, so a sow whose only history is already-completed
  // cycles doesn't land on an empty "current" that doesn't exist.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView('sow')
    const sb = breedings
      .filter((b) => b.sowId === selectedSowId)
      .sort((a, b) => a.breedingDate.localeCompare(b.breedingDate))
    const current = sb.find((b) => !b.completed)
    setCycleId(current ? 'current' : (sb[sb.length - 1]?.id ?? 'current'))
  }, [selectedSowId, breedings])

  const viewingBreeding = useMemo(
    () => (cycleId === 'current' ? currentBreeding : (sowBreedings.find((b) => b.id === cycleId) ?? currentBreeding)),
    [cycleId, currentBreeding, sowBreedings],
  )
  const isViewingHistory = cycleId !== 'current' || Boolean(viewingBreeding?.completed)
  // The cycle's farrowing anchor — expected date for an active cycle, actual
  // date once completed. Shared by the sow timeline's own refDate and by the
  // Add/Edit modal's timeline-aware Scheduled Date constraint.
  const viewingBreedingAnchor = viewingBreeding
    ? viewingBreeding.completed && viewingBreeding.farrowingDate
      ? viewingBreeding.farrowingDate
      : viewingBreeding.expectedFarrowingDate
    : null
  const gestationInfo = viewingBreeding ? computeGestationInfo(viewingBreeding, isViewingHistory, today) : null
  const pigletAgeInfo = mostRecentFarrowing?.farrowingDate
    ? computePigletAgeInfo(mostRecentFarrowing.farrowingDate, today)
    : null

  const selectedSow = activeSows.find((s) => s.id === selectedSowId) ?? null
  const selectedSowInGestation = inGestationSowIds.has(selectedSowId)
  // The In Gestation / Not in Gestation filter always matches the selected
  // sow's own status (so it follows a breedings reload automatically);
  // choosing the other filter jumps to that group's first sow.
  const filteredSows = selectedSowInGestation ? sowsInGestation : sowsNotInGestation
  function selectStatusFilter(inGestation: boolean) {
    if (inGestation === selectedSowInGestation) return
    const first = (inGestation ? sowsInGestation : sowsNotInGestation)[0]
    if (first) setSelectedSowId(first.id)
  }

  const sowRecords = useMemo(() => {
    if (!hasAnyCycle) {
      return records.filter((r) => r.sowId === selectedSowId && r.type === 'sow' && r.breedingId === null)
    }
    if (!viewingBreeding) return []
    return records.filter((r) => r.breedingId === viewingBreeding.id && r.type === 'sow')
  }, [records, selectedSowId, hasAnyCycle, viewingBreeding])

  const pigletRecords = useMemo(() => {
    if (!mostRecentFarrowing) return []
    return records.filter((r) => r.breedingId === mostRecentFarrowing.id && r.type === 'piglet')
  }, [records, mostRecentFarrowing])

  // Recommended Schedule — suggestions only, never written to
  // vaccination_records until the user applies them (per-item or in bulk).
  // Never offered on a read-only history cycle, matching the per-column
  // "+ Add" button's own gating.
  const pendingSowRecommendations = useMemo(() => {
    if (!hasAnyCycle || isViewingHistory || !selectedSowInGestation) return []
    return pendingRecommendations(RECOMMENDED_SOW_SCHEDULE, sowRecords)
  }, [hasAnyCycle, isViewingHistory, selectedSowInGestation, sowRecords])
  const pendingPigletRecommendations = useMemo(() => {
    if (!pigletViewAvailable) return []
    return pendingRecommendations(RECOMMENDED_PIGLET_SCHEDULE, pigletRecords)
  }, [pigletViewAvailable, pigletRecords])

  function upsertLocal(record: VaccinationRecord) {
    setRecords((prev) =>
      prev.some((r) => r.id === record.id)
        ? prev.map((r) => (r.id === record.id ? record : r))
        : [record, ...prev],
    )
  }
  function removeLocal(id: string) {
    setRecords((prev) => prev.filter((r) => r.id !== id))
  }

  async function handleComplete(record: VaccinationRecord) {
    setBusyId(record.id)
    try {
      const updated = await vaccinationRecordApi.complete(record.id)
      upsertLocal(updated)
      toast.success(t('recordMarkedDone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleUndo(record: VaccinationRecord) {
    setBusyId(record.id)
    try {
      const updated = await vaccinationRecordApi.undo(record.id)
      upsertLocal(updated)
      toast.success(t('recordUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  async function confirmDelete() {
    if (!deletingId) return
    setBusyId(deletingId)
    try {
      await vaccinationRecordApi.remove(deletingId)
      removeLocal(deletingId)
      toast.success(t('recordDeleted'))
      setDeletingId(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeleteRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  // Opens the Add modal pre-filled from a single Recommended Schedule
  // row's own "+ Add" (inside RecommendedScheduleModal) — nothing is
  // created until the user actually saves. Closes the schedule modal first
  // so the two never stack.
  function handleAddRecommendation(item: RecommendedVaxItem) {
    const cols = view === 'sow' ? SOW_COLS : PIGLET_COLS
    const refDate = view === 'sow' ? viewingBreedingAnchor : mostRecentFarrowing?.farrowingDate
    if (!refDate) return
    setAddingContext({
      type: item.type,
      timingKey: item.timingKey,
      timingLabel: timingLabelOf(cols, item.timingKey) ?? undefined,
      scheduledDate: colDateOf(cols, item.timingKey, refDate) ?? undefined,
      initialName: item.name,
      initialCategory: item.category,
    })
    setViewingSchedule(false)
  }

  // Bulk "Apply Recommended Schedule" — creates every currently-pending
  // suggestion for the active view in one go, each Planned (never
  // completed) with its slot's own default scheduled date. Re-running this
  // is safe: the pending list is recomputed from live records each time, so
  // anything already applied simply won't be in `items` again.
  async function handleApplyRecommendedSchedule() {
    const items = view === 'sow' ? pendingSowRecommendations : pendingPigletRecommendations
    const cols = view === 'sow' ? SOW_COLS : PIGLET_COLS
    const refDate = view === 'sow' ? viewingBreedingAnchor : mostRecentFarrowing?.farrowingDate
    const breedingId = view === 'sow' ? viewingBreeding?.id : mostRecentFarrowing?.id
    if (items.length === 0 || !refDate || !breedingId || !selectedSowId) {
      setConfirmingApplySchedule(false)
      return
    }
    setApplyingSchedule(true)
    try {
      const results = await Promise.allSettled(
        items.map((item) =>
          vaccinationRecordApi.create({
            sowId: selectedSowId,
            breedingId,
            type: item.type,
            category: item.category,
            name: item.name,
            timingKey: item.timingKey,
            isAdHoc: false,
            scheduledDate: colDateOf(cols, item.timingKey, refDate) ?? undefined,
          }),
        ),
      )
      let createdCount = 0
      for (const result of results) {
        if (result.status === 'fulfilled') {
          upsertLocal(result.value)
          createdCount++
        }
      }
      const failedCount = results.length - createdCount
      if (failedCount === 0) {
        toast.success(t('vaxScheduleAppliedSuccess', { n: createdCount }))
      } else {
        toast.error(t('vaxScheduleAppliedPartial', { created: createdCount, failed: failedCount }))
      }
    } finally {
      setApplyingSchedule(false)
      setConfirmingApplySchedule(false)
    }
  }

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
        />
        {t('loadingVaxRecords')}
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-neutral-600">{errorMessage}</p>
        <button
          type="button"
          onClick={() => {
            setStatus('loading')
            void loadRecords()
          }}
          className="mt-4 rounded-xl border-2 border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
        >
          {t('tryAgain')}
        </button>
      </div>
    )
  }

  if (activeSows.length === 0) {
    return (
      <div className="rounded-2xl border border-neutral-100 bg-white py-16 text-center">
        <Syringe className="mx-auto mb-4 size-16 text-neutral-300" />
        <p className="mb-1 font-semibold text-neutral-700">{t('noSowRecordsVaxTitle')}</p>
        <p className="text-sm text-neutral-500">{t('noSowRecordsVaxMessage')}</p>
      </div>
    )
  }

  const addingBreedingId =
    addingContext?.type === 'piglet'
      ? (mostRecentFarrowing?.id ?? null)
      : hasAnyCycle
        ? (viewingBreeding?.id ?? null)
        : null
  const addingSowLabel =
    addingContext?.type === 'piglet'
      ? t('vaxLitterLabel', { sow: selectedSow?.tagId ?? '' })
      : (selectedSow?.tagId ?? '')
  // Only a cycle-linked sow-type record gets the timeline-aware date
  // constraint — never a piglet record (no Before/Farrowing/After concept)
  // and never a no-cycle sow record (no farrowing date to anchor against).
  const addingCycleAnchor =
    addingContext?.type === 'sow' && hasAnyCycle ? (viewingBreedingAnchor ?? undefined) : undefined

  return (
    <div className="space-y-4">
      {/* Sow selector + Sow/Piglet toggle */}
      <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
        {/* In Gestation / Not in Gestation filter — the same pill switch as
            Sow Management → Sows (neutral-100 track, active tab white with a
            soft shadow, status dot + count). It narrows Select Sow below;
            an empty group can't be chosen. */}
        <div className="mb-3 inline-flex gap-0 rounded-xl bg-neutral-100 p-1">
          {([
            { inGestation: true, labelKey: 'inGestationSectionTitle', dot: 'bg-emerald-600', count: sowsInGestation.length },
            { inGestation: false, labelKey: 'notInGestationSectionTitle', dot: 'bg-blue-600', count: sowsNotInGestation.length },
          ] as const).map((chip) => {
            const active = chip.inGestation === selectedSowInGestation
            return (
              <button
                key={chip.labelKey}
                type="button"
                aria-pressed={active}
                disabled={chip.count === 0}
                onClick={() => selectStatusFilter(chip.inGestation)}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                <span className={`size-2 rounded-full ${chip.dot}`} />
                {t(chip.labelKey)} ({chip.count})
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label
            htmlFor="vax-sow-select"
            className="flex-shrink-0 text-xs font-bold uppercase tracking-wider text-neutral-500"
          >
            {t('vaxSelectSowLabel')}
          </label>
          <select
            id="vax-sow-select"
            value={selectedSowId}
            onChange={(e) => setSelectedSowId(e.target.value)}
            className="min-w-[200px] flex-1 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {filteredSows.map((sow) => (
              <option key={sow.id} value={sow.id}>
                {sow.tagId} · {sow.breed || '—'}
              </option>
            ))}
          </select>

          <div className="flex flex-shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setView('sow')}
              className={`flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                view === 'sow'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              <Activity className="size-3.5" />
              {t('vaxSowViewLabel')}
            </button>
            <button
              type="button"
              onClick={() => pigletViewAvailable && setView('piglet')}
              disabled={!pigletViewAvailable}
              title={pigletViewAvailable ? undefined : t('vaxPigletViewUnavailableHint')}
              className={`flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                !pigletViewAvailable
                  ? 'cursor-not-allowed border-neutral-200 bg-neutral-50 text-neutral-400'
                  : view === 'piglet'
                    ? 'border-pink-600 bg-pink-600 text-white'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              <PiggyBank className="size-3.5" />
              {t('vaxPigletViewLabel')}
            </button>
          </div>
        </div>
        {!pigletViewAvailable && (
          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] italic text-neutral-400">
            <span className="size-1.5 flex-shrink-0 rounded-full bg-neutral-300" />
            {t('vaxPigletViewUnavailableHint')}
          </p>
        )}
      </div>

      {/* Recommended Health Schedule — a section of its own, deliberately
          kept OUTSIDE the timeline grid below (which must show only actual
          saved records). Hidden once nothing is left to apply for the
          active view (sow or piglet). */}
      {(view === 'sow' ? pendingSowRecommendations : pendingPigletRecommendations).length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 px-5 py-4 shadow-sm">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 size-4 flex-shrink-0 text-emerald-500" />
            <div>
              <p className="text-sm font-semibold text-neutral-800">{t('vaxRecommendedScheduleTitle')}</p>
              <p className="text-xs text-neutral-500">
                {t(view === 'sow' ? 'vaxRecommendedScheduleHintSow' : 'vaxRecommendedScheduleHintPiglet')}
              </p>
            </div>
          </div>
          <div className="flex flex-shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setViewingSchedule(true)}
              className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
            >
              {t('vaxViewRecommendedScheduleButton')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingApplySchedule(true)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              {t('vaxApplyRecommendedScheduleButton')}
            </button>
          </div>
        </div>
      )}

      {view === 'sow' ? (
        <>
          {!selectedSowInGestation && (
            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3">
              <Info className="mt-0.5 size-4 flex-shrink-0 text-blue-500" />
              <p className="text-xs leading-relaxed text-blue-800">{t('vaxAddRequiresGestationNote')}</p>
            </div>
          )}
          {hasAnyCycle ? (
            <>
              {/* Gestation History — pill row of every cycle. */}
              <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
                <div className="mb-3 flex items-center gap-2">
                  <History className="size-4 text-neutral-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {t('vaxGestationHistoryLabel')}
                  </span>
                  <span className="ml-auto text-xs text-neutral-400">
                    {selectedSow?.tagId ?? ''} ·{' '}
                    {t(sowBreedings.length === 1 ? 'vaxCycleSingular' : 'vaxCyclePlural', {
                      n: sowBreedings.length,
                    })}
                  </span>
                </div>
                <div
                  className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
                  style={{ scrollbarWidth: 'none' }}
                >
                  {currentBreeding && (
                    <button
                      type="button"
                      onClick={() => setCycleId('current')}
                      className={`flex-shrink-0 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                        cycleId === 'current'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <div className="font-bold">{t('vaxCycleNumberLabel', { n: cycleNumbers[currentBreeding.id] })}</div>
                      <div className={`mt-0.5 text-[10px] ${cycleId === 'current' ? 'text-emerald-100' : 'text-emerald-600'}`}>
                        {t('vaxCurrentCycleOption')}
                      </div>
                    </button>
                  )}
                  {completedBreedingsDesc.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setCycleId(b.id)}
                      className={`flex-shrink-0 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                        cycleId === b.id
                          ? 'border-neutral-800 bg-neutral-800 text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <div className="font-bold">{t('vaxCycleNumberLabel', { n: cycleNumbers[b.id] })}</div>
                      <div className={`mt-0.5 text-[10px] ${cycleId === b.id ? 'text-neutral-300' : 'text-neutral-500'}`}>
                        {b.farrowingDate ? formatDate(b.farrowingDate) : t('completedLabel')}
                      </div>
                    </button>
                  ))}
                  {!currentBreeding && completedBreedingsDesc.length === 0 && (
                    <span className="py-2 text-xs italic text-neutral-400">{t('vaxNoCyclesFoundLabel')}</span>
                  )}
                </div>
              </div>

              {/* Gestation Summary panel */}
              {viewingBreeding && gestationInfo && (
                <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
                  {isViewingHistory && (
                    <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
                      <History className="size-3.5 flex-shrink-0 text-amber-600" />
                      <span className="text-xs font-semibold text-amber-700">
                        {t('vaxViewingHistoryCycleLabel', { n: cycleNumbers[viewingBreeding.id] })}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-8 gap-y-3">
                    <SummaryField label={t('vaxSowIdLabel')} value={viewingBreeding.sowNumber} bold />
                    <SummaryField label={t('vaxBreedLabel')} value={selectedSow?.breed || viewingBreeding.breed || '—'} />
                    <SummaryField label={t('vaxBreedingDateLabel')} value={formatDate(viewingBreeding.breedingDate)} />
                    <SummaryField label={t('vaxExpFarrowingLabel')} value={formatDate(viewingBreeding.expectedFarrowingDate)} />
                    {isViewingHistory && viewingBreeding.farrowingDate ? (
                      <>
                        <SummaryField
                          label={t('vaxActualFarrowingLabel')}
                          value={formatDate(viewingBreeding.farrowingDate)}
                          tone="text-emerald-700 font-bold"
                        />
                        <SummaryField
                          label={t('vaxActualGestationLabel')}
                          value={t('vaxDaysCountLabel', {
                            n: daysBetween(viewingBreeding.breedingDate, viewingBreeding.farrowingDate),
                          })}
                          tone="text-neutral-700 font-semibold"
                        />
                        <SummaryField label={t('vaxBornAliveLabel')} value={String(viewingBreeding.bornAlive ?? '—')} />
                        <SummaryField label={t('vaxTotalBornLabel')} value={String(viewingBreeding.totalBorn ?? '—')} />
                      </>
                    ) : (
                      <>
                        <SummaryField
                          label={t('vaxGestationLabel')}
                          value={t('vaxGestationValueLabel', {
                            day: gestationInfo.gestationDay,
                            total: gestationInfo.gestationLength,
                            week: gestationInfo.gestationWeek,
                          })}
                          tone="text-emerald-700 font-bold"
                        />
                        <SummaryField
                          label={t('vaxDaysToFarrowingLabel')}
                          value={
                            gestationInfo.daysToFarrowing === null
                              ? '—'
                              : gestationInfo.daysToFarrowing > 0
                                ? t('vaxDaysCountLabel', { n: gestationInfo.daysToFarrowing })
                                : gestationInfo.daysToFarrowing === 0
                                  ? t('vaxTodayExclaim')
                                  : t('vaxDaysOverdueLabel', { n: -gestationInfo.daysToFarrowing })
                          }
                          tone={GESTATION_PHASE_TONE[gestationInfo.phase]}
                        />
                        <SummaryField
                          label={t('vaxPhaseLabel')}
                          value={
                            gestationInfo.phase === 'before'
                              ? t('beforeFarrowingPhase')
                              : gestationInfo.phase === 'farrowing'
                                ? t('farrowingPhase')
                                : gestationInfo.phase === 'overdue'
                                  ? t('overdueLabel')
                                  : '—'
                          }
                          tone={GESTATION_PHASE_TONE[gestationInfo.phase]}
                        />
                      </>
                    )}
                  </div>

                  {!isViewingHistory && (
                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-[10px] text-neutral-400">
                        <span>{t('vaxBreedingPoleLabel')}</span>
                        <span className="font-semibold text-emerald-600">
                          {t('vaxProgressGestationLabel', { progress: gestationInfo.progress })}
                        </span>
                        <span>{t('vaxFarrowingPoleLabel')}</span>
                      </div>
                      <div className="relative h-2.5 overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all"
                          style={{ width: `${gestationInfo.progress}%` }}
                        />
                        <div
                          className="absolute inset-y-0 flex items-center"
                          style={{ left: `${gestationInfo.progress}%`, transform: 'translateX(-50%)' }}
                        >
                          <div className="size-3 rounded-full border-2 border-emerald-600 bg-white shadow-sm" />
                        </div>
                      </div>
                      <div className="mt-1 text-center text-[10px] text-neutral-400">
                        {t('dayOfTotalDays', { day: gestationInfo.gestationDay, total: gestationInfo.gestationLength })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Sow Timeline */}
              {viewingBreeding ? (
                <VaxTimeline
                  cols={SOW_COLS}
                  refDate={viewingBreedingAnchor!}
                  records={sowRecords}
                  busyId={busyId}
                  readOnly={isViewingHistory || !selectedSowInGestation}
                  onAddToCol={(key, date, label) =>
                    setAddingContext({ type: 'sow', timingKey: key, timingLabel: label, scheduledDate: date })
                  }
                  onComplete={handleComplete}
                  onUndo={handleUndo}
                  onEdit={setEditingRecord}
                  onDelete={setDeletingId}
                />
              ) : (
                <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
                  <Syringe className="mx-auto mb-4 size-16 text-neutral-300" />
                  <p className="text-sm text-neutral-500">{t('vaxNoActiveCycleMessage')}</p>
                </div>
              )}
            </>
          ) : (
            <>
              {/* No breeding cycle at all — flat scheduled-date list, never
                  forced into a farrowing-relative timeline (intentional,
                  approved departure from Figma; see Phase 1 decision). */}
              <div className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
                <PiggyBank className="mt-0.5 size-4 flex-shrink-0 text-neutral-400" />
                <p className="text-xs leading-relaxed text-neutral-600">{t('vaxNoBreedingCycleNotice')}</p>
              </div>

              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
                  {t('vaxScheduledRecordsSectionLabel')}
                </h3>
                {selectedSowInGestation && (
                  <button
                    type="button"
                    onClick={() => setAddingContext({ type: 'sow' })}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                  >
                    <Plus className="size-3.5" />
                    {t('vaxAddRecordButton')}
                  </button>
                )}
              </div>

              {sowRecords.length === 0 ? (
                <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center">
                  <p className="text-sm text-neutral-400">{t('vaxEmptyStateMessage')}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {[...sowRecords]
                    .sort((a, b) => (a.scheduledDate ?? a.completedDate ?? '').localeCompare(b.scheduledDate ?? b.completedDate ?? ''))
                    .map((record) => (
                      <VaxRecordCard
                        key={record.id}
                        record={record}
                        busy={busyId === record.id}
                        onComplete={() => handleComplete(record)}
                        onUndo={() => handleUndo(record)}
                        onEdit={() => setEditingRecord(record)}
                        onDelete={() => setDeletingId(record.id)}
                      />
                    ))}
                </div>
              )}
            </>
          )}
        </>
      ) : !pigletViewAvailable || !mostRecentFarrowing ? (
        <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center">
          <p className="text-sm text-neutral-400">{t('vaxPigletViewUnavailableHint')}</p>
        </div>
      ) : (
        <>
          {/* Litter Info panel */}
          <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <SummaryField label={t('sow')} value={mostRecentFarrowing.sowNumber} bold />
              <SummaryField label={t('vaxFarrowingDateLabel')} value={formatDate(mostRecentFarrowing.farrowingDate)} />
              <SummaryField
                label={t('vaxCycleLabelShort')}
                value={t('vaxCycleHashLabel', { n: cycleNumbers[mostRecentFarrowing.id] })}
                tone="text-neutral-600 font-semibold"
              />
              <SummaryField label={t('vaxBornAliveLabel')} value={String(mostRecentFarrowing.bornAlive ?? '—')} />
              <SummaryField label={t('vaxTotalBornLabel')} value={String(mostRecentFarrowing.totalBorn ?? '—')} />
              {pigletAgeInfo && (
                <SummaryField
                  label={t('vaxPigletAgeLabel')}
                  value={t('vaxPigletAgeValueLabel', { day: pigletAgeInfo.ageInDays, week: pigletAgeInfo.ageInWeeks })}
                  tone="text-pink-700 font-bold"
                />
              )}
            </div>
            {pigletAgeInfo && (
              <div className="mt-3">
                <div className="inline-flex items-center gap-2 rounded-xl border border-pink-100 bg-pink-50 px-3 py-1.5">
                  <span className="size-2 animate-pulse rounded-full bg-pink-500" />
                  <span className="text-xs font-semibold text-pink-700">
                    {t('vaxCurrentAgeLabel', { day: pigletAgeInfo.ageInDays })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Piglet Timeline */}
          <VaxTimeline
            cols={PIGLET_COLS}
            refDate={mostRecentFarrowing.farrowingDate!}
            records={pigletRecords}
            busyId={busyId}
            onAddToCol={(key, date, label) =>
              setAddingContext({ type: 'piglet', timingKey: key, timingLabel: label, scheduledDate: date })
            }
            onComplete={handleComplete}
            onUndo={handleUndo}
            onEdit={setEditingRecord}
            onDelete={setDeletingId}
          />
        </>
      )}

      {addingContext && selectedSowId && (addingContext.type === 'piglet' || selectedSowInGestation) && (
        <AddEditVaxRecordModal
          mode="create"
          sowId={selectedSowId}
          breedingId={addingBreedingId}
          type={addingContext.type}
          sowLabel={addingSowLabel}
          timingKey={addingContext.timingKey}
          timingLabel={addingContext.timingLabel}
          scheduledDate={addingContext.scheduledDate}
          cycleAnchor={addingCycleAnchor}
          initialName={addingContext.initialName}
          initialCategory={addingContext.initialCategory}
          onClose={() => setAddingContext(null)}
          onSaved={(record) => {
            upsertLocal(record)
            setAddingContext(null)
          }}
        />
      )}

      {editingRecord && (
        <AddEditVaxRecordModal
          mode="edit"
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
          onSaved={(record) => {
            upsertLocal(record)
            setEditingRecord(null)
          }}
        />
      )}

      {viewingSchedule && (
        <RecommendedScheduleModal
          cols={view === 'sow' ? SOW_COLS : PIGLET_COLS}
          pending={view === 'sow' ? pendingSowRecommendations : pendingPigletRecommendations}
          onAdd={handleAddRecommendation}
          onClose={() => setViewingSchedule(false)}
        />
      )}

      {/* Apply Recommended Schedule confirmation — shown before anything is
          created, per explicit requirement. */}
      {confirmingApplySchedule && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="mb-1 font-semibold text-neutral-900">{t('vaxApplyScheduleConfirmTitle')}</h3>
            <p className="mb-4 text-sm leading-relaxed text-neutral-500">{t('vaxApplyScheduleConfirmMessage')}</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmingApplySchedule(false)}
                disabled={applyingSchedule}
                className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleApplyRecommendedSchedule}
                disabled={applyingSchedule}
                className="flex-1 rounded-xl bg-emerald-600 py-3 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('vaxApplyScheduleButton')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation overlay — same pattern as AssessmentHistoryModal. */}
      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="mb-1 font-semibold text-neutral-900">{t('deleteRecordConfirmTitle')}</h3>
            <p className="mb-4 text-sm leading-relaxed text-neutral-500">{t('deleteRecordConfirmMessage')}</p>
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
                onClick={confirmDelete}
                disabled={busyId === deletingId}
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

const GESTATION_PHASE_TONE: Record<string, string> = {
  unknown: 'font-semibold text-neutral-700',
  before: 'text-blue-700 font-bold',
  farrowing: 'text-amber-700 font-bold',
  overdue: 'text-red-700 font-bold',
  completed: 'font-semibold text-neutral-700',
}

function SummaryField({ label, value, bold, tone }: { label: string; value: string; bold?: boolean; tone?: string }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{label}</div>
      <div className={`mt-0.5 text-sm ${bold ? 'font-bold text-neutral-900' : (tone ?? 'font-semibold text-neutral-700')}`}>
        {value || '—'}
      </div>
    </div>
  )
}
