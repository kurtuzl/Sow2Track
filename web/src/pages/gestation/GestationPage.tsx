import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { getMyProfile } from '../../lib/api/users'
import { AssignHeatCheckModal } from '../../components/gestation/AssignHeatCheckModal'
import type { OpenHeatTask, PregnancyCheck, PregnancyCheckInput } from '../../lib/pregnancyCheck'
import { ArrowLeft, HeartCrack, Info, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { BreedingFormModal } from '../../components/gestation/BreedingFormModal'
import { EditBreedingModal } from '../../components/gestation/EditBreedingModal'
import { GestationCard } from '../../components/gestation/GestationCard'
import { PendingBreedingCard } from '../../components/gestation/PendingBreedingCard'
import { AfterFarrowingCard } from '../../components/gestation/AfterFarrowingCard'
import { CareRow } from '../../components/gestation/CareRow'
import { noLiveLitter, sowLifecycleOf } from '../../lib/vaccinationTimeline'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { ArchiveSowDialog } from '../../components/sows/ArchiveSowDialog'
import { UsePreviousPlanModal } from '../../components/gestation/UsePreviousPlanModal'
import { PregnancyLostModal } from '../../components/gestation/PregnancyLostModal'
import { RebreedAskDialog } from '../../components/gestation/RebreedAskDialog'
import { breedingApi, type LitterEndInput, type NotPregnantReason, type RebreedInput } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import {
  addDaysToDate,
  farrowingDayPlanOf,
  PEN_CLEANING,
  PEN_TRANSFER,
  penCleaningOf,
  penTransferOf,
} from '../../lib/vaccinationTimeline'
import type { TranslationKey } from '../../lib/i18n/translations'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { daysUntilFarrowing, gestationDay } from '../../lib/gestation'
import { formatDisplayDate, formatTimeString12h, getTodayString } from '../../lib/dates'
import { attemptChecks, checkRowsOf, checkStatusOf, heatCheckErrorText, recordBlockOf } from '../../lib/pregnancyCheck'
import { FLASH_MS, flashElement } from '../../lib/flash'
import { sowCard, useFlash } from '../../hooks/useFlash'
import { flashElements } from '../../lib/flash'
import { TaskBanner } from '../../components/ui/TaskBanner'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Caretaker, LostReason, PreviousPlan, PreviousPlanItem, Sow, Task, VaccinationRecord } from '../../lib/types'
import { FarrowingHandlerLine } from '../../components/gestation/FarrowingHandlerLine'
import { caretakerApi } from '../../lib/api/caretakers'
import { taskApi } from '../../lib/api/tasks'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { DeleteSummary, DeleteWithCodeModal } from '../../components/ui/DeleteWithCodeModal'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { caretakerReturnPath, type BackToCaretaker } from '../../lib/backToCaretaker'
import { calendarReturnState, type BackToCalendar } from '../../lib/backToCalendar'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { ViewAllSowsButton } from '../../components/ui/ViewAllSowsButton'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { PenFilter } from '../../components/pens/PenControls'
import { OpenCard, ShortListCount, ShortListSwitch, ShortListTip } from '../../components/shortList/ShortList'
import { AfterFarrowingShortRow, AwaitingShortRow, GestationShortRow } from '../../components/gestation/BreedingShortRows'
import { useShortList } from '../../hooks/useShortList'
import { farmPens, inPen, savePenFilter, savedPenFilter } from '../../lib/pens'

/** A Heat Check task the page was opened from. */
type HeatTaskFocus = {
  /** The Heat Check task — null for my own heat check (no task). */
  id: string | null
  /** My own heat check's card on Tasks (to outline on the way back). */
  workId?: string
  sowId: string | null
  title: string
  dueDate: string
  /** My own heat check: the window's last day ("Nov 1 – Nov 7"). */
  dueTo?: string
  /** My own heat check: which window (1st / 2nd). */
  round?: 1 | 2
  dueTime?: string | null
}

/** Which list the page shows. */
type GestationView = 'gestation' | 'awaiting' | 'rebreed' | 'after'

export function GestationPage() {
  const { t, language } = useLanguage()
  const [sows, setSows] = useState<Sow[]>([])
  // Sows in Gestation: everyone / yours / one caretaker's (their id).
  const [farrowFilter, setFarrowFilter] = useState<string>('all')
  // For "Caretaker: … · Change" on each card.
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  useEffect(() => {
    caretakerApi.list().then(setCaretakers).catch(() => {})
  }, [])

  const [boars, setBoars] = useState<Boar[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const location = useLocation()
  // From Sows & Boars ("Breed her →"): New Breeding opens with her picked.
  const askedBreedSow = (location.state as { breedSowId?: string } | null)?.breedSowId ?? null
  const [createOpen, setCreateOpen] = useState(() => askedBreedSow !== null)
  // "Breed her" (after her piglets were recorded): the form opens with her picked.
  const [breedFor, setBreedFor] = useState<string | null>(() => askedBreedSow)
  // Opened from a caretaker's details: back reopens them on that task.
  const backToCaretaker = (location.state as { backToCaretaker?: BackToCaretaker } | null)?.backToCaretaker ?? null
  const navigate = useNavigate()
  // "Sow died?" on a card: her Archive window, Died already picked (nursing:
  // it asks about her piglets there too).
  // "Sow died?" — her Archive window right here (Died already picked); you
  // stay on this tab, with Undo on the message.
  const [diedFor, setDiedFor] = useState<string | null>(null)
  const archiveAsDied = (sowId: string) => setDiedFor(sowId)
  // One list at a time: In Gestation / Awaiting Check / Needs Rebreeding
  // (a heat check notification opens Awaiting Check).
  const [view, setView] = useState<GestationView>(() => {
    const asked = (location.state as { view?: string } | null)?.view
    return asked === 'awaiting' || asked === 'rebreed' || asked === 'after' ? asked : 'gestation'
  })
  /** Opened from a Heat Check task: only her card, with the task banner. */
  const [heatTask, setHeatTask] = useState<HeatTaskFocus | null>(
    () => (location.state as { heatTask?: HeatTaskFocus } | null)?.heatTask ?? null,
  )
  /** Opened from a Calendar card: just her, in whichever list she's in. */
  const [calFocus, setCalFocus] = useState<{ sowId: string; back: BackToCalendar } | null>(() => {
    const st = location.state as { focusSowId?: string; backToCalendar?: BackToCalendar } | null
    return st?.focusSowId && st.backToCalendar ? { sowId: st.focusSowId, back: st.backToCalendar } : null
  })
  /** The Owner picked a view (vs. a link that opened "awaiting"). */
  const [viewPicked, setViewPicked] = useState(false)
  /** The Near Farrowing / Overdue stat cards filter In Gestation. */
  const [dueFilter, setDueFilter] = useState<'all' | 'near' | 'overdue'>('all')
  const [pregnancyChecks, setPregnancyChecks] = useState<PregnancyCheck[]>([])
  const [openHeatTasks, setOpenHeatTasks] = useState<OpenHeatTask[]>([])
  /** Heat checks and their open tasks have loaded (until then a task's
   *  banner doesn't say "done"). */
  const [checksLoaded, setChecksLoaded] = useState(false)
  // "Heat check reminders" (Settings) — for the reminder line on each card.
  const [heatRemindersOn, setHeatRemindersOn] = useState<boolean | undefined>(undefined)
  const [heatReminderHour, setHeatReminderHour] = useState<number | undefined>(undefined)
  const [assigningCheck, setAssigningCheck] = useState<Breeding | null>(null)
  // "Change" on a card's heat check task: its Edit window (who / when).
  const [changingTask, setChangingTask] = useState<Task | null>(null)
  const [editing, setEditing] = useState<Breeding | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  /** Her health checks on the breeding being deleted (null: still counting). */
  const [deleteHealthCount, setDeleteHealthCount] = useState<number | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)
  const shortList = useShortList('gestation')
  // Only for each card's Farrowing Day plan — never blocks the page.
  const [vaccinationRecords, setVaccinationRecords] = useState<VaccinationRecord[]>([])
  const [markingMovedId, setMarkingMovedId] = useState<string | null>(null)
  // "Use last cycle's plan": offered per sow pregnant again; the one open.
  const [previousPlans, setPreviousPlans] = useState<PreviousPlan[]>([])
  const [previousPlanFor, setPreviousPlanFor] = useState<string | null>(null)
  // "Pregnancy lost?" — the confirmed breeding being marked lost.
  const [losing, setLosing] = useState<Breeding | null>(null)
  // After a save: show her in the list she's now in, outlined for a moment.
  const flash = useFlash()
  // Back from her care: her card again, outlined for a moment (once).
  const backFromCareSow = (location.state as { flashSowId?: string } | null)?.flashSowId ?? null
  useEffect(
    () => (backFromCareSow ? flashElements([sowCard(backFromCareSow)]) : undefined),
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  function showHer(sowId: string, where: GestationView | null, tag: TranslationKey) {
    if (where) pickView(where)
    flash(sowCard(sowId), t(tag))
  }

  // Right after Mark as lost: rebreed her now, not yet, or sell / cull her.
  const [askAfterLost, setAskAfterLost] = useState<{ breedingId: string; sowId: string; sowTag: string } | null>(null)
  // "Rebreed her": her card in Needs Rebreeding opens its Rebreed window.
  const [rebreedNow, setRebreedNow] = useState<string | null>(null)

  async function handleLost(input: { lostDate: string; reason: LostReason; note?: string; backPen?: string }): Promise<boolean> {
    if (!losing) return false
    try {
      const updated = await breedingApi.markLost(losing.id, input)
      setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
      const lostId = losing.id
      toast.success(t('pregnancyLostToast', { sow: losing.sowNumber }), {
        duration: 10000,
        action: {
          label: t('undoAction'),
          onClick: () => {
            setAskAfterLost(null)
            void runAction(lostId, () => breedingApi.undoLost(lostId), t('lostUndone', { sow: updated.sowNumber }), (b) =>
              showHer(b.sowId, 'gestation', 'flashMovedHere'),
            ).then(() => {
              loadVaccinationRecords()
              void sowApi.list().then(setSows).catch(() => {})
            })
          },
        },
      })
      setLosing(null)
      // Moved back to her pen.
      if (input.backPen) void sowApi.list().then(setSows).catch(() => {})
      setAskAfterLost({
        breedingId: updated.id,
        sowId: updated.sowId,
        sowTag: losing.sowNumber,
      })
      // Her open plans for it are gone.
      loadVaccinationRecords()
      void loadPreviousPlans()
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding'))
      return false
    }
  }

  const loadPreviousPlans = useCallback(
    () =>
      vaccinationRecordApi
        .previousPlans()
        .then((plans) => {
          setPreviousPlans(plans)
          return plans
        })
        .catch(() => {
          setPreviousPlans([])
          return [] as PreviousPlan[]
        }),
    [],
  )

  async function handleApplyPreviousPlan(items: PreviousPlanItem[]): Promise<boolean> {
    if (!previousPlanFor) return false
    try {
      const { records } = await vaccinationRecordApi.applyPreviousPlan(previousPlanFor, items)
      toast.success(t('previousPlanAppliedToast', { n: records.length }))
      setPreviousPlanFor(null)
      loadVaccinationRecords()
      void loadPreviousPlans()
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('previousPlanFailed'))
      return false
    }
  }

  async function handleMarkMoved(record: VaccinationRecord, doneToast: TranslationKey = 'penTransferMovedToast', pen?: string) {
    setMarkingMovedId(record.id)
    try {
      const updated = await vaccinationRecordApi.complete(record.id, pen ? { pen } : undefined)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t(doneToast))
      // She's in her new pen now.
      if (pen) void sowApi.list().then(setSows).catch(() => {})
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setMarkingMovedId(null)
    }
  }

  // Undo an accidental "Mark as moved" — the same Undo as on the Vaccination & Care page.
  async function handleUndoMoved(record: VaccinationRecord, undoneToast: TranslationKey = 'penUndoneToast') {
    setMarkingMovedId(record.id)
    try {
      const updated = await vaccinationRecordApi.undo(record.id)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t(undoneToast))
      // Her pen as before the move.
      void sowApi.list().then(setSows).catch(() => {})
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setMarkingMovedId(null)
    }
  }

  const loadVaccinationRecords = useCallback((quiet = false) => {
    return vaccinationRecordApi
      .list()
      .then(setVaccinationRecords)
      .catch(() => {
        if (!quiet) setVaccinationRecords([])
      })
  }, [])

  // Heat checks never block the page — an empty list just shows no checks.
  useEffect(() => {
    let alive = true
    getMyProfile()
      .then((res) => {
        if (!alive) return
        setHeatRemindersOn(res.user.notificationSettings?.heatCheckReminders !== false)
        setHeatReminderHour(res.user.notificationSettings?.heatCheckReminderHour)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const loadPregnancyChecks = useCallback((quiet = false) => {
    return pregnancyCheckApi
      .overview()
      .then((o) => {
        setPregnancyChecks(o.checks)
        setOpenHeatTasks(o.openTasks)
        setChecksLoaded(true)
      })
      .catch(() => {
        if (!quiet) setPregnancyChecks([])
      })
  }, [])

  async function openChangeHeatTask(taskId: string) {
    try {
      // Yours, or a caretaker's (the Owner's list leaves caretaker tasks out).
      const [mine, caretakers] = await Promise.all([taskApi.list(), taskApi.listCaretakerManagement()])
      const task = [...mine, ...caretakers].find((x) => x.id === taskId)
      if (task) setChangingTask(task)
      else loadPregnancyChecks() // done or removed meanwhile
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('genericError'))
    }
  }

  async function handleRecordCheck(breedingId: string, input: PregnancyCheckInput): Promise<boolean> {
    try {
      const saved = await pregnancyCheckApi.record(breedingId, input)
      setPregnancyChecks((prev) => [...prev, saved])
      // Recording completes her Heat Check task — no need to reload everything.
      setOpenHeatTasks((prev) => prev.filter((o) => o.sowId !== saved.sowId))
      toast.success(t('heatCheckSaved'), {
        action: { label: t('heatUndoShort'), onClick: () => void handleUndoCheck(saved.id) },
      })
      showHer(saved.sowId, null, 'flashSaved')
      return true
    } catch (error) {
      toast.error(heatCheckErrorText(error, t, language))
      return false
    }
  }

  // Undo right after saving — the check goes, and her Heat Check task (if it
  // completed one) opens again.
  async function handleUndoCheck(id: string) {
    try {
      await pregnancyCheckApi.remove(id)
      setPregnancyChecks((prev) => prev.filter((c) => c.id !== id))
      toast.success(t('heatUndone'))
      void loadPregnancyChecks(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveHeatCheck'))
    }
  }

  async function handleDeleteCheck(id: string) {
    try {
      await pregnancyCheckApi.remove(id)
      setPregnancyChecks((prev) => prev.filter((c) => c.id !== id))
      toast.success(t('heatCheckDeleted'))
      // The task it completed is open again.
      void loadPregnancyChecks(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveHeatCheck'))
    }
  }

  const loadData = useCallback(async (quiet = false) => {
    try {
      const [sowList, boarList, breedingList] = await Promise.all([
        sowApi.list(),
        boarApi.list(),
        breedingApi.list(),
      ])
      setSows(sowList)
      setBoars(boarList)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(
        error instanceof Error ? error.message : t('couldNotLoadGestationData'),
      )
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
    loadVaccinationRecords()
    loadPregnancyChecks()
    void loadPreviousPlans()
  }, [loadData, loadVaccinationRecords, loadPregnancyChecks, loadPreviousPlans])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => Promise.all([loadData(true), loadVaccinationRecords(true), loadPregnancyChecks(true)]))

  // A sow confirmed before pen cleaning was planned automatically (or whose
  // pen move was deleted before it was locked): add it in one tap — on its
  // column's day, or today if that passed.
  async function handleAddPenPlan(breeding: Breeding, plan: typeof PEN_CLEANING | typeof PEN_TRANSFER) {
    const day = addDaysToDate(breeding.expectedFarrowingDate, -plan.daysBefore)
    const today = getTodayString()
    try {
      const created = await vaccinationRecordApi.create({
        breedingId: breeding.id,
        sowId: breeding.sowId,
        type: 'sow',
        category: 'practice',
        name: plan.name,
        timingKey: plan.timingKey,
        scheduledDate: day < today ? today : day,
      })
      setVaccinationRecords((prev) => [...prev, created])
      toast.success(t(plan === PEN_CLEANING ? 'penCleanAddedToast' : 'penMoveAddedToast'))
      showHer(breeding.sowId, null, 'flashJustAdded')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    }
  }

  // Who records this farrowing — you, or any caretaker you give it to
  // (confirmed cards; only when the farm has caretakers).
  const farrowingLineFor = (breeding: Breeding) => {
    const sow = sows.find((x) => x.id === breeding.sowId)
    if (!sow || (!breeding.farrowingCaretakerId && !caretakers.some((c) => c.status === 'active'))) return null
    return (
      <FarrowingHandlerLine
        breeding={breeding}
        caretakers={caretakers}
        breedings={breedings}
        onChanged={() => {
          void loadData()
          loadPregnancyChecks()
        }}
      />
    )
  }
  // Pens: the farm's pens (none: no Pen filter, no pen on the cards) and the
  // Pen filter — only that pen's sows, still most urgent first. From a
  // Calendar card she's always shown.
  const pens = useMemo(() => farmPens(sows.filter((s) => !s.archived).map((s) => s.pen)), [sows])
  const [penFilter, setPenFilter] = useState(() => savedPenFilter('gestation'))
  const sowPenOf = (sowId: string) => sows.find((s) => s.id === sowId)?.pen ?? ''
  const penShown = (sowId: string) =>
    Boolean(calFocus) || pens.length === 0 || inPen(sows.find((s) => s.id === sowId)?.pen, penFilter)
  // An archived sow (died, sold) isn't worked on: her breedings stay out
  // of both lists (archiving ends a pregnancy she was in).
  const activeBreedings = useMemo(() => {
    const archived = new Set(sows.filter((s) => s.archived).map((s) => s.id))
    return breedings.filter((b) => !b.completed && !archived.has(b.sowId) && penShown(b.sowId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breedings, sows, penFilter, calFocus])
  // Soonest first: the sow whose pregnancy check comes first (earliest
  // breeding) on top.
  const pending = useMemo(
    () =>
      activeBreedings
        .filter(
          (b) =>
            b.pregnancyStatus === 'pending' || b.pregnancyStatus === 'unsuccessful',
        )
        .sort((a, b) => a.breedingDate.localeCompare(b.breedingDate)),
    [activeBreedings],
  )
  const needsRebreeding = useMemo(
    () => pending.filter((b) => b.pregnancyStatus === 'unsuccessful'),
    [pending],
  )
  const awaitingCheck = useMemo(
    () => pending.filter((b) => b.pregnancyStatus === 'pending'),
    [pending],
  )
  // After Farrowing: farrowed, her litter not weaned yet (≤ 37 days) — until
  // the weaning is recorded. Oldest litter (nearest weaning) first.
  const afterFarrowing = useMemo(() => {
    const today = getTodayString()
    const out: { breeding: Breeding; sow: Sow }[] = []
    for (const sow of sows) {
      if (sow.archived || !penShown(sow.id)) continue
      const life = sowLifecycleOf(
        breedings.filter((b) => b.sowId === sow.id),
        today,
      )
      // No live piglets: nothing to wean — she's Open (Sows & Boars), not here.
      if (life.status === 'lactating' && life.breeding?.farrowingDate && !noLiveLitter(life.breeding))
        out.push({ breeding: life.breeding, sow })
    }
    return out.sort((a, b) => a.breeding.farrowingDate!.localeCompare(b.breeding.farrowingDate!))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sows, breedings, penFilter, calFocus])

  // From a Calendar card: the list she's in (none — she's left them all).
  const calFocusView: GestationView | null = !calFocus
    ? null
    : activeBreedings.some((b) => b.sowId === calFocus.sowId && b.pregnancyStatus === 'confirmed')
      ? 'gestation'
      : awaitingCheck.some((b) => b.sowId === calFocus.sowId)
        ? 'awaiting'
        : needsRebreeding.some((b) => b.sowId === calFocus.sowId)
          ? 'rebreed'
          : afterFarrowing.some((a) => a.sow.id === calFocus.sowId)
            ? 'after'
            : null
  const calSowId = calFocusView ? calFocus!.sowId : null
  // A link to "awaiting" with only a breeding to redo shows Needs Rebreeding.
  const shownView: GestationView =
    calFocusView ?? (!viewPicked && view === 'awaiting' && awaitingCheck.length === 0 && needsRebreeding.length > 0 ? 'rebreed' : view)
  const shownAwaiting = (shownView === 'rebreed' ? needsRebreeding : awaitingCheck).filter(
    (b) => (!heatTask || shownView !== 'awaiting' || b.sowId === heatTask.sowId) && (!calSowId || b.sowId === calSowId),
  )
  function pickView(next: GestationView) {
    setView(next)
    setViewPicked(true)
    setHeatTask(null)
    setCalFocus(null)
    if (next !== 'gestation') setDueFilter('all')
  }
  // Nearest farrowing on top (overdue sows have the earliest dates, so they
  // come first) — same order as Mobile and the Farrowing page.
  const confirmed = useMemo(
    () =>
      activeBreedings
        .filter((b) => b.pregnancyStatus === 'confirmed')
        .sort((a, b) => a.expectedFarrowingDate.localeCompare(b.expectedFarrowingDate)),
    [activeBreedings],
  )

  // In Gestation after the Who farrows chips and a stat card's filter.
  const shownConfirmed = confirmed.filter((b) => {
    if (calSowId) return b.sowId === calSowId
    if (farrowFilter === 'owner' && b.farrowingCaretakerId) return false
    if (farrowFilter !== 'all' && farrowFilter !== 'owner' && b.farrowingCaretakerId !== farrowFilter) return false
    const d = daysUntilFarrowing(b.expectedFarrowingDate)
    if (dueFilter === 'near') return d >= 0 && d <= 7
    if (dueFilter === 'overdue') return d < 0
    return true
  })


  /** Her care, just her (Vaccination & Care), with the way back here. */
  function openCareFor(sowId: string) {
    navigate('/care', { state: { vaxSowId: sowId, focusSow: true, backView: shownView } })
  }

  async function handleWean(breeding: Breeding, input: LitterEndInput) {
    setBusyId(breeding.id)
    let updated: Breeding
    try {
      updated = await breedingApi.wean(breeding.id, input)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRecordWeaning'))
      setBusyId(null)
      return false
    }
    // Her Weaning plan is done; her litter's leftovers have ended.
    loadVaccinationRecords()
    // Back in her pen (when one was picked).
    if (input.backPen) void sowApi.list().then(setSows).catch(() => {})
    // Her card says "✓ Weaned" for a moment (still disabled), then fades out
    // of After Farrowing — she's Open now.
    flash(sowCard(breeding.sowId), t('flashWeaned'))
    let left = false
    const leave = () => {
      if (left) return
      left = true
      clearTimeout(timer)
      setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
      setBusyId(null)
    }
    const timer = setTimeout(() => {
      document.querySelector(sowCard(breeding.sowId))?.classList.add('transition-opacity', 'duration-300', 'opacity-0')
      setTimeout(leave, 300)
    }, FLASH_MS)
    const tag = afterFarrowing.find((a) => a.breeding.id === breeding.id)?.sow.tagId ?? breeding.sowNumber
    const heatLine = t('litterHeatLine')
    toast.success(`${t('litterSavedFor', { sow: tag })} ${heatLine}`, {
      duration: 10000,
      // Undo: nursing again, her Weaning plan back — her card stays.
      action: {
        label: t('undoAction'),
        onClick: () => {
          leave()
          document.querySelector(sowCard(breeding.sowId))?.classList.remove('opacity-0')
          setBusyId(breeding.id)
          void breedingApi
            .clearWean(breeding.id)
            .then((back) => {
              setBreedings((prev) => prev.map((b) => (b.id === back.id ? back : b)))
              toast.success(t('weanUndone', { sow: tag }))
              showHer(back.sowId, 'after', 'flashMovedHere')
              loadVaccinationRecords()
              // Her pen as before her litter ended.
              void sowApi.list().then(setSows).catch(() => {})
            })
            .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding')))
            .finally(() => setBusyId(null))
        },
      },
    })
    return true
  }

  const counts = useMemo(() => {
    let near = 0
    let overdue = 0
    for (const b of confirmed) {
      const d = daysUntilFarrowing(b.expectedFarrowingDate)
      if (d < 0) overdue++
      else if (d <= 7) near++
    }
    return { inGestation: confirmed.length, near, overdue }
  }, [confirmed])

  const availableSows = useMemo(
    () =>
      sows.filter(
        (s) =>
          !s.archived && !activeBreedings.some((b) => b.sowId === s.id),
      ),
    [sows, activeBreedings],
  )

  const availableBoars = useMemo(
    () => boars.filter((b) => !b.archived),
    [boars],
  )

  function retry() {
    setStatus('loading')
    void loadData()
  }

  // A new breeding waits for her Day 18 check: Awaiting Check.
  function handleCreated(breeding: Breeding) {
    setBreedings((prev) => [breeding, ...prev])
    setCreateOpen(false)
    showHer(breeding.sowId, 'awaiting', 'flashJustAdded')
  }

  function handleUpdated(breeding: Breeding) {
    setBreedings((prev) => prev.map((b) => (b.id === breeding.id ? breeding : b)))
    setEditing(null)
    showHer(breeding.sowId, null, 'flashUpdated')
  }

  function handleFarrowed(updated: Breeding) {
    // The farrowing result is saved on the same breeding record. Once completed,
    // it drops out of `activeBreedings` → the sow leaves "Sows in Gestation" and
    // the counts update. The result is viewed in Sow Details → Reproductive
    // History, so there is no "Farrowed" section here.
    setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
    setFarrowingFor(null)
    showHer(updated.sowId, 'after', 'flashMovedHere')
    // Recording a farrowing recalculates the sow's previousGestationDays on the
    // backend — refresh sows so Create/Edit Breeding's Gestation Days dropdown
    // picks up the new value instead of the stale one from initial page load.
    // Best-effort: the farrowing itself already succeeded, so a refresh failure
    // here shouldn't surface as an error to the user.
    void sowApi.list().then(setSows).catch(() => {})
    // The farrowing dated (and may have ticked off) this cycle's plan.
    loadVaccinationRecords()
  }

  async function runAction(
    id: string,
    fn: () => Promise<Breeding>,
    successMessage: string,
    after?: (updated: Breeding) => void,
    undo?: () => void,
  ) {
    setBusyId(id)
    try {
      const updated = await fn()
      setBreedings((prev) => prev.map((b) => (b.id === id ? updated : b)))
      toast.success(
        successMessage,
        undo ? { duration: 10000, action: { label: t('undoAction'), onClick: undo } } : undefined,
      )
      after?.(updated)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotUpdateBreeding'),
      )
    } finally {
      setBusyId(null)
    }
  }

  function handleConfirm(id: string) {
    // Confirming plans "Transfer to Farrowing Pen" on the server — reload the
    // plans so the card shows it straight away (no page refresh needed).
    // Then, if she has a plan from her last farrowing, offer it right away.
    void runAction(
      id,
      () => breedingApi.confirm(id),
      t('pregnancyConfirmedMessage'),
      (b) => showHer(b.sowId, 'gestation', 'flashMovedHere'),
      () => {
        setPreviousPlanFor(null)
        void runAction(id, () => breedingApi.undoConfirm(id), t('confirmUndone'), (b) =>
          showHer(b.sowId, 'awaiting', 'flashMovedHere'),
        ).then(() => loadVaccinationRecords())
      },
    ).then(() => {
      loadVaccinationRecords()
      void loadPreviousPlans().then((plans) => {
        if (plans.some((p) => p.breedingId === id)) setPreviousPlanFor(id)
      })
    })
  }

  // Not pregnant → Needs Rebreeding, with Undo right after.
  async function handleUnsuccessful(id: string, reason: NotPregnantReason) {
    setBusyId(id)
    try {
      const updated = await breedingApi.markUnsuccessful(id, reason)
      setBreedings((prev) => prev.map((b) => (b.id === id ? updated : b)))
      showHer(updated.sowId, 'rebreed', 'flashMovedHere')
      toast.success(t('breedingMarkedNotPregnant', { sow: updated.sowNumber }), {
        duration: 8000,
        action: {
          label: t('undoAction'),
          onClick: () =>
            void runAction(id, () => breedingApi.undoUnsuccessful(id), t('notPregnantUndone'), (b) =>
              showHer(b.sowId, 'awaiting', 'flashMovedHere'),
            ),
        },
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateBreeding'))
    } finally {
      setBusyId(null)
    }
  }

  function handleRebreed(id: string, input: RebreedInput) {
    void runAction(
      id,
      () => breedingApi.rebreed(id, input),
      t('rebreedingRecordedMessage'),
      (b) => showHer(b.sowId, 'awaiting', 'flashMovedHere'),
    )
  }

  /** Delete: a breeding still waiting for her check with nothing recorded
   *  is a quick "Delete?" (with what else goes); a confirmed pregnancy, or
   *  anything recorded (heat checks, health checks, care done), is the same
   *  warning + code as deleting a sow. */
  function startDelete(id: string) {
    setDeletingId(id)
    setDeleteHealthCount(null)
    healthAssessmentApi
      .list()
      .then((list) => setDeleteHealthCount(list.filter((a) => a.breedingId === id).length))
      .catch(() => setDeleteHealthCount(0))
  }

  const deleting = deletingId ? (breedings.find((b) => b.id === deletingId) ?? null) : null
  const deleteHeatCount = deletingId ? pregnancyChecks.filter((c) => c.breedingId === deletingId).length : 0
  const deleteCare = deletingId ? vaccinationRecords.filter((r) => r.breedingId === deletingId) : []
  const deleteHasRecords =
    deleteHeatCount > 0 || (deleteHealthCount ?? 0) > 0 || deleteCare.some((r) => r.completed)
  const deleteNeedsCode = deleteHasRecords || deleting?.pregnancyStatus === 'confirmed'

  /** Which breeding this is — the top lines of both delete popups. */
  function deleteSummaryOf(b: Breeding): string[] {
    const sow = sows.find((x) => x.id === b.sowId)
    const boar = boars.find((x) => x.id === b.boarId)?.boarNumber ?? b.boarId
    const bred = formatDisplayDate(b.breedingDate, language)
    const day = Math.max(1, gestationDay(b.breedingDate))
    return [
      [b.sowNumber, sow?.breed || b.breed].filter(Boolean).join(' · '),
      boar ? t('deleteSummaryBred', { date: bred, boar }) : t('deleteSummaryBredNoBoar', { date: bred }),
      b.pregnancyStatus === 'confirmed'
        ? t('deleteSummaryPregnant', { n: day, date: formatDisplayDate(b.expectedFarrowingDate, language) })
        : b.pregnancyStatus === 'unsuccessful'
          ? t('breedingUnsuccessful')
          : t('deleteSummaryWaiting', { n: day }),
    ]
  }

  /** The quick "Delete?": what else goes with it, in plain words. */
  function deleteAlsoOf(b: Breeding): string[] {
    const lines: string[] = []
    if (b.pregnancyStatus === 'pending') {
      const task = openHeatTasks.find((o) => o.sowId === b.sowId)
      lines.push(
        task?.assigneeName
          ? t('deleteAlsoHeatTaskOf', { name: task.assigneeName, date: formatDisplayDate(task.dueDate, language) })
          : t('deleteAlsoHeatMine'),
      )
      lines.push(t('deleteAlsoHeatReminders'))
    }
    const planned = deleteCare.filter((r) => !r.completed).length
    if (planned > 0) lines.push(t('deleteAlsoPlannedCare', { n: planned }))
    return lines
  }

  async function handleDelete(withRecords = false) {
    if (!deletingId) return
    const id = deletingId
    setBusyId(id)
    try {
      // Always with everything on it — her open heat check task and planned
      // care go too (the popup said so).
      await breedingApi.remove(id, { withRecords: true })
      setBreedings((prev) => prev.filter((b) => b.id !== id))
      toast.success(t(withRecords ? 'cycleDeletedToast' : 'breedingRecordDeleted'))
      // Her checks, task and care went with it; her stage may change too.
      loadPregnancyChecks()
      loadVaccinationRecords()
      void loadData()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotDeleteBreeding'),
      )
    } finally {
      setBusyId(null)
      setDeletingId(null)
    }
  }

  // Opened from a heat check task: only her card, a clean page.
  const focused = (Boolean(heatTask) && shownView === 'awaiting') || Boolean(calSowId)

  // Each card exactly as before — shown in the grid, or opened from its row
  // when Short list is on.
  const afterCard = (breeding: Breeding, sow: Sow) => (
    <AfterFarrowingCard
      key={breeding.id}
      breeding={breeding}
      sowTag={sow.tagId}
      pens={pens}
      sowPen={sow.pen ?? ''}
      breed={sow.breed}
      // Who farrowed her: the caretaker who recorded it (any may, once
      // she was close), else the one picked; you otherwise.
      caretakerName={
        (breeding.farrowedBy?.role === 'Caretaker' ? breeding.farrowedBy.name : null) ??
        caretakers.find((c) => c.id === breeding.farrowingCaretakerId)?.name ??
        null
      }
      records={vaccinationRecords}
      breedings={breedings}
      busy={busyId === breeding.id}
      onRecordWeaning={(input) => handleWean(breeding, input)}
      onOpenCare={() => openCareFor(sow.id)}
      onSowDied={() => archiveAsDied(sow.id)}
      caretakers={caretakers}
      onWeaningChanged={() => loadVaccinationRecords(true)}
    />
  )
  const pendingCard = (breeding: Breeding) => (
    <PendingBreedingCard
      caretakerName={null}
      key={breeding.id}
      pens={pens}
      sowPen={sowPenOf(breeding.sowId)}
      openRebreed={rebreedNow === breeding.id}
      onRebreedOpened={() => setRebreedNow(null)}
      breeding={breeding}
      busy={busyId === breeding.id}
      onConfirm={() => handleConfirm(breeding.id)}
      onUnsuccessful={(reason) => void handleUnsuccessful(breeding.id, reason)}
      onRebreed={(input) => handleRebreed(breeding.id, input)}
      onEdit={() => setEditing(breeding)}
      onDelete={() => startDelete(breeding.id)}
      availableBoars={availableBoars}
      checks={pregnancyChecks}
      remindersOn={heatRemindersOn}
      reminderHour={heatReminderHour}
      onReminderSaved={(on, hour) => {
        setHeatRemindersOn(on)
        setHeatReminderHour(hour)
      }}
      onAssignCheck={() => setAssigningCheck(breeding)}
      hasCaretaker={caretakers.some((c) => c.status === 'active')}
      openHeatTask={openHeatTasks.find((o) => o.sowId === breeding.sowId) ?? null}
      onChangeHeatTask={() => {
        const open = openHeatTasks.find((o) => o.sowId === breeding.sowId)
        if (open) void openChangeHeatTask(open.taskId)
      }}
      onRecordCheck={(input) => handleRecordCheck(breeding.id, input)}
      onDeleteCheck={(id) => void handleDeleteCheck(id)}
      onSowDied={() => archiveAsDied(breeding.sowId)}
    />
  )
  const gestationCard = (breeding: Breeding) => (
    <GestationCard
      key={breeding.id}
      breeding={breeding}
      pens={pens}
      sowPen={sowPenOf(breeding.sowId)}
      onEdit={() => setEditing(breeding)}
      onDelete={() => startDelete(breeding.id)}
      onFarrowed={() => setFarrowingFor(breeding)}
      farrowingDayPlan={farrowingDayPlanOf(vaccinationRecords, breeding.id)}
      penTransfer={penTransferOf(vaccinationRecords, breeding.id)}
      onMarkMoved={(newPen) => {
        const pen = penTransferOf(vaccinationRecords, breeding.id)
        if (pen) void handleMarkMoved(pen, 'penTransferMovedToast', newPen)
      }}
      onUndoMoved={() => {
        const pen = penTransferOf(vaccinationRecords, breeding.id)
        if (pen) void handleUndoMoved(pen)
      }}
      markingMoved={markingMovedId !== null && markingMovedId === penTransferOf(vaccinationRecords, breeding.id)?.id}
      penCleaning={penCleaningOf(vaccinationRecords, breeding.id)}
      onMarkCleaned={() => {
        const rec = penCleaningOf(vaccinationRecords, breeding.id)
        if (rec) void handleMarkMoved(rec, 'penCleanDoneToast')
      }}
      onUndoCleaned={() => {
        const rec = penCleaningOf(vaccinationRecords, breeding.id)
        if (rec) void handleUndoMoved(rec, 'penCleanUndoneToast')
      }}
      onAddPenCleaning={() => void handleAddPenPlan(breeding, PEN_CLEANING)}
      onAddPenTransfer={() => void handleAddPenPlan(breeding, PEN_TRANSFER)}
      markingCleaned={markingMovedId !== null && markingMovedId === penCleaningOf(vaccinationRecords, breeding.id)?.id}
      caretakerSlot={farrowingLineFor(breeding)}
      careSlot={
        <CareRow
          compact
          breedingId={breeding.id}
          records={vaccinationRecords}
          breedings={breedings}
          onOpenCare={() => openCareFor(breeding.sowId)}
          previousPlanCount={previousPlans.find((p) => p.breedingId === breeding.id)?.items.length ?? 0}
          onUsePreviousPlan={() => setPreviousPlanFor(breeding.id)}
        />
      }
      onLost={() => setLosing(breeding)}
      onSowDied={() => archiveAsDied(breeding.sowId)}
    />
  )
  const shortOn = shortList.on && !focused && !calSowId
  const shortTop = (n: number) =>
    n > 0 ? (
      <>
        {shortList.showTip && <ShortListTip onOk={shortList.dismissTip} />}
        <ShortListCount n={n} />
      </>
    ) : null

  return (
    <div className="min-h-full bg-neutral-50">
      {/* Opened from a heat check task: a clean page, the same as Health's —
          back / view all, her name, the banner; her card below. */}
      {focused && heatTask ? (
        <div data-testid="heat-task-header" className="border-b border-neutral-200 bg-white px-8 pb-5 pt-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="heat-task-back"
              onClick={() =>
                backToCaretaker
                  ? navigate(caretakerReturnPath(backToCaretaker))
                  : navigate('/tasks', { state: { highlightId: heatTask.id ?? heatTask.workId } })
              }
              className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="size-4" />
              {backToCaretaker ? t('ctBackToName', { name: backToCaretaker.name }) : t('backToTasks')}
            </button>
            <ViewAllSowsButton
              testId="heat-task-view-all"
              onClick={() => {
                const sowId = heatTask.sowId
                setHeatTask(null)
                const hers = awaitingCheck.find((b) => b.sowId === sowId)
                if (hers) flashElement(`[data-testid="pending-card-${hers.id}"]`)
              }}
            />
          </div>
          <h1 className="mb-1 text-2xl font-bold text-neutral-900">
            {t('heatCheckForSowTitle', {
              sow: awaitingCheck.find((b) => b.sowId === heatTask.sowId)?.sowNumber ?? heatTask.title,
            })}
          </h1>
          <p className="text-sm text-neutral-500">{t('awaitingCheckHint')}</p>
          <div className="mt-4">
            {(() => {
              const hers = awaitingCheck.find((b) => b.sowId === heatTask.sowId)
              // Done once her open task is gone (her check was recorded).
              // A task: done once it's gone. My own heat check: once
              // that window's check is recorded.
              const done =
                checksLoaded &&
                (heatTask.id
                  ? !openHeatTasks.some((o) => o.taskId === heatTask.id)
                  : !hers ||
                    checkRowsOf(
                      hers.breedingDate,
                      attemptChecks(pregnancyChecks, hers.id, hers.breedingDate),
                      getTodayString(),
                    ).rows[(heatTask.round ?? 1) - 1]?.status.kind === 'done')
              let extra: string | null = null
              if (!done && hers) {
                const status = checkStatusOf(
                  hers.breedingDate,
                  attemptChecks(pregnancyChecks, hers.id, hers.breedingDate),
                  getTodayString(),
                )
                const block = recordBlockOf(status)
                if (block?.key === 'recordAvailableFrom' && block.date) {
                  extra = t('heatTaskBannerFrom', { date: formatDisplayDate(block.date, language) })
                }
              }
              return (
                <TaskBanner
                  title={heatTask.title}
                  when={
                    heatTask.dueTo
                      ? `${formatDisplayDate(heatTask.dueDate, language).replace(/,? \d{4}$/, '')} – ${formatDisplayDate(heatTask.dueTo, language).replace(/,? \d{4}$/, '')}`
                      : [
                          formatDisplayDate(heatTask.dueDate, language),
                          ...(heatTask.dueTime ? [formatTimeString12h(heatTask.dueTime)] : []),
                        ].join(' · ')
                  }
                  hint={t(heatTask.id ? 'heatTaskBannerHint' : 'heatWorkBannerHint')}
                  extra={extra}
                  done={done}
                />
              )
            })()}
          </div>
        </div>
      ) : calSowId && calFocus ? (
        <div data-testid="cal-focus-header" className="border-b border-neutral-200 bg-white px-8 pb-5 pt-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="gestation-back-to-calendar"
              onClick={() => navigate('/calendar', { state: calendarReturnState(calFocus.back) })}
              className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="size-4" />
              {t('backToCalendar')}
            </button>
            <ViewAllSowsButton
              testId="gestation-view-all"
              onClick={() => {
                const sowId = calSowId
                setView(shownView)
                setViewPicked(true)
                setCalFocus(null)
                flashElement(`[data-sow-id="${sowId}"]`)
              }}
            />
          </div>
          <h1 className="mb-1 text-2xl font-bold text-neutral-900">
            {sows.find((sw) => sw.id === calSowId)?.tagId ?? t('navHome')}
          </h1>
          <p className="text-sm text-neutral-500">{t('gestationPageSubtitle')}</p>
        </div>
      ) : (
        <>
        {/* Header band */}
        <div className="border-b border-neutral-200 bg-white px-8 pb-6 pt-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-neutral-900">{t('navHome')}</h1>
              <p className="mt-1 text-sm text-neutral-500">{t('gestationPageSubtitle')}</p>
            </div>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              {t('newBreeding')}
            </Button>
          </div>
        </div>
        </>
      )}

      {/* Stat cards — same look as the Tasks page's. */}
      {!focused && (
      <div className="px-8 pb-1 pt-5">
        {/* Tap a card to see just those sows (tap again: all of them). */}
        <div data-testid="gestation-stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(
            [
              ['all', counts.inGestation, 'inGestation', 'border-emerald-200 bg-emerald-50 text-emerald-700', 'ring-emerald-500'],
              ['near', counts.near, 'nearFarrowing', 'border-amber-200 bg-amber-50 text-amber-700', 'ring-amber-500'],
              ['overdue', counts.overdue, 'overdue', 'border-red-200 bg-red-50 text-red-700', 'ring-red-500'],
              // After Farrowing: opens its tab.
              ['after', afterFarrowing.length, 'afterFarrowingPhase', 'border-pink-200 bg-pink-50 text-pink-700', 'ring-pink-500'],
            ] as const
          ).map(([key, n, labelKey, tone, ring]) => {
            const active =
              key === 'after' ? shownView === 'after' : key !== 'all' && shownView === 'gestation' && dueFilter === key
            return (
              <button
                key={key}
                type="button"
                data-testid={`gestation-stat-${key}`}
                aria-pressed={active}
                onClick={() => {
                  if (key === 'after') {
                    pickView('after')
                    return
                  }
                  pickView('gestation')
                  setDueFilter(key === 'all' || dueFilter === key ? 'all' : key)
                }}
                className={`rounded-xl border-2 p-3 text-left transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 ${tone} ${
                  active ? `ring-2 ring-offset-2 ${ring}` : ''
                }`}
              >
                <div className="text-2xl font-bold">{n}</div>
                <div className="mt-1 text-xs font-medium opacity-80">{t(labelKey)}</div>
              </button>
            )
          })}
        </div>
      </div>
      )}

      {/* Content */}
      <div className="space-y-6 px-8 py-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingGestationRecords')}
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              {t('tryAgain')}
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {/* One switch, same as Health and Sows & Boars: a coloured dot
                and a count for each list. */}
            {!focused && (
            <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              data-testid="gestation-view-tabs"
              className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1"
            >
              {(
                [
                  ['gestation', 'inGestation', confirmed.length, 'bg-emerald-500'],
                  ['awaiting', 'awaitingCheckGroup', awaitingCheck.length, 'bg-amber-500'],
                  ['rebreed', 'needsRebreedingGroup', needsRebreeding.length, 'bg-red-500'],
                  ['after', 'afterFarrowingPhase', afterFarrowing.length, 'bg-pink-500'],
                ] as const
              ).map(([value, labelKey, count, dot]) => {
                const active = shownView === value
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`gestation-tab-${value}`}
                    onClick={() => pickView(value)}
                    className={`flex flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                      active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
                    {t(labelKey)} ({count})
                  </button>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3">
            <PenFilter
              pens={sows.filter((s) => !s.archived).map((s) => s.pen)}
              value={penFilter}
              onChange={(v) => {
                setPenFilter(v)
                savePenFilter('gestation', v)
              }}
            />
            {/* Short list: one row per sow, tap one for her card. */}
            <ShortListSwitch on={shortList.on} onChange={shortList.setOn} />
            </div>
            </div>
            )}

            {shownView === 'after' ? (
              // After Farrowing: until her litter is weaned — then she's Open.
              <section key="after" data-testid="after-farrowing-section" className="anim-page">
                <p className="mb-3 text-sm text-neutral-500">{t('afHint')}</p>
                {afterFarrowing.length === 0 ? (
                  <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center text-sm text-neutral-500 shadow-sm">
                    {t('afEmpty')}
                  </div>
                ) : shortOn ? (
                  // Short list: one row each; her open card is the same card.
                  <>
                    {shortTop(afterFarrowing.filter(({ sow }) => !calSowId || sow.id === calSowId).length)}
                    <div className="anim-list grid grid-cols-1 gap-2">
                      {afterFarrowing.filter(({ sow }) => !calSowId || sow.id === calSowId).map(({ breeding, sow }) =>
                        shortList.openId === breeding.id ? (
                          <OpenCard key={breeding.id} id={breeding.id} onHide={shortList.close}>
                            {afterCard(breeding, sow)}
                          </OpenCard>
                        ) : (
                          <AfterFarrowingShortRow
                            key={breeding.id}
                            breeding={breeding}
                            pen={sow.pen ?? ''}
                            pens={pens}
                            onOpen={() => shortList.toggle(breeding.id)}
                          />
                        ),
                      )}
                    </div>
                  </>
                ) : (
                  <div className="anim-list grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {afterFarrowing.filter(({ sow }) => !calSowId || sow.id === calSowId).map(({ breeding, sow }) => afterCard(breeding, sow))}
                  </div>
                )}
              </section>
            ) : shownView !== 'gestation' ? (
              <section key={shownView} data-testid="awaiting-section" data-view={shownView} className="anim-page">
                {!focused && (
                  <p className="mb-3 text-sm text-neutral-500">
                    {t(shownView === 'rebreed' ? 'needsRebreedingHint' : 'awaitingCheckHint')}
                  </p>
                )}
                {shownAwaiting.length === 0 ? (
                  <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center text-sm text-neutral-500 shadow-sm">
                    {t('awaitingGroupEmpty')}
                  </div>
                ) : shortOn ? (
                  <>
                    {shortTop(shownAwaiting.length)}
                    <div
                      data-testid={`awaiting-group-${shownView === 'rebreed' ? 'needs-rebreeding' : 'awaiting-check'}`}
                      className="anim-list grid grid-cols-1 gap-2"
                    >
                      {shownAwaiting.map((breeding) =>
                        shortList.openId === breeding.id ? (
                          <OpenCard key={breeding.id} id={breeding.id} onHide={shortList.close}>
                            {pendingCard(breeding)}
                          </OpenCard>
                        ) : (
                          <AwaitingShortRow
                            key={breeding.id}
                            breeding={breeding}
                            pen={sowPenOf(breeding.sowId)}
                            pens={pens}
                            onOpen={() => shortList.toggle(breeding.id)}
                          />
                        ),
                      )}
                    </div>
                  </>
                ) : (
                  <>
                      <div
                        data-testid={`awaiting-group-${shownView === 'rebreed' ? 'needs-rebreeding' : 'awaiting-check'}`}
                        // No row gap: each card spans 11 shared rows (subgrid) and a gap would
                        // sit between every one of them. Cards keep their own space below.
                        className="anim-list grid grid-cols-1 items-stretch gap-x-4 gap-y-0 md:grid-cols-2 xl:grid-cols-3"
                      >
                        {shownAwaiting.map((breeding) => pendingCard(breeding))}
                      </div>
                  </>
                )}
              </section>
            ) : (
              <section key="gestation" data-testid="gestation-section" className="anim-page">
                {confirmed.length === 0 ? (
                  <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center shadow-sm">
                    <PiggyBank className="mx-auto mb-3 size-12 text-neutral-300" />
                    <p className="font-semibold text-neutral-900">{t('noActiveGestations')}</p>
                    <p className="mt-1 text-sm text-neutral-500">
                      {t('recordBreedingToStart')}
                    </p>
                    <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
                      <Plus className="size-4" />
                      {t('newBreeding')}
                    </Button>
                  </div>
                ) : (
                  <>
                  {/* Who farrows — only when the farm has a caretaker (or one
                      already has a farrowing): you, then one chip per
                      caretaker (every active one, even at 0). */}
                  {!calSowId && (caretakers.some((c) => c.status === 'active') || confirmed.some((b) => b.farrowingCaretakerId)) && (
                    <div data-testid="farrow-filter" className="mb-4 flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                        {t('whoFarrowsLabel')}
                      </span>
                      {[
                        ['all', `${t('filterAll')} (${confirmed.length})`],
                        ['owner', t('youRecordGroup', { n: confirmed.filter((b) => !b.farrowingCaretakerId).length })],
                        // Active caretakers, plus anyone still given a farrowing.
                        ...[
                          ...new Set([
                            ...caretakers.filter((c) => c.status === 'active').map((c) => c.id),
                            ...confirmed.flatMap((b) => (b.farrowingCaretakerId ? [b.farrowingCaretakerId] : [])),
                          ]),
                        ].map((id) => [
                          id,
                          `${caretakers.find((c) => c.id === id)?.name ?? t('dashColCaretaker')} (${
                            confirmed.filter((b) => b.farrowingCaretakerId === id).length
                          })`,
                        ]),
                      ].map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          data-testid={`farrow-filter-${key}`}
                          aria-pressed={farrowFilter === key}
                          onClick={() => setFarrowFilter(key)}
                          className={`flex h-8 items-center rounded-full border px-3 text-[13px] transition-colors ${
                            farrowFilter === key
                              ? 'border-emerald-200 bg-emerald-50 font-semibold text-emerald-700'
                              : 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* From a stat card: say what's shown, with a way back. */}
                  {dueFilter !== 'all' && (
                    <p data-testid="due-filter-note" className="mb-4 flex items-center gap-2 text-sm text-neutral-600">
                      {t(dueFilter === 'near' ? 'showingNearFarrowing' : 'showingOverdue')}
                      <button
                        type="button"
                        data-testid="due-filter-clear"
                        onClick={() => setDueFilter('all')}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        {t('showAllSows')}
                      </button>
                    </p>
                  )}
                  {shownConfirmed.length === 0 && (
                    <p className="rounded-2xl border border-dashed border-neutral-200 py-8 text-center text-sm text-neutral-500">
                      {t('awaitingGroupEmpty')}
                    </p>
                  )}
                  {/* 2 per row at most (room for longer Tagalog); cards in a row
                      share one height, with Farrowed lined up at the bottom. */}
                  {shortOn ? (
                    // Short list: one row each; her open card is the same card.
                    <>
                      {shortTop(shownConfirmed.length)}
                      <div data-testid="gestation-grid" className="anim-list grid grid-cols-1 gap-2">
                        {shownConfirmed.map((breeding) =>
                          shortList.openId === breeding.id ? (
                            <OpenCard key={breeding.id} id={breeding.id} onHide={shortList.close}>
                              {gestationCard(breeding)}
                            </OpenCard>
                          ) : (
                            <GestationShortRow
                              key={breeding.id}
                              breeding={breeding}
                              pen={sowPenOf(breeding.sowId)}
                              pens={pens}
                              onOpen={() => shortList.toggle(breeding.id)}
                              onFarrowed={() => setFarrowingFor(breeding)}
                            />
                          ),
                        )}
                      </div>
                    </>
                  ) : (
                  <div data-testid="gestation-grid" className="anim-list grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {shownConfirmed.map((breeding) => gestationCard(breeding))}
                  </div>
                  )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <BreedingFormModal
        key={breedFor ?? 'new'}
        initialSowId={breedFor ?? undefined}
        open={createOpen}
        onClose={() => {
          setCreateOpen(false)
          setBreedFor(null)
        }}
        availableSows={availableSows}
        availableBoars={availableBoars}
        onCreated={handleCreated}
        breedings={breedings}
        onBreedingUpdated={(b) => setBreedings((prev) => prev.map((x) => (x.id === b.id ? b : x)))}
      />

      {editing && (
        <EditBreedingModal
          breeding={editing}
          breedings={breedings}
          boars={boars}
          onClose={() => setEditing(null)}
          onUpdated={handleUpdated}
        />
      )}

      {losing && (
        <PregnancyLostModal
          breeding={losing}
          pens={pens}
          sowPen={sowPenOf(losing.sowId)}
          onClose={() => setLosing(null)}
          onSave={handleLost}
        />
      )}
      {askAfterLost && (
        <RebreedAskDialog
          sowTag={askAfterLost.sowTag}
          onRebreed={() => {
            setRebreedNow(askAfterLost.breedingId)
            showHer(askAfterLost.sowId, 'rebreed', 'flashMovedHere')
            setAskAfterLost(null)
          }}
          onNotYet={() => {
            showHer(askAfterLost.sowId, 'rebreed', 'flashMovedHere')
            setAskAfterLost(null)
          }}
        />
      )}

      {diedFor && sows.find((s) => s.id === diedFor) && (
        <ArchiveSowDialog
          sow={sows.find((s) => s.id === diedFor)!}
          breedings={breedings.filter((b) => b.sowId === diedFor)}
          reason="died"
          onCancel={() => setDiedFor(null)}
          onArchived={(undo) => {
            const tag = sows.find((s) => s.id === diedFor)?.tagId ?? ''
            const sowId = diedFor
            const back = shownView
            setDiedFor(null)
            void loadData(true)
            toast.success(t('sowArchivedToast', { tag }), {
              duration: 10000,
              action: {
                label: t('undoAction'),
                onClick: () =>
                  void undo()
                    .then(() => loadData(true))
                    .then(() => {
                      toast.success(t('archiveUndone', { tag }))
                      showHer(sowId, back, 'flashMovedHere')
                    })
                    .catch((error) => toast.error(error instanceof Error ? error.message : t('couldNotRestoreSow'))),
              },
            })
          }}
        />
      )}

      {previousPlanFor && (
        <UsePreviousPlanModal
          key={previousPlanFor}
          open
          sowNumber={breedings.find((b) => b.id === previousPlanFor)?.sowNumber ?? ''}
          plan={previousPlans.find((p) => p.breedingId === previousPlanFor) ?? null}
          onClose={() => setPreviousPlanFor(null)}
          onApply={handleApplyPreviousPlan}
        />
      )}

      {farrowingFor && (
        <FarrowingResultModal
          breeding={farrowingFor}
          farrowingDayPlan={farrowingDayPlanOf(vaccinationRecords, farrowingFor.id)}
          onClose={() => setFarrowingFor(null)}
          onSaved={handleFarrowed}
          onUndone={(back) => {
            setBreedings((prev) => prev.map((b) => (b.id === back.id ? back : b)))
            showHer(back.sowId, 'gestation', 'flashMovedHere')
            void sowApi.list().then(setSows).catch(() => {})
            loadVaccinationRecords()
          }}
        />
      )}

      {deleting && deleteHealthCount !== null && deleteNeedsCode && (
        <DeleteWithCodeModal
          title={t('deleteBreedingCodeTitle', { sow: deleting.sowNumber })}
          summary={deleteSummaryOf(deleting)}
          intro={t('deleteErasedForever')}
          items={[
            t('deleteLineBreeding'),
            ...(deleteHeatCount > 0 ? [t('deleteLineHeatChecks', { n: deleteHeatCount })] : []),
            ...(deleteHealthCount > 0 ? [t('deleteLineHealthChecks', { n: deleteHealthCount })] : []),
            ...(deleteCare.length > 0 ? [t('deleteLineCareRecords', { n: deleteCare.length })] : []),
          ]}
          notes={[
            ...(deleting.pregnancyStatus === 'confirmed'
              ? [t('deletePregnantNote', { day: gestationDay(deleting.breedingDate) })]
              : [t('deleteWaitingNote')]),
            t('deleteCycleCurrentNote'),
          ]}
          hint={t('deleteBreedingCodeHint')}
          busy={busyId === deleting.id}
          onConfirm={() => void handleDelete(true)}
          onClose={() => setDeletingId(null)}
          // Lost the pregnancy? Record that instead — it stays in her history.
          onArchiveInstead={
            deleting.pregnancyStatus === 'confirmed'
              ? () => {
                  setDeletingId(null)
                  setLosing(deleting)
                }
              : undefined
          }
          insteadLabel={t('pregnancyLostInstead')}
          insteadIcon={HeartCrack}
        />
      )}

      {deleting && deleteHealthCount !== null && !deleteNeedsCode && (
        <ConfirmDialog
          icon={Trash2}
          testId="delete-breeding-quick"
          title={t('deleteBreedingQuickTitle')}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete')}
          busy={busyId === deletingId}
          onCancel={() => setDeletingId(null)}
          onConfirm={() => void handleDelete()}
        >
          <DeleteSummary lines={deleteSummaryOf(deleting)} />
          {/* What else goes — a light note, not a warning. */}
          <div data-testid="delete-also" className="rounded-xl bg-neutral-50 p-3 text-sm text-neutral-600">
            <p className="flex items-center gap-1.5 font-medium text-neutral-700">
              <Info className="size-4 flex-shrink-0 text-neutral-400" />
              {deleteAlsoOf(deleting).length > 0 ? t('deleteAlsoRemoveTitle') : t('deleteBackToOpen')}
            </p>
            {deleteAlsoOf(deleting).length > 0 && (
              <>
                <ul className="mt-1 list-disc space-y-0.5 pl-10">
                  {deleteAlsoOf(deleting).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="mt-1.5 pl-5">{t('deleteBackToOpen')}</p>
              </>
            )}
          </div>
        </ConfirmDialog>
      )}

      {assigningCheck && (
        <AssignHeatCheckModal
          breeding={assigningCheck}
          sow={sows.find((x) => x.id === assigningCheck.sowId)}
          checks={pregnancyChecks}
          openTasks={openHeatTasks.filter((o) => o.sowId === assigningCheck.sowId)}
          onClose={() => setAssigningCheck(null)}
          onCreated={() => {
            loadPregnancyChecks()
            showHer(assigningCheck.sowId, null, 'flashAssigned')
          }}
          heatHour={heatReminderHour}
        />
      )}

      {changingTask && (
        <EditTaskModal
          task={changingTask}
          sows={sows}
          caretakers={caretakers}
          onClose={() => setChangingTask(null)}
          onUpdated={() => {
            setChangingTask(null)
            loadPregnancyChecks()
            showHer(changingTask.sowId ?? '', null, 'flashUpdated')
          }}
        />
      )}

    </div>
  )
}
