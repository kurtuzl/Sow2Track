import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { pregnancyCheckApi } from '../../lib/api/pregnancyChecks'
import { getMyProfile } from '../../lib/api/users'
import { AssignHeatCheckModal } from '../../components/gestation/AssignHeatCheckModal'
import type { OpenHeatTask, PregnancyCheck, PregnancyCheckInput } from '../../lib/pregnancyCheck'
import { PiggyBank, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { BreedingFormModal } from '../../components/gestation/BreedingFormModal'
import { EditBreedingModal } from '../../components/gestation/EditBreedingModal'
import { GestationCard } from '../../components/gestation/GestationCard'
import { PendingBreedingCard } from '../../components/gestation/PendingBreedingCard'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { UsePreviousPlanModal } from '../../components/gestation/UsePreviousPlanModal'
import { PregnancyLostModal } from '../../components/gestation/PregnancyLostModal'
import { breedingApi, type RebreedInput } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { farrowingDayPlanOf, penTransferOf } from '../../lib/vaccinationTimeline'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { daysUntilFarrowing } from '../../lib/gestation'
import { useLanguage } from '../../hooks/useLanguage'
import type { Boar, Breeding, Caretaker, LostReason, PreviousPlan, PreviousPlanItem, Sow, Task, VaccinationRecord } from '../../lib/types'
import { FarrowingHandlerLine } from '../../components/gestation/FarrowingHandlerLine'
import { CaretakerBadge } from '../../components/gestation/CaretakerBadge'
import { caretakerApi } from '../../lib/api/caretakers'
import { taskApi } from '../../lib/api/tasks'
import { EditTaskModal } from '../../components/tasks/EditTaskModal'
import { FieldNote } from '../../components/ui/FormNotes'

export function GestationPage() {
  const { t } = useLanguage()
  const [sows, setSows] = useState<Sow[]>([])
  // Sows in Gestation: everyone / the ones a caretaker records / yours.
  const [farrowFilter, setFarrowFilter] = useState<'all' | 'caretaker' | 'owner'>('all')
  // For "Caretaker: … · Change" on each card.
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  useEffect(() => {
    caretakerApi.list().then(setCaretakers).catch(() => {})
  }, [])

  const [boars, setBoars] = useState<Boar[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  // Which list is shown, and (on Awaiting) which decision group.
  const location = useLocation()
  // A heat check notification opens Awaiting Confirmation.
  const [view, setView] = useState<'gestation' | 'awaiting'>(() =>
    (location.state as { view?: string } | null)?.view === 'awaiting' ? 'awaiting' : 'gestation',
  )
  const [pregnancyChecks, setPregnancyChecks] = useState<PregnancyCheck[]>([])
  const [openHeatTasks, setOpenHeatTasks] = useState<OpenHeatTask[]>([])
  // "Heat check reminders" (Settings) — for the reminder line on each card.
  const [heatRemindersOn, setHeatRemindersOn] = useState<boolean | undefined>(undefined)
  const [heatReminderHour, setHeatReminderHour] = useState<number | undefined>(undefined)
  const [assigningCheck, setAssigningCheck] = useState<Breeding | null>(null)
  // "Change" on a card's heat check task: its Edit window (who / when).
  const [changingTask, setChangingTask] = useState<Task | null>(null)
  const [awaitingFilter, setAwaitingFilter] = useState<'needs-rebreeding' | 'awaiting-check' | null>(null)
  const [editing, setEditing] = useState<Breeding | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [farrowingFor, setFarrowingFor] = useState<Breeding | null>(null)
  // Only for each card's Farrowing Day plan — never blocks the page.
  const [vaccinationRecords, setVaccinationRecords] = useState<VaccinationRecord[]>([])
  const [markingMovedId, setMarkingMovedId] = useState<string | null>(null)
  // "Use last cycle's plan": offered per sow pregnant again; the one open.
  const [previousPlans, setPreviousPlans] = useState<PreviousPlan[]>([])
  const [previousPlanFor, setPreviousPlanFor] = useState<string | null>(null)
  // "Pregnancy lost?" — the confirmed breeding being marked lost.
  const [losing, setLosing] = useState<Breeding | null>(null)

  async function handleLost(input: { lostDate: string; reason: LostReason; note?: string }): Promise<boolean> {
    if (!losing) return false
    try {
      const updated = await breedingApi.markLost(losing.id, input)
      setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
      toast.success(t('pregnancyLostToast', { sow: losing.sowNumber }))
      setLosing(null)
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

  async function handleMarkMoved(record: VaccinationRecord) {
    setMarkingMovedId(record.id)
    try {
      const updated = await vaccinationRecordApi.complete(record.id)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t('penTransferMovedToast'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setMarkingMovedId(null)
    }
  }

  // Undo an accidental "Mark as moved" — the same Undo as on the Vaccination page.
  async function handleUndoMoved(record: VaccinationRecord) {
    setMarkingMovedId(record.id)
    try {
      const updated = await vaccinationRecordApi.undo(record.id)
      setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      toast.success(t('penUndoneToast'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setMarkingMovedId(null)
    }
  }

  const loadVaccinationRecords = useCallback(() => {
    void vaccinationRecordApi
      .list()
      .then(setVaccinationRecords)
      .catch(() => setVaccinationRecords([]))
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

  const loadPregnancyChecks = useCallback(() => {
    void pregnancyCheckApi
      .overview()
      .then((o) => {
        setPregnancyChecks(o.checks)
        setOpenHeatTasks(o.openTasks)
      })
      .catch(() => setPregnancyChecks([]))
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
      toast.success(t('heatCheckSaved'))
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveHeatCheck'))
      return false
    }
  }

  async function handleDeleteCheck(id: string) {
    try {
      await pregnancyCheckApi.remove(id)
      setPregnancyChecks((prev) => prev.filter((c) => c.id !== id))
      toast.success(t('heatCheckDeleted'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveHeatCheck'))
    }
  }

  const loadData = useCallback(async () => {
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

  // Who looks after her and who records this farrowing (confirmed cards).
  const farrowingLineFor = (breeding: Breeding) => {
    const sow = sows.find((x) => x.id === breeding.sowId)
    if (!sow || (!sow.assignedTo && !caretakers.some((c) => c.status === 'active'))) return null
    return (
      <FarrowingHandlerLine
        breeding={breeding}
        assignedTo={sow.assignedTo ?? null}
        caretakers={caretakers}
        onChanged={() => {
          void loadData()
          loadPregnancyChecks()
        }}
      />
    )
  }
  // Awaiting cards: who looks after her (same badge as the Gestation cards).
  const caretakerBadgeFor = (breeding: Breeding) => {
    const sow = sows.find((x) => x.id === breeding.sowId)
    if (!sow || (!sow.assignedTo && !caretakers.some((c) => c.status === 'active'))) return null
    const name = caretakers.find((c) => c.id === sow.assignedTo)?.name ?? null
    return (
      <div className="mt-2">
        <CaretakerBadge name={name} />
      </div>
    )
  }
  // An archived sow (died, sold) isn't worked on: her breedings stay out
  // of both lists (archiving ends a pregnancy she was in).
  const activeBreedings = useMemo(() => {
    const archived = new Set(sows.filter((s) => s.archived).map((s) => s.id))
    return breedings.filter((b) => !b.completed && !archived.has(b.sowId))
  }, [breedings, sows])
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
  // Default chip: the first group with something in it.
  const awaitingGroup =
    awaitingFilter ?? (awaitingCheck.length > 0 ? 'awaiting-check' : 'needs-rebreeding')
  const shownAwaiting = awaitingGroup === 'needs-rebreeding' ? needsRebreeding : awaitingCheck
  // Nearest farrowing on top (overdue sows have the earliest dates, so they
  // come first) — same order as Mobile and the Farrowing page.
  const confirmed = useMemo(
    () =>
      activeBreedings
        .filter((b) => b.pregnancyStatus === 'confirmed')
        .sort((a, b) => a.expectedFarrowingDate.localeCompare(b.expectedFarrowingDate)),
    [activeBreedings],
  )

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

  function handleCreated(breeding: Breeding) {
    setBreedings((prev) => [breeding, ...prev])
    setCreateOpen(false)
  }

  function handleUpdated(breeding: Breeding) {
    setBreedings((prev) => prev.map((b) => (b.id === breeding.id ? breeding : b)))
    setEditing(null)
  }

  function handleFarrowed(updated: Breeding) {
    // The farrowing result is saved on the same breeding record. Once completed,
    // it drops out of `activeBreedings` → the sow leaves "Sows in Gestation" and
    // the counts update. The result is viewed in Sow Details → Reproductive
    // History, so there is no "Farrowed" section here.
    setBreedings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
    setFarrowingFor(null)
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
  ) {
    setBusyId(id)
    try {
      const updated = await fn()
      setBreedings((prev) => prev.map((b) => (b.id === id ? updated : b)))
      toast.success(successMessage)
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
    void runAction(id, () => breedingApi.confirm(id), t('pregnancyConfirmedMessage')).then(() => {
      loadVaccinationRecords()
      void loadPreviousPlans().then((plans) => {
        if (plans.some((p) => p.breedingId === id)) setPreviousPlanFor(id)
      })
    })
  }

  function handleUnsuccessful(id: string) {
    void runAction(id, () => breedingApi.markUnsuccessful(id), t('breedingMarkedUnsuccessful'))
  }

  function handleRebreed(id: string, input: RebreedInput) {
    void runAction(
      id,
      () => breedingApi.rebreed(id, input),
      t('rebreedingRecordedMessage'),
    )
  }

  const deleteBlocked = Boolean(
    deletingId && vaccinationRecords.some((r) => r.breedingId === deletingId && r.completed),
  )

  async function handleDelete() {
    if (!deletingId) return
    const id = deletingId
    setBusyId(id)
    try {
      await breedingApi.remove(id)
      setBreedings((prev) => prev.filter((b) => b.id !== id))
      toast.success(t('breedingRecordDeleted'))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotDeleteBreeding'),
      )
    } finally {
      setBusyId(null)
      setDeletingId(null)
    }
  }

  return (
    <div className="min-h-full bg-neutral-50">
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

      {/* Stat cards — same look as the Tasks page's. */}
      <div className="px-8 pb-1 pt-5">
        <div data-testid="gestation-stats" className="grid grid-cols-3 gap-4">
          <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
            <div className="text-2xl font-bold text-emerald-700">{counts.inGestation}</div>
            <div className="mt-1 text-xs font-medium text-emerald-700 opacity-80">{t('inGestation')}</div>
          </div>
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
            <div className="text-2xl font-bold text-amber-700">{counts.near}</div>
            <div className="mt-1 text-xs font-medium text-amber-700 opacity-80">{t('nearFarrowing')}</div>
          </div>
          <div className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
            <div className="text-2xl font-bold text-red-700">{counts.overdue}</div>
            <div className="mt-1 text-xs font-medium text-red-700 opacity-80">{t('overdue')}</div>
          </div>
        </div>
      </div>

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
            {/* View filter: one list at a time — Sows in Gestation or
                Awaiting Confirmation — each with its count. */}
            <div
              role="tablist"
              data-testid="gestation-view-tabs"
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
            >
              {(
                [
                  ['gestation', 'sowsInGestation', confirmed.length],
                  ['awaiting', 'awaitingConfirmation', pending.length],
                ] as const
              ).map(([value, labelKey, count]) => {
                const active = view === value
                const needsAttention = value === 'awaiting' && count > 0
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`gestation-tab-${value}`}
                    onClick={() => setView(value)}
                    className={`flex h-10 flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 font-semibold text-white'
                        : 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {t(labelKey)}
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        active
                          ? 'bg-white/20 text-white'
                          : needsAttention
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            {view === 'awaiting' ? (
              <section data-testid="awaiting-section">
                <p className="mb-3 text-sm text-neutral-500">{t('awaitingSectionHint')}</p>
                {pending.length === 0 ? (
                  <div className="rounded-2xl border border-neutral-100 bg-white py-10 text-center text-sm text-neutral-500 shadow-sm">
                    {t('awaitingEmpty')}
                  </div>
                ) : (
                  <>
                    {/* Which decision: rebreed an unsuccessful breeding, or
                        confirm/mark a pending one. */}
                    <div className="mb-4 flex flex-wrap gap-2" data-testid="awaiting-filter">
                      {(
                        [
                          ['awaiting-check', 'awaitingCheckGroup', awaitingCheck.length],
                          ['needs-rebreeding', 'needsRebreedingGroup', needsRebreeding.length],
                        ] as const
                      ).map(([value, labelKey, count]) => {
                        const active = awaitingGroup === value
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={active}
                            data-testid={`awaiting-chip-${value}`}
                            onClick={() => setAwaitingFilter(value)}
                            className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                              active
                                ? 'border-emerald-200 bg-emerald-50 font-semibold text-emerald-700'
                                : 'border-neutral-200 bg-white font-medium text-neutral-600 hover:bg-neutral-50'
                            }`}
                          >
                            {t(labelKey)}
                            <span className={active ? 'text-emerald-600' : 'text-neutral-400'}>({count})</span>
                          </button>
                        )
                      })}
                    </div>
                    {shownAwaiting.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-neutral-200 py-8 text-center text-sm text-neutral-500">
                        {t('awaitingGroupEmpty')}
                      </p>
                    ) : (
                      <div
                        data-testid={`awaiting-group-${awaitingGroup}`}
                        className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 2xl:grid-cols-3"
                      >
                        {shownAwaiting.map((breeding) => (
                          <PendingBreedingCard
                            key={breeding.id}
                            breeding={breeding}
                            busy={busyId === breeding.id}
                            onConfirm={() => handleConfirm(breeding.id)}
                            onUnsuccessful={() => handleUnsuccessful(breeding.id)}
                            onRebreed={(input) => handleRebreed(breeding.id, input)}
                            onEdit={() => setEditing(breeding)}
                            onDelete={() => setDeletingId(breeding.id)}
                            availableBoars={availableBoars}
                            checks={pregnancyChecks}
                            remindersOn={heatRemindersOn}
                            reminderHour={heatReminderHour}
                            onAssignCheck={() => setAssigningCheck(breeding)}
                            hasCaretaker={caretakers.some(
                              (c) =>
                                c.status === 'active' &&
                                c.id === sows.find((x) => x.id === breeding.sowId)?.assignedTo,
                            )}
                            caretakerSlot={caretakerBadgeFor(breeding)}
                            openHeatTask={openHeatTasks.find((o) => o.sowId === breeding.sowId) ?? null}
                            onChangeHeatTask={() => {
                              const open = openHeatTasks.find((o) => o.sowId === breeding.sowId)
                              if (open) void openChangeHeatTask(open.taskId)
                            }}
                            onRecordCheck={(input) => handleRecordCheck(breeding.id, input)}
                            onDeleteCheck={(id) => void handleDeleteCheck(id)}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            ) : (
              <section data-testid="gestation-section">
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
                  <div data-testid="farrow-filter" className="mb-4 flex flex-wrap gap-2">
                    {(
                      [
                        ['all', `${t('filterAll')} (${confirmed.length})`],
                        ['caretaker', t('caretakerRecordsGroup', { n: confirmed.filter((b) => b.farrowingCaretakerId).length })],
                        ['owner', t('youRecordGroup', { n: confirmed.filter((b) => !b.farrowingCaretakerId).length })],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        data-testid={`farrow-filter-${key}`}
                        aria-pressed={farrowFilter === key}
                        onClick={() => setFarrowFilter(key)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          farrowFilter === key
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {/* 2 per row at most (room for longer Tagalog); cards in a row
                      share one height, with Farrowed lined up at the bottom. */}
                  <div data-testid="gestation-grid" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {confirmed
                      .filter((b) =>
                        farrowFilter === 'all' ? true : farrowFilter === 'caretaker' ? Boolean(b.farrowingCaretakerId) : !b.farrowingCaretakerId,
                      )
                      .map((breeding) => (
                      <GestationCard
                        key={breeding.id}
                        breeding={breeding}
                        onEdit={() => setEditing(breeding)}
                        onDelete={() => setDeletingId(breeding.id)}
                        onFarrowed={() => setFarrowingFor(breeding)}
                        farrowingDayPlan={farrowingDayPlanOf(vaccinationRecords, breeding.id)}
                        penTransfer={penTransferOf(vaccinationRecords, breeding.id)}
                        onMarkMoved={() => {
                          const pen = penTransferOf(vaccinationRecords, breeding.id)
                          if (pen) void handleMarkMoved(pen)
                        }}
                        onUndoMoved={() => {
                          const pen = penTransferOf(vaccinationRecords, breeding.id)
                          if (pen) void handleUndoMoved(pen)
                        }}
                        markingMoved={markingMovedId !== null && markingMovedId === penTransferOf(vaccinationRecords, breeding.id)?.id}
                        caretakerSlot={farrowingLineFor(breeding)}
                        previousPlanCount={previousPlans.find((p) => p.breedingId === breeding.id)?.items.length ?? 0}
                        onUsePreviousPlan={() => setPreviousPlanFor(breeding.id)}
                        onLost={() => setLosing(breeding)}
                      />
                    ))}
                  </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <BreedingFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        availableSows={availableSows}
        availableBoars={availableBoars}
        onCreated={handleCreated}
        breedings={breedings}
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

      {losing && <PregnancyLostModal breeding={losing} onClose={() => setLosing(null)} onSave={handleLost} />}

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
        />
      )}

      {deletingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="mb-1 font-semibold text-neutral-900">
              {t('deleteBreedingRecordTitle')}
            </h3>
            <p className="text-sm leading-relaxed text-neutral-500">
              {t('deleteBreedingRecordDescription')}
            </p>
            {/* Care marked done on it is kept — say so before Delete. */}
            {deleteBlocked && (
              <div className="mt-3">
                <FieldNote tone="error" testId="delete-blocked-note">
                  {t('deleteBlockedDoneCare')}
                </FieldNote>
              </div>
            )}
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busyId === deletingId || deleteBlocked}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {assigningCheck && (
        <AssignHeatCheckModal
          breeding={assigningCheck}
          sow={sows.find((x) => x.id === assigningCheck.sowId)}
          checks={pregnancyChecks}
          openTask={openHeatTasks.find((o) => o.sowId === assigningCheck.sowId) ?? null}
          onClose={() => setAssigningCheck(null)}
          onCreated={loadPregnancyChecks}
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
          }}
        />
      )}
    </div>
  )
}
