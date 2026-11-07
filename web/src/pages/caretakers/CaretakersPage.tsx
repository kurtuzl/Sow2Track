import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Trash2, UserPlus, UserX, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { InviteCaretakerModal } from '../../components/caretakers/InviteCaretakerModal'
import { CreateCaretakerTaskModal } from '../../components/caretakers/CreateCaretakerTaskModal'
import { AssignTaskModal } from '../../components/caretakers/AssignTaskModal'
import { PendingInvitationCard } from '../../components/caretakers/PendingInvitationCard'
import { RecentActivityCard } from '../../components/caretakers/RecentActivityCard'
import { LeaveRequestCard } from '../../components/caretakers/LeaveRequestCard'
import { LeaveRequestReviewModal } from '../../components/caretakers/LeaveRequestReviewModal'
import { TeamMemberCard } from '../../components/caretakers/TeamMemberCard'
import { CaretakerDetailsModal } from '../../components/caretakers/CaretakerDetailsModal'
import { caretakerApi } from '../../lib/api/caretakers'
import { sowApi } from '../../lib/api/sows'
import { taskApi } from '../../lib/api/tasks'
import { notificationApi } from '../../lib/api/notifications'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { breedingApi } from '../../lib/api/breedings'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { ownerPlanWork, type PlanWork } from '../../lib/ownerWork'
import { getTodayString } from '../../lib/dates'
import { useAuth } from '../../hooks/useAuth'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import type { AppNotification, Breeding, Caretaker, HealthAssessment, Sow, Task, VaccinationRecord } from '../../lib/types'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { StatKey } from '../../components/tasks/TaskStatTiles'
import { useFlash } from '../../hooks/useFlash'
import type { TranslationKey } from '../../lib/i18n/translations'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

/**
 * Owner-side Caretaker management (Figma `CaretakerManagement` screen, Owner
 * half only). Matches Figma's structure: header → a two-column top area on
 * `xl` screens (Recent Activity left; Pending Invitations + Leave Requests
 * right) → a full-width, responsive Team Members grid.
 *
 * All data — caretakers, sows, tasks, notifications, health assessments —
 * comes from endpoints this app already exposes; Recent Activity and the
 * Leave Request review flow are read entirely from that same data (see
 * `RecentActivityCard` and `LeaveRequestReviewModal` for exactly which
 * fields each one reads and why no new backend endpoint was needed).
 */
export function CaretakersPage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { currentFarm } = useFarm()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  // After a save: the card(s) outlined where they now are.
  const flash = useFlash()
  const taskCards = (ids: string[]) => ids.map((id) => `#caretaker-task-${id}`)
  const [sows, setSows] = useState<Sow[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [healthAssessments, setHealthAssessments] = useState<HealthAssessment[]>([])
  // Each assigned sow's group (Awaiting Check, After Farrowing…) — extra.
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [plans, setPlans] = useState<VaccinationRecord[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showInvite, setShowInvite] = useState(false)
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  // Their name, typed to confirm removing them.
  const [removeConfirmText, setRemoveConfirmText] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [taskModalFor, setTaskModalFor] = useState<Caretaker | null>(null)
  const [assignModalFor, setAssignModalFor] = useState<Caretaker | null>(null)
  const [reviewingLeaveFor, setReviewingLeaveFor] = useState<Caretaker | null>(null)
  // Caretaker Details (the Figma popup) — whose, and a notification's task.
  const [viewing, setViewing] = useState<{ id: string; taskId: string | null; view?: StatKey } | null>(null)
  const loadData = useCallback(async (quiet = false) => {
    try {
      const [caretakerList, sowList, taskList, notificationRes, assessmentList, breedingList, planList] =
        await Promise.all([
          caretakerApi.list(),
          sowApi.list(),
          // The Owner Tasks list (`taskApi.list()`) excludes every
          // Caretaker-assigned task by design — this page needs the
          // complement of that list (workload counts + task history), so it
          // uses the dedicated Caretaker Management endpoint instead.
          taskApi.listCaretakerManagement(),
          notificationApi.list(),
          healthAssessmentApi.list(),
          breedingApi.list().catch(() => [] as Breeding[]),
          // Care plans — a caretaker's pen cleaning / pen move when they
          // farrow her (their work, as on their phone).
          vaccinationRecordApi.list().catch(() => [] as VaccinationRecord[]),
        ])
      setCaretakers(caretakerList)
      setSows(sowList)
      setTasks(taskList)
      setNotifications(notificationRes.notifications)
      setHealthAssessments(assessmentList)
      setBreedings(breedingList)
      setPlans(planList)
      setStatus('ready')
    } catch (error) {
      // A background re-read keeps what's on screen.
      if (quiet) return
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadCaretakers'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  // Someone else may change the farm meanwhile (a caretaker on the phone).
  useLiveRefresh(() => loadData(true))

  // Opens a specific caretaker's detail view when arriving from the Dashboard
  // (Tasks Due → a Caretaker task) via `?caretakerId=` — mirrors this page's
  // own `?tab=` convention (see SowManagementPage) rather than nav state, so
  // the destination survives a refresh/back-forward. No new endpoint — just
  // finds the caretaker in data this page already loads, then clears the
  // param so it only fires once.
  //
  // Notifications reuse the same param: `&taskId=` (a caretaker's task,
  // forwarded by TasksPage) focuses that task inside the detail view, and
  // `&review=leave` (a leave-request notification) opens the existing leave
  // review dialog while the request is still pending.
  useEffect(() => {
    const caretakerId = searchParams.get('caretakerId')
    if (!caretakerId || status !== 'ready') return
    const taskId = searchParams.get('taskId')
    const review = searchParams.get('review')
    // Tasks just given from the Tasks page: outlined in their details.
    const given = location.state as { flashTaskIds?: string[]; flashTag?: TranslationKey } | null
    const target = caretakers.find((c) => c.id === caretakerId && c.status === 'active')
    if (!target) {
      // Arrived from a notification about someone who has since left.
      if (taskId || review) toast.error(t('caretakerNoLongerAvailable'))
    } else if (review === 'leave') {
      if (target.leaveRequest?.status === 'pending') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setReviewingLeaveFor(target)
      } else {
        toast.info(t('leaveRequestNoLongerPending'))
        setViewing({ id: target.id, taskId: null })
      }
    } else {
      // Their details (on that task, if a notification sent one).
      setViewing({ id: target.id, taskId })
      if (given?.flashTaskIds?.length) flash(taskCards(given.flashTaskIds), t(given.flashTag ?? 'flashJustAdded'))
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('caretakerId')
        next.delete('taskId')
        next.delete('review')
        return next
      },
      { replace: true },
    )
  }, [searchParams, setSearchParams, caretakers, status, t, location.state, flash])

  // Scrolls to the Team Members section when arriving via a `#team-members`
  // link (the Dashboard's "View All" for Caretaker Tasks) — client-side route
  // changes don't auto-scroll to a hash the way a full page load would.
  useEffect(() => {
    if (location.hash !== '#team-members' || status !== 'ready') return
    document.getElementById('team-members')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash, status])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const pending = useMemo(() => caretakers.filter((c) => c.status === 'pending'), [caretakers])
  const active = useMemo(() => caretakers.filter((c) => c.status === 'active'), [caretakers])
  const leaveRequests = useMemo(
    () => active.filter((c) => c.leaveRequest?.status === 'pending'),
    [active],
  )

  /** The pregnancies you gave them to farrow (not farrowed yet). */
  function farrowingCount(caretaker: Caretaker): number {
    return breedings.filter((b) => !b.completed && b.farrowingCaretakerId === caretaker.id).length
  }

  function activeTaskCount(caretaker: Caretaker): number {
    return tasks.filter((tsk) => tsk.assignedTo === caretaker.id && !tsk.completed).length
  }

  // Their pen cleaning / pen move for the sows they farrow (no task — theirs
  // because they farrow her), exactly as their phone lists it.
  function penWorkOf(caretaker: Caretaker): PlanWork[] {
    return ownerPlanWork(plans, sows, breedings, getTodayString(), caretaker.id)
  }

  function handlePlanChanged(updated: VaccinationRecord) {
    setPlans((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
  }

  function handleInvited(caretaker: Caretaker) {
    setCaretakers((prev) => [caretaker, ...prev])
    flash(`[data-caretaker-id="${caretaker.id}"]`, t('flashJustAdded'))
  }

  /** Tasks just created or given: their details open, those outlined. */
  function showTheirTasks(caretakerId: string, ids: string[], tag: TranslationKey) {
    setViewing((v) => (v?.id === caretakerId ? v : { id: caretakerId, taskId: null }))
    flash(taskCards(ids), t(tag))
  }

  async function handleResend(caretaker: Caretaker) {
    setBusyId(caretaker.id)
    try {
      const updated = await caretakerApi.resend(caretaker.id)
      setCaretakers((prev) => prev.map((c) => (c.id === caretaker.id ? updated : c)))
      toast.success(t('invitationResentMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotResendInvitation'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancelInvite() {
    if (!cancelingId) return
    const id = cancelingId
    setBusyId(id)
    try {
      await caretakerApi.remove(id)
      setCaretakers((prev) => prev.filter((c) => c.id !== id))
      toast.success(t('invitationCancelledMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCancelInvitation'))
    } finally {
      setBusyId(null)
      setCancelingId(null)
    }
  }

  function handleTaskCreated(task: Task) {
    setTasks((prev) => [task, ...prev])
  }

  function handleTasksAssigned(updated: Task[]) {
    // A plan given as a task now belongs to that task.
    void vaccinationRecordApi
      .list()
      .then(setPlans)
      .catch(() => {})
    setTasks((prev) => {
      const byId = new Map(updated.map((tsk) => [tsk.id, tsk]))
      return [...prev.map((tsk) => byId.get(tsk.id) ?? tsk), ...updated.filter((u) => !prev.some((p) => p.id === u.id))]
    })
  }

  async function handleRemove() {
    if (!removingId) return
    const id = removingId
    setBusyId(id)
    try {
      await caretakerApi.remove(id)
      setCaretakers((prev) => prev.filter((c) => c.id !== id))
      toast.success(t('caretakerRemovedMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRemoveCaretaker'))
    } finally {
      setBusyId(null)
      setRemovingId(null)
      setRemoveConfirmText('')
    }
  }

  const viewingCaretaker = viewing ? (active.find((c) => c.id === viewing.id) ?? null) : null
  const removingCaretaker = removingId ? (caretakers.find((c) => c.id === removingId) ?? null) : null

  function handleLeaveApproved(id: string) {
    setCaretakers((prev) => prev.filter((c) => c.id !== id))
    setReviewingLeaveFor(null)
  }

  function handleLeaveDeclined(updated: Caretaker) {
    setCaretakers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
    setReviewingLeaveFor(null)
  }

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="border-b border-neutral-200 bg-white px-6 pb-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">{t('navCaretaker')}</h1>
            <p className="mt-1 text-sm text-neutral-600">{t('caretakersPageSubtitle')}</p>
          </div>
          <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setShowInvite(true)}>
            <UserPlus className="size-4" />
            {t('inviteCaretaker')}
          </Button>
        </div>
      </div>

      <div className="space-y-8 p-6">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            {t('loadingCaretakers')}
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
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <RecentActivityCard
                notifications={notifications}
                healthAssessments={healthAssessments}
                ownerUid={user?.uid}
              />

              <div className="space-y-6">
                {pending.length > 0 && (
                  <section>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      {t('pendingInvitationsTitle')}
                    </h3>
                    <div className="anim-list space-y-3">
                      {pending.map((caretaker) => (
                        <div key={caretaker.id} data-caretaker-id={caretaker.id} className="rounded-2xl">
                          <PendingInvitationCard
                            caretaker={caretaker}
                            busy={busyId === caretaker.id}
                            farmName={currentFarm?.name ?? ''}
                            onResend={() => void handleResend(caretaker)}
                            onCancel={() => setCancelingId(caretaker.id)}
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {leaveRequests.length > 0 && (
                  <section>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      {t('leaveRequestsTitle')}
                    </h3>
                    <div className="anim-list space-y-3">
                      {leaveRequests.map((caretaker) => (
                        <LeaveRequestCard
                          key={caretaker.id}
                          caretaker={caretaker}
                          farrowingCount={farrowingCount(caretaker)}
                          activeTaskCount={activeTaskCount(caretaker)}
                          onView={() => setReviewingLeaveFor(caretaker)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {pending.length === 0 && leaveRequests.length === 0 && (
                  <div className="rounded-2xl border border-neutral-100 bg-white p-6 text-center text-sm text-neutral-400 shadow-sm">
                    {t('noPendingOrLeaveRequests')}
                  </div>
                )}
              </div>
            </div>

            <section id="team-members">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">
                {t('teamMembersTitle')}
              </h3>
              {active.length === 0 ? (
                <div className="rounded-2xl border border-neutral-100 bg-white py-12 text-center">
                  <Users className="mx-auto mb-4 size-16 text-neutral-300" />
                  <p className="text-neutral-500">{t('noActiveCaretakers')}</p>
                </div>
              ) : (
                <div className="anim-list grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {active.map((caretaker) => (
                    <TeamMemberCard
                      key={caretaker.id}
                      caretaker={caretaker}
                      breedings={breedings}
                      tasks={tasks.filter((tsk) => tsk.assignedTo === caretaker.id)}
                      penWork={penWorkOf(caretaker)}
                      busy={busyId === caretaker.id}
                      onAssignTask={() => setAssignModalFor(caretaker)}
                      onCreateTask={() => setTaskModalFor(caretaker)}
                      onReviewLeaveRequest={() => setReviewingLeaveFor(caretaker)}
                      onViewDetails={() => setViewing({ id: caretaker.id, taskId: null })}
                      onViewOverdueTasks={() => setViewing({ id: caretaker.id, taskId: null, view: 'overdue' })}
                      onViewTile={(view) => setViewing({ id: caretaker.id, taskId: null, view })}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {showInvite && (
        <InviteCaretakerModal
          onClose={() => setShowInvite(false)}
          onInvited={handleInvited}
          takenEmails={caretakers.map((c) => c.email)}
        />
      )}

      {/* Before the task / sow modals, so they open on top of it. */}
      {viewingCaretaker && viewing && (
        <CaretakerDetailsModal
          caretaker={viewingCaretaker}
          sows={sows}
          tasks={tasks.filter((tsk) => tsk.assignedTo === viewingCaretaker.id)}
          penWork={penWorkOf(viewingCaretaker)}
          onPlanChanged={handlePlanChanged}
          breedings={breedings}
          focusTaskId={viewing.taskId}
          initialView={viewing.view}
          onClose={() => {
            if (!taskModalFor && !assignModalFor && !removingId) setViewing(null)
          }}
          onAssignTask={() => setAssignModalFor(viewingCaretaker)}
          onCreateTask={() => setTaskModalFor(viewingCaretaker)}
          onRemove={() => setRemovingId(viewingCaretaker.id)}
          onTaskChanged={(updated) => setTasks((prev) => prev.map((tsk) => (tsk.id === updated.id ? updated : tsk)))}
          onTaskDeleted={(taskId) => setTasks((prev) => prev.filter((tsk) => tsk.id !== taskId))}
        />
      )}

      {taskModalFor && (
        <CreateCaretakerTaskModal
          caretaker={taskModalFor}
          sows={sows}
          onClose={() => setTaskModalFor(null)}
          onCreated={(task) => {
            handleTaskCreated(task)
            setTaskModalFor(null)
            showTheirTasks(taskModalFor.id, [task.id], 'flashJustAdded')
          }}
        />
      )}

      {assignModalFor && (
        <AssignTaskModal
          caretaker={assignModalFor}
          sows={sows}
          onClose={() => setAssignModalFor(null)}
          onAssigned={(updated) => {
            handleTasksAssigned(updated)
            setAssignModalFor(null)
            showTheirTasks(assignModalFor.id, updated.map((tsk) => tsk.id), 'flashAssigned')
          }}
        />
      )}

      {reviewingLeaveFor && (
        <LeaveRequestReviewModal
          caretaker={reviewingLeaveFor}
          farrowingCount={farrowingCount(reviewingLeaveFor)}
          activeTaskCount={activeTaskCount(reviewingLeaveFor)}
          onClose={() => setReviewingLeaveFor(null)}
          onApproved={handleLeaveApproved}
          onDeclined={handleLeaveDeclined}
        />
      )}

      {cancelingId && (
        <ConfirmDialog
          icon={Trash2}
          title={t('cancelInvitationTitle')}
          message={t('cancelInvitationBody')}
          cancelLabel={t('cancel')}
          confirmLabel={t('confirm')}
          busy={busyId === cancelingId}
          onCancel={() => setCancelingId(null)}
          onConfirm={() => void handleCancelInvite()}
        />
      )}

      {removingCaretaker && (
        // What happens, in real numbers — and their name typed to confirm.
        <ConfirmDialog
          icon={UserX}
          title={t('ctRemoveTitle', { name: removingCaretaker.name })}
          cancelLabel={t('cancel')}
          confirmLabel={t('removeCaretaker')}
          busy={busyId === removingCaretaker.id}
          confirmDisabled={removeConfirmText.trim().toLowerCase() !== removingCaretaker.name.trim().toLowerCase()}
          testId="remove-caretaker-dialog"
          confirmTestId="remove-caretaker-confirm"
          onCancel={() => {
            setRemovingId(null)
            setRemoveConfirmText('')
          }}
          onConfirm={() => void handleRemove()}
        >
          <ul className="mt-1 space-y-1.5 text-sm text-neutral-600">
            <li className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1.5 flex-shrink-0 rounded-full bg-red-400" />
              {t('ctRemoveAccess')}
            </li>
            <li className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1.5 flex-shrink-0 rounded-full bg-red-400" />
              {t('ctRemoveTasksBack', { n: activeTaskCount(removingCaretaker) })}
            </li>
            <li className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1.5 flex-shrink-0 rounded-full bg-red-400" />
              {t('ctRemoveSowsFree', { n: farrowingCount(removingCaretaker) })}
            </li>
            <li className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1.5 flex-shrink-0 rounded-full bg-red-400" />
              {t('ctRemoveSignedOut')}
            </li>
          </ul>
          <p className="mt-3 text-xs text-neutral-500">{t('ctRemoveReinviteHint')}</p>
          <p className="mt-3 text-sm font-semibold text-red-700">{t('ctRemoveCantUndo')}</p>
          <label className="mt-3 block text-sm text-neutral-700">
            {t('ctRemoveTypeName', { name: removingCaretaker.name })}
            <input
              type="text"
              data-testid="remove-caretaker-name"
              value={removeConfirmText}
              onChange={(e) => setRemoveConfirmText(e.target.value)}
              autoComplete="off"
              placeholder={removingCaretaker.name}
              className="mt-1.5 w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm focus:border-red-300 focus:outline-none focus:ring-2 focus:ring-red-100"
            />
          </label>
        </ConfirmDialog>
      )}
    </div>
  )
}
