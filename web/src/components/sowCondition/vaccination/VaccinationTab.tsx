import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CalendarCheck, Check, History, Info, PiggyBank, Plus, Syringe, Trash2, UserMinus } from 'lucide-react'
import { careGroupOf } from '../../../lib/careSummary'
import { cycleNumbersOf } from '../../../lib/cycles'
import { toast } from 'sonner'
import { vaccinationRecordApi } from '../../../lib/api/vaccinationRecords'
import { caretakerApi } from '../../../lib/api/caretakers'
import { formatDate, formatDisplayDate, getTodayString } from '../../../lib/dates'
import { breedingApi, type LitterEndInput } from '../../../lib/api/breedings'
import { heatAfterLitter } from '../../../lib/litterEnd'
import { LitterEndWindow } from '../../gestation/LitterEndWindow'
import { taskApi } from '../../../lib/api/tasks'
import {
  addDaysToDate,
  colDateOf,
  isDatedAtFarrowingKey,
  planDateOf,
  computeGestationInfo,
  daysBetween,
  sowLifecycleOf,
  litterCareOf,
  completableFromOf,
  isWeaningPlan,
  PLANNED_WEANING_DAYS,
  vaxRecordStatus,
  type SowLifecycle,
  timingLabelOf,
  PIGLET_COLS,
  SOW_AFTER_COLS,
  SOW_COLS,
  SOW_GESTATION_COLS,
} from '../../../lib/vaccinationTimeline'
import {
  pendingRecommendations,
  RECOMMENDED_PIGLET_SCHEDULE,
  RECOMMENDED_SOW_SCHEDULE,
  type RecommendedVaxItem,
} from '../../../lib/vaccinationRecommendations'
import { useLanguage } from '../../../hooks/useLanguage'
import type {
  Breeding,
  Caretaker,
  Sow,
  VaccinationCategory,
  VaccinationRecord,
  VaccinationRecordType,
} from '../../../lib/types'
import { CreateCaretakerTaskModal } from '../../caretakers/CreateCaretakerTaskModal'
import { VaxTimeline } from './VaxTimeline'
import { VaxRecordCard } from './VaxRecordCard'
import { VaxNotNeededFold } from './VaxNotNeededFold'
import { isNotNeeded, pigletsSoldFor } from '../../../lib/notNeeded'
import { LitterEndedLine } from './LitterEndedLine'
import { AddEditVaxRecordModal } from './AddEditVaxRecordModal'
import { RecommendedScheduleModal } from './RecommendedScheduleModal'
import { StageNote, StageProgress, VaxSection, VaxSectionFilter, type VaxSectionState } from './VaxStageParts'
import { VaxSowPicker, type VaxSowOption } from './VaxSowPicker'
import { compareVaxSows, lastVaxSow, rememberVaxSow } from '../../../lib/vaxSowOrder'
import { planRefDate, planWritable } from '../../../lib/ownerWork'
import { flushingNotNeeded, FLUSHING_KEY, litterWeaningDate } from '../../../lib/litterCare'
import { Modal, ModalFooter } from '../../ui/Modal'
import { DateField } from '../../ui/DateField'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useFlash } from '../../../hooks/useFlash'
import { useLiveRefresh } from '../../../hooks/useLiveRefresh'
import type { TranslationKey } from '../../../lib/i18n/translations'

interface Props {
  sows: Sow[]
  breedings: Breeding[]
  /** Her litter's weaning recorded here (the farrowed breeding, updated). */
  onBreedingChange?: (breeding: Breeding) => void
  /** Just this sow (opened from her Sows in Gestation card): no group tabs,
   *  no Select Sow — her name instead. The section that matters opens first
   *  (Before Farrowing in gestation, After Farrowing after it). */
  focused?: boolean
  /** Opened for one plan (Tasks → Open in Vaccination & Care): her section
   *  that holds it shows first (e.g. Piglets for Teeth Cutting). */
  initialRecordId?: string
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
  /** "Record care given": already done, not on the schedule. */
  recordGiven?: boolean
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
/** The Select Sow filter: sows in a cycle (gestating or lactating) vs not. */
type SowGroup = 'active' | 'none'
/** Rows of her last litter's care shown on her current cycle. */
const LITTER_ROWS = 4
const groupOf = (status: SowLifecycle): SowGroup => (status === 'none' ? 'none' : 'active')

type VaxSectionKey = 'before' | 'after' | 'piglets'
interface VaxSectionData {
  key: VaxSectionKey
  title: string
  type: 'sow' | 'piglet'
  cols: typeof SOW_COLS
  records: VaccinationRecord[]
  /** This section's care that isn't on the schedule ("Other care"). */
  others: VaccinationRecord[]
  editable: boolean
  awaiting: boolean
  awaitingKeys?: string[]
  farrowedCycle: boolean
  state: VaxSectionState
  /** Plans in this section not done yet (shown on the filter). */
  openCount: number
  summary: string
  pending: RecommendedVaxItem[]
  /** Suggestions whose timing has passed: can only be recorded as done. */
  passed: RecommendedVaxItem[]
}

export function VaccinationTab({ sows, breedings, initialSowId, onBreedingChange, focused = false, initialRecordId }: Props) {
  const { t, language } = useLanguage()
  const today = getTodayString()

  const [records, setRecords] = useState<VaccinationRecord[]>([])
  // After a save: the plan(s) outlined, with what just happened.
  const flash = useFlash()
  const showRecords = (ids: string[], tag: TranslationKey) =>
    flash(ids.map((id) => `[data-record-id="${id}"]`), t(tag))
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const activeSows = useMemo(
    () => [...sows].filter((s) => !s.archived).sort((a, b) => a.tagId.localeCompare(b.tagId)),
    [sows],
  )

  // Each sow's lifecycle (same rules as the server, which enforces them):
  //   In Gestation — plan & complete that cycle's sow records (no piglets);
  //   Lactating    — farrowed ≤ 37 days ago, not rebred: after-farrowing sow
  //                  records + piglet records;
  //   Not in Gestation — everything else: records are view-only.
  const lifecycleBySow = useMemo(() => {
    const map = new Map<string, ReturnType<typeof sowLifecycleOf<Breeding>>>()
    for (const sow of activeSows) {
      map.set(
        sow.id,
        sowLifecycleOf(
          breedings.filter((b) => b.sowId === sow.id),
          today,
        ),
      )
    }
    return map
  }, [activeSows, breedings, today])
  // Two groups: sows in a cycle (In Gestation & Lactating, together) and
  // sows that aren't (Not in Gestation).
  // Select Sow: each sow's stage, day and care that needs doing — the one
  // that needs you soonest first (see compareVaxSows).
  // Her last litter's care still open (even once weaned or bred again) —
  // up to Day 37, same rule as the server.
  const openLitterOf = useCallback(
    (sowId: string) => litterCareOf(breedings.filter((b) => b.sowId === sowId), today),
    [breedings, today],
  )
  const allSowOptions = useMemo((): VaxSowOption[] => {
    const soon = addDaysToDate(today, 7)
    return activeSows
      .map((sow): VaxSowOption => {
        const life = lifecycleBySow.get(sow.id)
        // Not in a cycle, but her last litter still nurses (even if she's
        // been bred again): "Piglets nursing", not "Open".
        const litter =
          life?.status === 'gestation' || life?.status === 'lactating'
            ? null
            : openLitterOf(sow.id)
        const stage: VaxSowOption['stage'] =
          life?.status === 'gestation'
            ? 'gestation'
            : life?.status === 'lactating'
              ? 'lactating'
              : litter
                ? 'nursing'
                : 'none'
        const day =
          stage === 'gestation' && life?.breeding
            ? computeGestationInfo(life.breeding, false, today).gestationDay
            : stage === 'lactating' && life?.breeding?.farrowingDate
              ? daysBetween(life.breeding.farrowingDate, today)
              : stage === 'nursing' && litter?.farrowingDate
                ? daysBetween(litter.farrowingDate, today)
                : null
        // Only care that can still be done (same as Tasks) — an ended
        // cycle's leftovers don't count.
        const open = records.filter(
          (r) => r.sowId === sow.id && !r.completed && r.scheduledDate && planWritable(r, breedings, today, records),
        )
        return {
          id: sow.id,
          tagId: sow.tagId,
          breed: sow.breed,
          stage,
          day,
          // Nursing and bred again: say both.
          bredOn: stage === 'nursing' ? (life?.breeding?.breedingDate ?? null) : null,
          overdue: open.filter((r) => r.scheduledDate! < today).length,
          dueSoon: open.filter((r) => r.scheduledDate! >= today && r.scheduledDate! <= soon).length,
        }
      })
      .sort(compareVaxSows)
  }, [activeSows, lifecycleBySow, records, today, breedings, openLitterOf])
  // Her last litter still nursing (even if she's been bred again): its care
  // is active, so she belongs with In Gestation & After Farrowing.
  const nursingSowIds = useMemo(
    () => new Set(activeSows.filter((s) => openLitterOf(s.id)).map((s) => s.id)),
    [activeSows, openLitterOf],
  )
  const sowGroupOf = useCallback(
    (sowId: string): SowGroup =>
      nursingSowIds.has(sowId) ? 'active' : groupOf(lifecycleBySow.get(sowId)?.status ?? 'none'),
    [nursingSowIds, lifecycleBySow],
  )
  // Two groups: sows in a cycle (In Gestation & Lactating, together, plus a
  // litter still nursing) and sows that aren't (Not in Gestation) — each in
  // the same order.
  const sowsByGroup = useMemo(() => {
    const groups: Record<SowGroup, Sow[]> = { active: [], none: [] }
    for (const o of allSowOptions) {
      const sow = activeSows.find((x) => x.id === o.id)!
      groups[sowGroupOf(sow.id)].push(sow)
    }
    return groups
  }, [allSowOptions, activeSows, sowGroupOf])
  // 3) Each group's overdue / due-this-week care (on its tab).
  const dueByGroup = useMemo(() => {
    const out: Record<SowGroup, { overdue: number; dueSoon: number }> = {
      active: { overdue: 0, dueSoon: 0 },
      none: { overdue: 0, dueSoon: 0 },
    }
    for (const o of allSowOptions) {
      out[sowGroupOf(o.id)].overdue += o.overdue
      out[sowGroupOf(o.id)].dueSoon += o.dueSoon
    }
    return out
  }, [allSowOptions, sowGroupOf])

  // Initial selection only (never re-runs after mount, so it never overrides
  // a manual pick) — prefers a sow with an active/current (not yet
  // completed) breeding cycle, so the tab doesn't open by default on a
  // read-only historical cycle with every Add control hidden. The sow
  // selector's own list/order is untouched; this only changes which sow
  // starts selected.
  const [selectedSowId, setSelectedSowId] = useState(() => {
    if (initialSowId) return initialSowId
    const last = lastVaxSow()
    if (last && activeSows.some((s) => s.id === last)) return last
    const activeSowIds = new Set(breedings.filter((b) => !b.completed).map((b) => b.sowId))
    return activeSows.find((s) => activeSowIds.has(s.id))?.id ?? activeSows[0]?.id ?? ''
  })
  const [cycleId, setCycleId] = useState<string>('current')
  // "Record as done" on an ended cycle's open plan (asks for the date).
  const [recordingDone, setRecordingDone] = useState<VaccinationRecord | null>(null)
  // Her Weaning's Mark done: the same litter window as her After Farrowing card.
  const [weaningFor, setWeaningFor] = useState<VaccinationRecord | null>(null)
  const [recordDoneDate, setRecordDoneDate] = useState('')
  useEffect(() => {
    if (!recordingDone) return
    const d = recordingDone.scheduledDate && recordingDone.scheduledDate <= getTodayString() ? recordingDone.scheduledDate : getTodayString()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecordDoneDate(d)
  }, [recordingDone])
  // A sow picked by hand (or asked for, or the one you were on earlier this
  // session) is never replaced by the top one.
  const pickedByHand = useRef(
    Boolean(initialSowId) || Boolean(lastVaxSow() && activeSows.some((s) => s.id === lastVaxSow())),
  )
  useEffect(() => {
    if (selectedSowId) rememberVaxSow(selectedSowId)
  }, [selectedSowId])
  function pickSow(id: string) {
    pickedByHand.current = true
    setSelectedSowId(id)
  }

  const [addingContext, setAddingContext] = useState<AddingContext | null>(null)
  const [editingRecord, setEditingRecord] = useState<VaccinationRecord | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  // The plan whose caretaker task is being unassigned (confirm first).
  const [unassigning, setUnassigning] = useState<VaccinationRecord | null>(null)
  // "Give to caretaker" on a plan: one window — who (any caretaker) and the task.
  const [assigningPlan, setAssigningPlan] = useState<VaccinationRecord | null>(null)
  const [caretakers, setCaretakers] = useState<Caretaker[] | null>(null)
  async function openAssign(record: VaccinationRecord) {
    let list = caretakers
    if (list === null) {
      list = await caretakerApi.list().catch(() => [] as Caretaker[])
      setCaretakers(list)
    }
    // Any active caretaker of the farm can be given it — the farm needs one.
    if (!list.some((c) => c.status === 'active')) {
      toast.error(t('vaxTaskSowHasNoCaretaker'))
      return
    }
    setAssigningPlan(record)
  }
  // Which section's Recommended Schedule is open / being applied.
  const [scheduleSection, setScheduleSection] = useState<VaxSectionKey | null>(null)
  const [applySection, setApplySection] = useState<VaxSectionKey | null>(null)
  // The filter's pick, remembered only for the sow / cycle / stage it was
  // made on — anything else opens on the section that matters now.
  const [pickedSection, setPickedSection] = useState<{ ctx: string; key: VaxSectionKey } | null>(null)
  const [applyingSchedule, setApplyingSchedule] = useState(false)

  const loadRecords = useCallback(async (quiet = false) => {
    try {
      const list = await vaccinationRecordApi.list()
      setRecords(list)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadVaxRecords'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRecords()
  }, [loadRecords])

  // A caretaker may mark care done on the phone meanwhile.
  useLiveRefresh(() => loadRecords(true))

  const sowBreedings = useMemo(
    () =>
      breedings
        .filter((b) => b.sowId === selectedSowId)
        .sort((a, b) => a.breedingDate.localeCompare(b.breedingDate)),
    [breedings, selectedSowId],
  )
  const currentBreeding = sowBreedings.find((b) => !b.completed) ?? null
  // Cycle numbers follow the same rule as Sow Details (when each cycle was
  // entered); past cycles are listed by that number, newest first.
  const cycleNumbers = useMemo(() => cycleNumbersOf(sowBreedings), [sowBreedings])
  const completedBreedingsDesc = useMemo(
    () =>
      sowBreedings
        .filter((b) => b.completed && b.farrowingDate)
        .sort((a, b) => (cycleNumbers[b.id] ?? 0) - (cycleNumbers[a.id] ?? 0)),
    [sowBreedings, cycleNumbers],
  )
  const hasAnyCycle = sowBreedings.length > 0

  // Reset to a sensible default whenever the selected sow changes — the
  // active cycle if there is one, else the most recent (completed) cycle, so
  // a sow whose only history is already-completed cycles doesn't land on an
  // empty "current" that doesn't exist.
  useEffect(() => {
    const sb = breedings
      .filter((b) => b.sowId === selectedSowId)
      .sort((a, b) => a.breedingDate.localeCompare(b.breedingDate))
    const current = sb.find((b) => !b.completed)
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const selectedSow = activeSows.find((s) => s.id === selectedSowId) ?? null
  const selectedLifecycle = lifecycleBySow.get(selectedSowId) ?? {
    status: 'none' as const,
    breeding: null,
  }
  const selectedStatus = selectedLifecycle.status
  // The group filter always matches the selected sow's own group (so it
  // follows a breedings reload automatically); choosing the other group
  // jumps to its first sow.
  const selectedGroup = sowGroupOf(selectedSowId)
  const filteredSows = sowsByGroup[selectedGroup]
  function selectGroupFilter(group: SowGroup) {
    if (group === selectedGroup) return
    const first = sowsByGroup[group][0]
    if (first) pickSow(first.id)
  }
  // Opens on the sow that needs you soonest, once her care records are in.
  useEffect(() => {
    if (status !== 'ready' || pickedByHand.current) return
    pickedByHand.current = true
    const top = allSowOptions[0]
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (top) setSelectedSowId(top.id)
  }, [status, allSowOptions])
  const sowOptions = allSowOptions.filter((o) => filteredSows.some((s) => s.id === o.id))
  // 5) Nothing due for her: the next sow that needs you.
  const selectedOption = allSowOptions.find((o) => o.id === selectedSowId) ?? null
  const nextWithCare =
    selectedOption && selectedOption.overdue + selectedOption.dueSoon === 0
      ? (allSowOptions.find((o) => o.id !== selectedSowId && o.overdue + o.dueSoon > 0) ?? null)
      : null
  // The ONE cycle whose records may change right now (null = view-only).
  const writableBreedingId =
    selectedStatus === 'gestation' || selectedStatus === 'lactating' ? (selectedLifecycle.breeding?.id ?? null) : null
  const sowWritable = writableBreedingId !== null && viewingBreeding?.id === writableBreedingId
  // Her last litter, still nursing after she was bred again: its care (hers
  // and the piglets') stays open until weaning (same rule as the server).
  const litter = selectedSowId ? openLitterOf(selectedSowId) : null
  const litterOpen = Boolean(litter) && selectedStatus !== 'lactating'
  const viewingLitter = litterOpen && viewingBreeding?.id === litter?.id
  // One weaning date everywhere: her Weaning task's, else farrowing + 37.
  const litterWeaning = litter ? litterWeaningDate(litter, records) : null
  // Flushing (feeding up before breeding) once she's bred again: not needed.
  const notNeededOf = (r: VaccinationRecord) => flushingNotNeeded(r, breedings)
  // The litter's care still to do, shown on her current cycle (no need to
  // open the old one): soonest first.
  const litterToDo =
    litterOpen && litter
      ? records
          .filter(
            (r) =>
              r.breedingId === litter.id &&
              !r.completed &&
              r.scheduledDate &&
              planWritable(r, breedings, today, records),
          )
          .sort((a, b) => a.scheduledDate!.localeCompare(b.scheduledDate!))
      : []
  const litterNotNeeded = litterOpen && litter ? records.filter((r) => r.breedingId === litter.id && notNeededOf(r)) : []
  // A past cycle that has ended: its open plans are history ("Not done ·
  // cycle ended"), with "Record as done" for care given but never ticked.
  const cycleEnded = Boolean(viewingBreeding?.completed) && !sowWritable
  // Which layout the page shows: the sow's current stage, or view-only.
  const layout: 'gestation' | 'lactating' | 'history' = !sowWritable
    ? 'history'
    : selectedStatus === 'gestation'
      ? 'gestation'
      : 'lactating'
  // In Gestation, Farrowing Day / After Farrowing / piglet plans wait for the
  // actual farrowing day for their dates.
  const awaitsFarrowing = (type: 'sow' | 'piglet', timingKey: string | null | undefined) =>
    layout === 'gestation' && isDatedAtFarrowingKey(type, timingKey)
  // A current breeding that isn't a confirmed pregnancy yet (or was
  // unsuccessful) has nothing to plan — show a notice, not an empty timeline.
  const awaitingConfirmation =
    !!viewingBreeding && !viewingBreeding.completed && viewingBreeding.pregnancyStatus !== 'confirmed'
  const lactationEnds =
    selectedStatus === 'lactating' && selectedLifecycle.breeding?.farrowingDate
      ? addDaysToDate(selectedLifecycle.breeding.farrowingDate, PLANNED_WEANING_DAYS)
      : null

  const sowRecords = useMemo(() => {
    if (!hasAnyCycle) {
      return records.filter((r) => r.sowId === selectedSowId && r.type === 'sow' && r.breedingId === null)
    }
    if (!viewingBreeding) return []
    return records.filter((r) => r.breedingId === viewingBreeding.id && r.type === 'sow')
  }, [records, selectedSowId, hasAnyCycle, viewingBreeding])

  // The viewed cycle's litter (planned during gestation, or the farrowed one).
  const pigletRecords = useMemo(() => {
    if (!viewingBreeding) return []
    return records.filter((r) => r.breedingId === viewingBreeding.id && r.type === 'piglet')
  }, [records, viewingBreeding])

  // ── The three sections, the same for every stage ──
  // Recommended Schedule suggestions are per section — never written until
  // applied; only those that can still be planned (or, in gestation, that
  // wait for the farrowing day) are offered.
  const cycleFarrowed = Boolean(viewingBreeding?.completed && viewingBreeding?.farrowingDate)
  const keysOf = (cols: typeof SOW_COLS) => new Set(cols.map((c) => c.key))
  const beforeKeys = keysOf(SOW_GESTATION_COLS)
  const afterKeys = keysOf(SOW_AFTER_COLS)
  // Care that isn't on the schedule goes to the section its date falls in.
  const othersIn = (list: VaccinationRecord[], key: VaxSectionKey) =>
    list
      .filter((r) => !r.timingKey && careGroupOf(r, viewingBreeding) === key)
      .sort((a, b) => (a.scheduledDate ?? a.completedDate ?? '').localeCompare(b.scheduledDate ?? b.completedDate ?? ''))
  // Care given (not on the schedule) is dated within her current stage:
  // from her breeding date in gestation, from the farrowing date after.
  const givenMinDate =
    layout === 'gestation'
      ? viewingBreeding?.breedingDate
      : layout === 'lactating'
        ? (viewingBreeding?.farrowingDate ?? undefined)
        : undefined
  // In gestation nothing can have been given after farrowing yet (and the
  // piglets aren't born) — only Before Farrowing can record care given.
  const canRecordGivenIn = (sec: VaxSectionData) =>
    sec.editable && layout !== 'history' && !(layout === 'gestation' && sec.key !== 'before')
  // Still pregnant: After farrowing / Piglets have their own "Other care" too
  // — shown with a note instead of the button, so it doesn't look missing.
  const otherCareWaits = (sec: VaxSectionData) => layout === 'gestation' && sec.key !== 'before'
  const beforeOthers = othersIn(sowRecords, 'before')
  const afterOthers = othersIn(sowRecords, 'after')
  const pigletOthers = othersIn(pigletRecords, 'piglets')
  const beforeRecords = [...sowRecords.filter((r) => r.timingKey && beforeKeys.has(r.timingKey)), ...beforeOthers]
  const afterRecords = [...sowRecords.filter((r) => r.timingKey && afterKeys.has(r.timingKey)), ...afterOthers]
  const countsOf = (list: VaccinationRecord[]) => {
    const done = list.filter((r) => r.completed).length
    const nn = list.filter(isNotNeeded).length
    return nn > 0
      ? t('vaxSectionCountsNotNeeded', { planned: list.length - done - nn, done, nn })
      : t('vaxSectionCounts', { planned: list.length - done, done })
  }
  // Still to do: not done, and still needed.
  const openOf = (list: VaccinationRecord[]) => list.filter((r) => !r.completed && !isNotNeeded(r))
  // Windows are always measured on the FULL column list (a section shows
  // only some columns, but "1 week after" still starts after Farrowing Day).
  const plannable = (type: 'sow' | 'piglet', key: string) =>
    awaitsFarrowing(type, key) ||
    (!!viewingBreedingAnchor &&
      planDateOf(type === 'piglet' ? PIGLET_COLS : SOW_COLS, key, viewingBreedingAnchor, today) !== null)
  // A section's suggestions: those that can still be planned, and those
  // whose timing has passed (kept, but only to record as done).
  const recommendationsIn = (schedule: RecommendedVaxItem[], list: VaccinationRecord[], cols: typeof SOW_COLS) => {
    const keys = keysOf(cols)
    const type = cols === PIGLET_COLS ? 'piglet' : 'sow'
    const all = pendingRecommendations(schedule, list).filter((item) => keys.has(item.timingKey))
    return {
      pending: all.filter((item) => plannable(type, item.timingKey)),
      passed: all.filter((item) => !plannable(type, item.timingKey)),
    }
  }
  const NO_RECOMMENDATIONS = { pending: [], passed: [] }
  const sections: VaxSectionData[] = [
    {
      key: 'before',
      title: t('beforeFarrowingPhase'),
      type: 'sow',
      cols: SOW_GESTATION_COLS,
      records: sowRecords,
      others: beforeOthers,
      editable: layout === 'gestation',
      awaiting: false,
      awaitingKeys: layout === 'gestation' ? ['farrowing'] : undefined,
      farrowedCycle: cycleFarrowed,
      state: layout === 'gestation' ? 'now' : layout === 'lactating' ? 'done' : 'viewOnly',
      openCount: openOf(beforeRecords).length,
      summary: cycleFarrowed
        ? t('vaxDoneMissedSummary', {
            done: beforeRecords.filter((r) => r.completed).length,
            open: openOf(beforeRecords).length,
          })
        : countsOf(beforeRecords),
      ...(layout === 'gestation'
        ? recommendationsIn(RECOMMENDED_SOW_SCHEDULE, sowRecords, SOW_GESTATION_COLS)
        : NO_RECOMMENDATIONS),
    },
    {
      key: 'after',
      title: t('afterFarrowingPhase'),
      type: 'sow',
      cols: SOW_AFTER_COLS,
      records: sowRecords,
      others: afterOthers,
      editable: layout !== 'history' || viewingLitter,
      awaiting: layout === 'gestation',
      farrowedCycle: false,
      state: layout === 'gestation' ? 'waiting' : layout === 'lactating' || viewingLitter ? 'now' : 'viewOnly',
      openCount: openOf(afterRecords).length,
      summary: countsOf(afterRecords),
      ...(layout !== 'history' ? recommendationsIn(RECOMMENDED_SOW_SCHEDULE, sowRecords, SOW_AFTER_COLS) : NO_RECOMMENDATIONS),
    },
    {
      key: 'piglets',
      title: t('vaxPigletViewLabel'),
      type: 'piglet',
      cols: PIGLET_COLS,
      records: pigletRecords,
      others: pigletOthers,
      editable: layout !== 'history' || viewingLitter,
      awaiting: layout === 'gestation',
      farrowedCycle: false,
      state: layout === 'gestation' ? 'waiting' : layout === 'lactating' || viewingLitter ? 'now' : 'viewOnly',
      openCount: openOf(pigletRecords).length,
      summary: countsOf(pigletRecords),
      ...(layout !== 'history' || viewingLitter
        ? recommendationsIn(RECOMMENDED_PIGLET_SCHEDULE, pigletRecords, PIGLET_COLS)
        : NO_RECOMMENDATIONS),
    },
  ]
  // A past cycle shows Before Farrowing plus whichever other section has
  // records (nothing to show for an empty one).
  // How many records a section holds (its schedule + Other care).
  const recordCountIn = (s: VaxSectionData) =>
    s.others.length + s.records.filter((r) => s.cols.some((c) => c.key === r.timingKey)).length
  // The same three sections for every stage. On a view-only cycle the filter
  // shows how many records each holds.
  const visibleSections =
    layout === 'history' ? sections.map((s) => ({ ...s, openCount: recordCountIn(s) })) : sections
  // A view-only cycle with nothing recorded at all: one message, no sections.
  const historyEmpty = layout === 'history' && sections.every((s) => recordCountIn(s) === 0)

  // Opens on the section that matters now: After Farrowing while lactating,
  // Before Farrowing in gestation; a view-only cycle opens on the first
  // section that has records.
  const sectionCtx = `${selectedSowId}|${viewingBreeding?.id ?? ''}|${layout}`
  // The plan she was opened for: its own section first.
  const openedFor = initialRecordId
    ? records.find((r) => r.id === initialRecordId && r.sowId === selectedSowId)
    : undefined
  const openedForSection: VaxSectionKey | null = openedFor
    ? openedFor.type === 'piglet'
      ? 'piglets'
      : openedFor.timingKey && afterKeys.has(openedFor.timingKey)
        ? 'after'
        : 'before'
    : null
  const defaultSection: VaxSectionKey =
    openedForSection ??
    (layout === 'lactating'
      ? 'after'
      : layout === 'history'
        ? (sections.find((s) => recordCountIn(s) > 0)?.key ?? 'before')
        : 'before')
  const wantedSection = pickedSection?.ctx === sectionCtx ? pickedSection.key : defaultSection
  const selectedSection =
    visibleSections.find((s) => s.key === wantedSection) ??
    visibleSections.find((s) => s.key === defaultSection) ??
    visibleSections[0]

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
    // Weaning: a farm event — the same litter window as her After Farrowing
    // card (Weaned picked), so how many is asked here too.
    if (isWeaningPlan(record)) {
      setWeaningFor(record)
      return
    }
    setBusyId(record.id)
    try {
      const updated = await vaccinationRecordApi.complete(record.id)
      upsertLocal(updated)
      showRecords([updated.id], 'flashDone')
      toast.success(t('recordMarkedDone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  /** "Piglets sold" on her weaned litter (or Undo): their plans left are not
   *  needed / back. */
  async function setPigletsSold(litter: Breeding, sold: boolean) {
    setBusyId(litter.id)
    try {
      await breedingApi.setPigletsSold(litter.id, sold)
      await loadRecords(true)
      toast.success(t(sold ? 'litterPigletsSoldToast' : 'litterPigletsSoldUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  /** Saved from her litter window: the server marks her Weaning done (or not
   *  needed) and ends her litter — the same as from her card. */
  async function saveWeaning(record: VaccinationRecord, litter: Breeding, input: LitterEndInput) {
    setBusyId(record.id)
    try {
      const updated = await breedingApi.wean(litter.id, input)
      onBreedingChange?.(updated)
      await loadRecords(true)
      showRecords([record.id], 'flashDone')
      const tag = sows.find((s) => s.id === litter.sowId)?.tagId ?? litter.sowNumber
      const heat = heatAfterLitter(
        input.weanedOn,
        Math.max(0, daysBetween(litter.farrowingDate!, input.weanedOn)),
        (iso) => formatDisplayDate(iso, language).replace(/,? \d{4}$/, ''),
      )
      toast.success(
        `${t('litterSavedFor', { sow: tag })} ${heat.soon ? t('litterHeatLine', { date: heat.date }) : t('litterHeatSecondLine', { date: heat.date })}`,
      )
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      return false
    } finally {
      setBusyId(null)
    }
  }

  async function handleRecordDone() {
    if (!recordingDone || !recordDoneDate) return
    setBusyId(recordingDone.id)
    try {
      const updated = await vaccinationRecordApi.complete(recordingDone.id, { completedDate: recordDoneDate })
      upsertLocal(updated)
      showRecords([updated.id], 'flashDone')
      if (isWeaningPlan(recordingDone)) {
        // Her litter is weaned that day (the server saved it on her farrowing).
        const litterBreeding = breedings.find((b) => b.id === recordingDone.breedingId)
        if (litterBreeding) onBreedingChange?.({ ...litterBreeding, weanedOn: recordDoneDate })
        toast.success(t('weaningRecorded'))
      } else {
        toast.success(t('recordMarkedDone'))
      }
      setRecordingDone(null)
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

  /** Removes the caretaker's task for this plan (they're notified); the
   *  plan stays and can be assigned again. */
  async function confirmUnassign() {
    const plan = unassigning
    const task = plan?.task
    if (!plan || !task) return
    setBusyId(plan.id)
    try {
      await taskApi.remove(task.id)
      upsertLocal({ ...plan, task: null })
      toast.success(t('vaxUnassignedToast', { name: task.assigneeName ?? t('caretakerRoleWord') }))
      setUnassigning(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('vaxUnassignError'))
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
    const cols = item.type === 'piglet' ? PIGLET_COLS : SOW_COLS
    const refDate = viewingBreedingAnchor
    if (!refDate) return
    setAddingContext({
      type: item.type,
      timingKey: item.timingKey,
      timingLabel: timingLabelOf(cols, item.timingKey) ?? undefined,
      // Plans that wait for the farrowing day are saved without a date.
      scheduledDate: awaitsFarrowing(item.type, item.timingKey)
        ? undefined
        : (colDateOf(cols, item.timingKey, refDate) ?? undefined),
      initialName: item.name,
      initialCategory: item.category,
    })
    setScheduleSection(null)
  }

  // Bulk "Apply Recommended Schedule" — creates every currently-pending
  // suggestion for the active view in one go, each Planned (never
  // completed) with its slot's own default scheduled date. Re-running this
  // is safe: the pending list is recomputed from live records each time, so
  // anything already applied simply won't be in `items` again.
  async function handleApplyRecommendedSchedule() {
    const items = sections.find((s) => s.key === applySection)?.pending ?? []
    const refDate = viewingBreedingAnchor
    const breedingId = viewingBreeding?.id
    if (items.length === 0 || !refDate || !breedingId || !selectedSowId) {
      setApplySection(null)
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
            scheduledDate: awaitsFarrowing(item.type, item.timingKey)
              ? undefined
              : (planDateOf(item.type === 'piglet' ? PIGLET_COLS : SOW_COLS, item.timingKey, refDate, today) ??
                undefined),
          }),
        ),
      )
      let createdCount = 0
      const createdIds: string[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          upsertLocal(result.value)
          createdIds.push(result.value.id)
          createdCount++
        }
      }
      showRecords(createdIds, 'flashJustAdded')
      const failedCount = results.length - createdCount
      if (failedCount === 0) {
        toast.success(t('vaxScheduleAppliedSuccess', { n: createdCount }))
      } else {
        toast.error(
          t('vaxScheduleAppliedPartial', {
            created: createdCount,
            failed: failedCount,
          }),
        )
      }
    } finally {
      setApplyingSchedule(false)
      setApplySection(null)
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

  // New records belong to the viewed cycle (piglets included).
  const addingBreedingId = hasAnyCycle ? (viewingBreeding?.id ?? null) : null
  const addingSowLabel =
    addingContext?.type === 'piglet'
      ? t('vaxLitterLabel', { sow: selectedSow?.tagId ?? '' })
      : (selectedSow?.tagId ?? '')
  // The cycle's farrowing date (expected while in gestation) — every
  // timeline-linked record's dates are measured from it.
  const addingCycleAnchor = hasAnyCycle ? (viewingBreedingAnchor ?? undefined) : undefined

  const lactatingBreeding = selectedStatus === 'lactating' ? selectedLifecycle.breeding : null
  const lactationDay = lactatingBreeding?.farrowingDate ? daysBetween(lactatingBreeding.farrowingDate, today) : 0
  // One weaning date everywhere: her planned Weaning (30 days after).
  const lactationTotal = Math.max(PLANNED_WEANING_DAYS, lactationDay)
  const lactationProgress = Math.min(100, Math.round((lactationDay / lactationTotal) * 100))
  // Her cycles: the current one first, then the past ones, newest first.
  const cycleChips = [
    ...(currentBreeding
      ? [
          {
            key: 'current',
            current: true,
            title: t('vaxCycleNumberLabel', { n: cycleNumbers[currentBreeding.id] }),
            sub: t('vaxCycleNowSub', { date: formatDate(currentBreeding.breedingDate) }),
          },
        ]
      : []),
    ...completedBreedingsDesc.map((b) => ({
      key: b.id,
      current: false,
      title: t('vaxCycleNumberLabel', { n: cycleNumbers[b.id] }),
      sub: b.farrowingDate ? t('vaxCycleFarrowedSub', { date: formatDate(b.farrowingDate) }) : t('completedLabel'),
    })),
  ]
  // "Give to caretaker": who is picked in the window itself.
  const activeCaretakers = (caretakers ?? []).filter((c) => c.status === 'active')

  // The plan being deleted has a caretaker task: it goes too (warned first).
  const deletingTask = deletingId ? (records.find((r) => r.id === deletingId)?.task ?? null) : null
  const scheduleData = sections.find((s) => s.key === scheduleSection) ?? null

  return (
    <div className="space-y-4">
      {/* Sow selector + Sow/Piglet toggle */}
      <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
        {/* In Gestation / Not in Gestation filter — the same pill switch as
            Sow Management → Sows (neutral-100 track, active tab white with a
            soft shadow, status dot + count). It narrows Select Sow below;
            an empty group can't be chosen. */}
        {focused && selectedOption && (
          <div data-testid="vax-focused-sow" className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-lg font-semibold text-neutral-900">{selectedOption.tagId}</span>
            <span className="text-sm text-neutral-500">{selectedOption.breed || '—'}</span>
          </div>
        )}
        {!focused && (
        <>
        <div className="mb-3 inline-flex gap-0 rounded-xl bg-neutral-100 p-1">
          {(
            [
              {
                group: 'active',
                labelKey: 'vaxActiveSowsChip',
              },
              {
                group: 'none',
                labelKey: 'notInGestationSectionTitle',
              },
            ] as const
          ).map((chip) => {
            const active = chip.group === selectedGroup
            const count = sowsByGroup[chip.group].length
            return (
              <button
                key={chip.labelKey}
                type="button"
                aria-pressed={active}
                data-testid={`vax-status-${chip.group}`}
                disabled={count === 0}
                onClick={() => selectGroupFilter(chip.group)}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {t(chip.labelKey)} ({count})
                {/* Overdue (red) / due this week (amber) in this group. */}
                {dueByGroup[chip.group].overdue > 0 && (
                  <span
                    data-testid={`vax-status-${chip.group}-overdue`}
                    title={t('vaxOverdueCount', { n: dueByGroup[chip.group].overdue })}
                    className="inline-flex min-w-[20px] items-center justify-center rounded-full border border-red-200 bg-red-50 px-1.5 text-[11px] font-semibold text-red-700"
                  >
                    {dueByGroup[chip.group].overdue}
                  </span>
                )}
                {dueByGroup[chip.group].dueSoon > 0 && (
                  <span
                    data-testid={`vax-status-${chip.group}-due`}
                    title={t('vaxDueWeekCount', { n: dueByGroup[chip.group].dueSoon })}
                    className="inline-flex min-w-[20px] items-center justify-center rounded-full border border-amber-200 bg-amber-50 px-1.5 text-[11px] font-semibold text-amber-700"
                  >
                    {dueByGroup[chip.group].dueSoon}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="vax-sow-select"
            className="flex-shrink-0 text-xs font-bold uppercase tracking-wider text-neutral-500"
          >
            {t('vaxSelectSowLabel')}
          </label>
          <VaxSowPicker
            label={t('vaxSelectSowLabel')}
            options={sowOptions}
            value={selectedSowId}
            onChange={pickSow}
          />
        </div>

        {nextWithCare && selectedOption && (
          <div
            data-testid="vax-next-sow"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            <span>✓ {t('vaxNothingDueFor', { sow: selectedOption.tagId })}</span>
            <button
              type="button"
              onClick={() => pickSow(nextWithCare.id)}
              className="flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
            >
              {t('vaxNextWithCare')} {nextWithCare.tagId} (
              {nextWithCare.overdue > 0
                ? t('vaxOverdueCount', { n: nextWithCare.overdue })
                : t('vaxDueWeekCount', { n: nextWithCare.dueSoon })}
              ) ›
            </button>
          </div>
        )}
        </>
        )}

        {/* Her cycles — one row, only when she has more than one. The
            current cycle is green; a picked one gets a green outline. */}
        {cycleChips.length > 1 && (
          <div data-testid="vax-cycle-row" className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
            <span className="mr-1 text-xs font-bold uppercase tracking-wider text-neutral-500">{t('vaxCycleRowLabel')}</span>
            {cycleChips.map((c) => {
              const picked = c.key === cycleId
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={picked}
                  data-testid={`vax-cycle-${c.key}`}
                  onClick={() => setCycleId(c.key)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors ${
                    picked
                      ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500'
                      : 'border-neutral-200 bg-white hover:bg-neutral-50'
                  }`}
                >
                  {c.current && <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />}
                  <span className={`font-bold ${c.current ? 'text-emerald-700' : 'text-neutral-800'}`}>{c.title}</span>
                  <span className="text-neutral-500">{c.sub}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* On her current cycle: what's still to do for her last litter
          (hers and the piglets'), right here — Mark done without opening
          the old cycle. */}
      {litterOpen && litter && litterWeaning && viewingBreeding?.id !== litter.id &&
        litterToDo.length + litterNotNeeded.length > 0 && (
          <div
            data-testid="vax-litter-open-strip"
            className="overflow-hidden rounded-2xl border border-pink-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-3 border-b border-pink-100 bg-pink-50 px-4 py-2.5">
              <Info className="size-4 flex-shrink-0 text-pink-600" />
              <span className="flex-1 text-sm font-semibold text-pink-800">
                {t('vaxLitterStillOpen', { date: formatDate(litterWeaning) })}
              </span>
              <button
                type="button"
                data-testid="vax-open-litter-cycle"
                onClick={() => setCycleId(litter.id)}
                className="rounded-lg border border-pink-300 bg-white px-3 py-1.5 text-xs font-semibold text-pink-800 transition-colors hover:bg-pink-100"
              >
                {t('vaxOpenCycleN', { n: cycleNumbers[litter.id] ?? '' })}
              </button>
            </div>
            <ul className="divide-y divide-neutral-100">
              {litterToDo.slice(0, LITTER_ROWS).map((r) => {
                const from = completableFromOf(r, litter.farrowingDate ?? null)
                const status = vaxRecordStatus(r, { today, completableFrom: from })
                const overdue = r.scheduledDate! < today
                const thisWeek = !overdue && r.scheduledDate! <= addDaysToDate(today, 7)
                return (
                  <li
                    key={r.id}
                    data-testid={`vax-litter-row-${r.id}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-900">{r.name}</span>
                      <span className="text-xs text-neutral-500">
                        {r.type === 'piglet' ? t('vaxPigletViewLabel') : t('afterFarrowingPhase')} ·{' '}
                        {formatDate(r.scheduledDate!)}
                      </span>
                    </span>
                    {overdue && (
                      <span className="whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                        {t(status.label.key, status.label.values)}
                      </span>
                    )}
                    {thisWeek && (
                      <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                        {t(status.label.key, status.label.values)}
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="vax-litter-done"
                      onClick={() => handleComplete(r)}
                      disabled={busyId === r.id || status.blockedReason !== null}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
                    >
                      <Check className="size-3.5" />
                      {status.blockedReason ? t(status.blockedReason.key, status.blockedReason.values) : t('markDone')}
                    </button>
                  </li>
                )
              })}
              {litterNotNeeded.map((r) => (
                <li
                  key={r.id}
                  data-testid={`vax-litter-not-needed-${r.id}`}
                  className="flex items-center gap-3 bg-neutral-50/60 px-4 py-2.5 text-sm text-neutral-400"
                >
                  <span className="font-semibold">{r.name}</span>
                  <span className="text-xs">— {t('vaxNotNeededAlreadyBred')}</span>
                </li>
              ))}
            </ul>
            {litterToDo.length > LITTER_ROWS && (
              <button
                type="button"
                data-testid="vax-litter-see-all"
                onClick={() => setCycleId(litter.id)}
                className="w-full border-t border-neutral-100 px-4 py-2 text-left text-xs font-semibold text-pink-700 hover:bg-pink-50"
              >
                {t('vaxLitterSeeAll', { n: litterToDo.length })}
              </button>
            )}
          </div>
        )}

      {/* Viewing a past cycle while she has a current one: one clear strip
          with the way back. */}
      {currentBreeding && cycleId !== 'current' && viewingBreeding && (
        <div
          data-testid="vax-past-cycle-strip"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5"
        >
          <History className="size-4 flex-shrink-0 text-amber-600" />
          <span className="flex-1 text-sm font-semibold text-amber-800">
            {t(viewingLitter ? 'vaxViewingLitterCycle' : 'vaxViewingPastCycle', {
              n: cycleNumbers[viewingBreeding.id] ?? '',
              date: litterWeaning ? formatDate(litterWeaning) : '',
            })}
          </span>
          <button
            type="button"
            data-testid="vax-back-to-current"
            onClick={() => setCycleId('current')}
            className="flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
          >
            <ArrowLeft className="size-3.5" />
            {t('vaxBackToCurrentCycle')}
          </button>
        </div>
      )}

      {/* ── Stage header ── */}
      {layout === 'gestation' && viewingBreeding && gestationInfo && (
        <>
          {/* In Gestation — one header line. */}
          <div
            data-testid="vax-stage-gestation"
            className="space-y-3 rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="mr-auto flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                <span className="text-base font-bold text-neutral-900">{t('inGestationSectionTitle')}</span>
                <span className="text-sm font-semibold text-emerald-700">
                  {t('vaxGestationValueLabel', {
                    day: gestationInfo.gestationDay,
                    total: gestationInfo.gestationLength,
                    week: gestationInfo.gestationWeek,
                  })}
                </span>
              </div>
              <SummaryField label={t('vaxBreedingDateLabel')} value={formatDate(viewingBreeding.breedingDate)} />
              <SummaryField
                label={t('vaxExpFarrowingLabel')}
                value={formatDate(viewingBreeding.expectedFarrowingDate)}
              />
              <SummaryField
                label={t('vaxDaysToFarrowingLabel')}
                value={
                  gestationInfo.daysToFarrowing === null
                    ? '—'
                    : gestationInfo.daysToFarrowing > 0
                      ? t('vaxDaysCountLabel', {
                          n: gestationInfo.daysToFarrowing,
                        })
                      : gestationInfo.daysToFarrowing === 0
                        ? t('vaxTodayExclaim')
                        : t('vaxDaysOverdueLabel', {
                            n: -gestationInfo.daysToFarrowing,
                          })
                }
                tone={GESTATION_PHASE_TONE[gestationInfo.phase]}
              />
            </div>
            <StageProgress
              tone="emerald"
              progress={gestationInfo.progress}
              start={t('vaxBreedingPoleLabel')}
              middle={t('vaxProgressGestationLabel', {
                progress: gestationInfo.progress,
              })}
              end={t('vaxFarrowingPoleLabel')}
            />
            <StageNote tone="emerald" testId="vax-gestation-note">
              {t('vaxGestationNote')}
            </StageNote>
          </div>

        </>
      )}
      {layout === 'lactating' && lactatingBreeding?.farrowingDate && (
        <>
          {/* Lactating — farrowing facts + lactation day in one header. */}
          <div
            data-testid="vax-stage-lactating"
            className="space-y-3 rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="mr-auto flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="size-2.5 rounded-full bg-pink-500" />
                <span className="text-base font-bold text-neutral-900">{t('lactatingSectionTitle')}</span>
                <span className="text-sm font-semibold text-pink-700">
                  {t('vaxLactationValueLabel', {
                    day: lactationDay,
                    total: lactationTotal,
                  })}
                </span>
              </div>
              <SummaryField label={t('vaxFarrowingDateLabel')} value={formatDate(lactatingBreeding.farrowingDate)} />
              <SummaryField label={t('vaxBornAliveLabel')} value={String(lactatingBreeding.bornAlive ?? '—')} />
              <SummaryField label={t('vaxTotalBornLabel')} value={String(lactatingBreeding.totalBorn ?? '—')} />
              <SummaryField
                label={t('vaxLactationEndsLabel')}
                value={formatDate(lactationEnds)}
                tone="font-bold text-pink-700"
              />
            </div>
            <StageProgress
              tone="pink"
              progress={lactationProgress}
              start={t('vaxFarrowingPoleLabel')}
              middle={`${lactationProgress}%`}
              end={t('vaxWeaningPoleLabel')}
            />
            <StageNote tone="pink" testId="vax-lactating-note">
              {t('vaxLactatingNote', { date: formatDate(lactationEnds) })}
            </StageNote>
          </div>

        </>
      )}
      {layout === 'history' && (
        <>
          {/* View-only: not in gestation / lactating, awaiting a pregnancy
              check, or a past cycle opened from the cycle picker. */}
          {/* Not when the awaiting card below already says it. */}
          {!(currentBreeding && cycleId !== 'current') &&
            !(awaitingConfirmation && cycleId === 'current' && sowRecords.length === 0 && pigletRecords.length === 0) && (
          <StageNote tone="blue" testId="vax-view-only-note">
            {t(
              awaitingConfirmation
                ? 'vaxAwaitingConfirmationNote'
                : selectedStatus === 'none'
                  ? 'vaxViewOnlyNote'
                  : 'vaxPastCycleViewOnlyNote',
            )}
          </StageNote>
          )}
          {hasAnyCycle && (
            <>
              {/* Gestation Summary panel */}
              {viewingBreeding && gestationInfo && (
                <div className="rounded-2xl border border-neutral-100 bg-white px-5 py-4 shadow-sm">
                  {isViewingHistory && !sowWritable && (
                    <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
                      <History className="size-3.5 flex-shrink-0 text-amber-600" />
                      <span className="text-xs font-semibold text-amber-700">
                        {t('vaxViewingHistoryCycleLabel', {
                          n: cycleNumbers[viewingBreeding.id],
                        })}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-8 gap-y-3">
                    <SummaryField label={t('vaxSowIdLabel')} value={viewingBreeding.sowNumber} bold />
                    <SummaryField
                      label={t('vaxBreedLabel')}
                      value={selectedSow?.breed || viewingBreeding.breed || '—'}
                    />
                    <SummaryField
                      label={t('vaxBreedingDateLabel')}
                      value={formatDate(viewingBreeding.breedingDate)}
                    />
                    <SummaryField
                      label={t('vaxExpFarrowingLabel')}
                      value={formatDate(viewingBreeding.expectedFarrowingDate)}
                    />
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
                        <SummaryField
                          label={t('vaxBornAliveLabel')}
                          value={String(viewingBreeding.bornAlive ?? '—')}
                        />
                        <SummaryField
                          label={t('vaxTotalBornLabel')}
                          value={String(viewingBreeding.totalBorn ?? '—')}
                        />
                      </>
                    ) : (
                      <SummaryField
                        label={t('vaxGestationLabel')}
                        value={t('vaxGestationValueLabel', {
                          day: gestationInfo.gestationDay,
                          total: gestationInfo.gestationLength,
                          week: gestationInfo.gestationWeek,
                        })}
                        tone="text-neutral-700 font-semibold"
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── One layout for every stage: Before Farrowing · After Farrowing ·
          Piglets, always in this order. Only each section's state badge,
          whether it starts open, and whether it can be edited change. ── */}
      {hasAnyCycle ? (
        awaitingConfirmation && cycleId === 'current' && sowRecords.length === 0 && pigletRecords.length === 0 ? (
          <div
            data-testid="vax-awaiting-confirmation"
            className="flex items-start gap-2 rounded-2xl border border-blue-100 bg-blue-50/60 px-5 py-6"
          >
            <Info className="mt-0.5 size-4 flex-shrink-0 text-blue-500" />
            <p className="text-sm leading-relaxed text-blue-800">{t('vaxAwaitingConfirmationNote')}</p>
          </div>
        ) : viewingBreeding && viewingBreedingAnchor ? (
          historyEmpty ? (
            <div
              data-testid="vax-history-empty"
              className="rounded-2xl border border-neutral-100 bg-white px-5 py-10 text-center"
            >
              <Syringe className="mx-auto mb-3 size-10 text-neutral-300" />
              <p className="text-sm text-neutral-500">
                {t('vaxCycleNothingRecorded', { n: cycleNumbers[viewingBreeding.id] ?? '' })}
              </p>
            </div>
          ) : (
          <div key={`${selectedSowId}-${cycleId}`} data-testid="vax-sections" className="anim-page anim-list space-y-3">
            {visibleSections.length > 1 && (
              <VaxSectionFilter
                options={visibleSections}
                selected={selectedSection.key}
                onSelect={(key) => setPickedSection({ ctx: sectionCtx, key })}
              />
            )}
            {/* A view-only cycle's empty section: say so, not an empty grid. */}
            {layout === 'history' && recordCountIn(selectedSection) === 0 ? (
              <div
                data-testid={`vax-section-empty-${selectedSection.key}`}
                className="rounded-2xl border border-neutral-100 bg-white px-5 py-10 text-center text-sm text-neutral-500"
              >
                {t('vaxSectionNothingRecorded', { section: selectedSection.title })}
              </div>
            ) : [selectedSection].map((sec) => (
              <VaxSection
                key={`${viewingBreeding.id}-${layout}-${sec.key}`}
                testId={`vax-section-${sec.key}`}
                title={sec.title}
                state={sec.state}
                summary={sec.summary}
                recommended={
                  sec.editable && sec.pending.length + sec.passed.length > 0
                    ? {
                        count: sec.pending.length + sec.passed.length,
                        onView: () => setScheduleSection(sec.key),
                        // Apply all only plans what can still be planned.
                        onApply: sec.pending.length > 0 ? () => setApplySection(sec.key) : undefined,
                      }
                    : null
                }
              >
                {/* Her litter has ended: weaned (early?) or Weaning not needed. */}
                {(sec.key === 'after' || sec.key === 'piglets') && (
                  <LitterEndedLine
                    breeding={viewingBreeding}
                    pigletsSold={pigletsSoldFor(viewingBreeding.id, records)}
                    // Her weaned piglets sold — while her litter's care is open.
                    onPigletsSold={
                      viewingLitter && viewingBreeding.litterEndReason === 'weaned'
                        ? () => void setPigletsSold(viewingBreeding, true)
                        : undefined
                    }
                    onUndoPigletsSold={viewingLitter ? () => void setPigletsSold(viewingBreeding, false) : undefined}
                    busy={busyId === viewingBreeding.id}
                  />
                )}
                <VaxTimeline
                  bare
                  cols={sec.cols}
                  refDate={viewingBreedingAnchor}
                  records={sec.records.filter((r) => !isNotNeeded(r))}
                  busyId={busyId}
                  readOnly={!sec.editable}
                  awaitingFarrowing={sec.awaiting}
                  awaitingKeys={sec.awaitingKeys}
                  farrowedCycle={sec.farrowedCycle}
                  ended={cycleEnded && !sec.editable}
                  notNeededOf={notNeededOf}
                  noAddKeys={viewingLitter ? [FLUSHING_KEY] : undefined}
                  onRecordDone={setRecordingDone}
                  onAddToCol={(key, date, label) =>
                    setAddingContext({
                      type: sec.type,
                      timingKey: key,
                      timingLabel: label,
                      scheduledDate: date,
                    })
                  }
                  onComplete={handleComplete}
                  onUndo={handleUndo}
                  onEdit={setEditingRecord}
                  onDelete={setDeletingId}
                  onAssign={sec.editable ? openAssign : undefined}
                  onUnassign={sec.editable ? setUnassigning : undefined}
                />
                {/* Care that isn't on the schedule — e.g. medicine for a sick
                    sow — in the section its date falls in. */}
                {(sec.others.some((r) => !isNotNeeded(r)) || canRecordGivenIn(sec) || otherCareWaits(sec)) && (
                  <div data-testid={`vax-other-care-${sec.key}`} className="border-t border-neutral-100 px-4 py-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                        {t('careOtherTitle')}{' '}
                        <span className="font-normal normal-case tracking-normal">· {t('careOtherHint')}</span>
                      </p>
                      {canRecordGivenIn(sec) && (
                        <button
                          type="button"
                          data-testid={`vax-record-given-${sec.key}`}
                          onClick={() => setAddingContext({ type: sec.type, recordGiven: true })}
                          className="flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          <Plus className="size-3.5" />
                          {t('careRecordGivenButton')}
                        </button>
                      )}
                    </div>
                    {sec.others.every(isNotNeeded) ? (
                      <p data-testid={`vax-other-care-note-${sec.key}`} className="text-xs text-neutral-400">
                        {t(otherCareWaits(sec) ? 'careOtherAfterFarrowing' : 'careOtherEmpty')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {sec.others.filter((r) => !isNotNeeded(r)).map((record) => (
                          <VaxRecordCard
                            key={record.id}
                            record={record}
                            readOnly={!sec.editable}
                            ended={cycleEnded && !sec.editable}
                            notNeeded={notNeededOf(record)}
                            onRecordDone={() => setRecordingDone(record)}
                            busy={busyId === record.id}
                            onComplete={() => handleComplete(record)}
                            onUndo={() => handleUndo(record)}
                            onEdit={() => setEditingRecord(record)}
                            onDelete={() => setDeletingId(record.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {/* Never done, and not needed any more: folded, view only. */}
                <VaxNotNeededFold
                  testId={`vax-not-needed-${sec.key}`}
                  records={[
                    ...sec.records.filter((r) => isNotNeeded(r) && sec.cols.some((c) => c.key === r.timingKey)),
                    ...sec.others.filter(isNotNeeded),
                  ]}
                />
              </VaxSection>
            ))}
          </div>
          )
        ) : (
          <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
            <Syringe className="mx-auto mb-4 size-16 text-neutral-300" />
            <p className="text-sm text-neutral-500">{t('vaxNoActiveCycleMessage')}</p>
          </div>
        )
      ) : (
        <>
          {/* No breeding cycle at all — flat scheduled-date list, never
              forced into a farrowing-relative timeline. */}
          <div className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
            <PiggyBank className="mt-0.5 size-4 flex-shrink-0 text-neutral-400" />
            <p className="text-xs leading-relaxed text-neutral-600">{t('vaxNoBreedingCycleNotice')}</p>
          </div>

          <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
            {t('vaxScheduledRecordsSectionLabel')}
          </h3>

          {sowRecords.length === 0 ? (
            <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center">
              <p className="text-sm text-neutral-400">{t('vaxEmptyStateMessage')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...sowRecords]
                .sort((a, b) =>
                  (a.scheduledDate ?? a.completedDate ?? '').localeCompare(
                    b.scheduledDate ?? b.completedDate ?? '',
                  ),
                )
                .map((record) => (
                  <VaxRecordCard
                    key={record.id}
                    record={record}
                    readOnly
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

      {addingContext && selectedSowId && sowWritable && (
        <AddEditVaxRecordModal
          mode="create"
          sowId={selectedSowId}
          breedingId={addingBreedingId}
          type={addingContext.type}
          sowLabel={addingSowLabel}
          timingKey={addingContext.timingKey}
          plannedNames={records
            .filter(
              (r) =>
                r.breedingId === addingBreedingId &&
                r.type === addingContext.type &&
                r.timingKey === addingContext.timingKey,
            )
            .map((r) => r.name)}
          timingLabel={addingContext.timingLabel}
          scheduledDate={addingContext.scheduledDate}
          cycleAnchor={addingCycleAnchor}
          awaitingFarrowing={awaitsFarrowing(addingContext.type, addingContext.timingKey)}
          initialName={addingContext.initialName}
          initialCategory={addingContext.initialCategory}
          recordGiven={addingContext.recordGiven}
          givenMinDate={givenMinDate}
          onClose={() => setAddingContext(null)}
          onSaved={(record) => {
            upsertLocal(record)
            setAddingContext(null)
            showRecords([record.id], 'flashJustAdded')
          }}
        />
      )}

      {editingRecord && (
        <AddEditVaxRecordModal
          mode="edit"
          record={editingRecord}
          awaitingFarrowing={!editingRecord.completed && awaitsFarrowing(editingRecord.type, editingRecord.timingKey)}
          cycleAnchor={viewingBreedingAnchor ?? undefined}
          givenMinDate={givenMinDate}
          onClose={() => setEditingRecord(null)}
          onSaved={(record) => {
            upsertLocal(record)
            setEditingRecord(null)
            showRecords([record.id], 'flashUpdated')
          }}
        />
      )}

      {scheduleData && (
        <RecommendedScheduleModal
          cols={scheduleData.cols}
          pending={scheduleData.pending}
          passed={scheduleData.passed}
          onAdd={handleAddRecommendation}
          onClose={() => setScheduleSection(null)}
        />
      )}

      {/* Apply Recommended Schedule confirmation — shown before anything is
          created, per explicit requirement. */}
      {applySection && (
        <ConfirmDialog
          icon={CalendarCheck}
          tone="emerald"
          title={t('vaxApplyScheduleConfirmTitle')}
          message={t('vaxApplyScheduleConfirmMessage')}
          cancelLabel={t('cancel')}
          confirmLabel={t('vaxApplyScheduleButton')}
          busy={applyingSchedule}
          onCancel={() => setApplySection(null)}
          onConfirm={handleApplyRecommendedSchedule}
        />
      )}

      {assigningPlan && (
        <CreateCaretakerTaskModal
          chooseFrom={activeCaretakers}
          sows={sows}
          preset={{ plan: assigningPlan }}
          onClose={() => setAssigningPlan(null)}
          onCreated={(task) => {
            // Show "Assigned to …" on the plan right away.
            if (task.vaccinationRecordId === assigningPlan.id) {
              upsertLocal({
                ...assigningPlan,
                task: {
                  id: task.id,
                  assignedTo: task.assignedTo,
                  assigneeName: activeCaretakers.find((c) => c.id === task.assignedTo)?.name ?? null,
                  completed: task.completed,
                  dueDate: task.dueDate,
                  title: task.title,
                },
              })
              showRecords([assigningPlan.id], 'flashAssigned')
            }
          }}
        />
      )}

      {/* Unassign confirmation — the caretaker's task goes, the plan stays. */}
      {unassigning?.task && (
        <ConfirmDialog
          icon={UserMinus}
          title={t('vaxUnassignConfirmTitle', { name: unassigning.task.assigneeName ?? t('caretakerRoleWord') })}
          message={t('vaxUnassignConfirmMessage', {
            name: unassigning.task.assigneeName ?? t('caretakerRoleWord'),
            plan: unassigning.name,
            date: formatDate(unassigning.task.dueDate),
          })}
          cancelLabel={t('cancel')}
          confirmLabel={t('vaxUnassign')}
          testId="vax-unassign-confirm"
          confirmTestId="vax-unassign-confirm-button"
          busy={busyId === unassigning.id}
          onCancel={() => setUnassigning(null)}
          onConfirm={confirmUnassign}
        />
      )}

      {weaningFor &&
        (() => {
          const litter = breedings.find((b) => b.id === weaningFor.breedingId)
          if (!litter?.farrowingDate) return null
          return (
            <LitterEndWindow
              startWeaned
              breeding={litter}
              sowTag={sows.find((s) => s.id === litter.sowId)?.tagId ?? litter.sowNumber}
              busy={busyId === weaningFor.id}
              onClose={() => setWeaningFor(null)}
              onSave={(input) => saveWeaning(weaningFor, litter, input)}
            />
          )
        })()}
      {/* Delete confirmation overlay — same pattern as AssessmentHistoryModal. */}
      {recordingDone && (
        <Modal
          open
          onClose={() => setRecordingDone(null)}
          title={isWeaningPlan(recordingDone) ? t('weaningWhenTitle') : t('vaxRecordAsDoneTitle', { name: recordingDone.name })}
        >
          <div className="space-y-4 p-6">
            <p className="text-sm text-neutral-600">
              {isWeaningPlan(recordingDone) ? t('weaningHint') : t('vaxRecordAsDoneHint')}
            </p>
            <DateField
              label={isWeaningPlan(recordingDone) ? t('weanedOnLabel') : t('vaxRecordAsDoneDate')}
              value={recordDoneDate}
              onChange={setRecordDoneDate}
              minDate={
                completableFromOf(recordingDone, planRefDate(recordingDone, breedings) ?? viewingBreedingAnchor) ?? undefined
              }
              maxDate={today}
            />
            <ModalFooter>
              <Button
                fullWidth
                size="lg"
                loading={busyId === recordingDone.id}
                disabled={!recordDoneDate}
                onClick={() => void handleRecordDone()}
              >
                {isWeaningPlan(recordingDone) ? t('recordWeaningButton') : t('vaxRecordAsDone')}
              </Button>
            </ModalFooter>
          </div>
        </Modal>
      )}
      {deletingId && (
        <ConfirmDialog
          icon={Trash2}
          title={t('deleteRecordConfirmTitle')}
          message={t('deleteRecordConfirmMessage')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busyId === deletingId}
          onCancel={() => setDeletingId(null)}
          onConfirm={confirmDelete}
        >
          {deletingTask && (
            <p
              data-testid="vax-delete-with-task"
              className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              {t('vaxDeleteWithTaskMessage', { name: deletingTask.assigneeName ?? t('caretakerRoleWord') })}
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  )
}

const GESTATION_PHASE_TONE: Record<string, string> = {
  unknown: 'font-semibold text-neutral-700',
  before: 'text-emerald-700 font-bold',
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
