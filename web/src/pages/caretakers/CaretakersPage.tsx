import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Trash2, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { InviteCaretakerModal } from '../../components/caretakers/InviteCaretakerModal'
import { CreateCaretakerTaskModal } from '../../components/caretakers/CreateCaretakerTaskModal'
import { AssignTaskModal } from '../../components/caretakers/AssignTaskModal'
import { AssignSowsModal } from '../../components/caretakers/AssignSowsModal'
import { PendingInvitationCard } from '../../components/caretakers/PendingInvitationCard'
import { RecentActivityCard } from '../../components/caretakers/RecentActivityCard'
import { LeaveRequestCard } from '../../components/caretakers/LeaveRequestCard'
import { LeaveRequestReviewModal } from '../../components/caretakers/LeaveRequestReviewModal'
import { TeamMemberCard } from '../../components/caretakers/TeamMemberCard'
import { CaretakerDetailModal } from '../../components/caretakers/CaretakerDetailModal'
import { caretakerApi } from '../../lib/api/caretakers'
import { sowApi } from '../../lib/api/sows'
import { taskApi } from '../../lib/api/tasks'
import { notificationApi } from '../../lib/api/notifications'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import { breedingApi } from '../../lib/api/breedings'
import { useAuth } from '../../hooks/useAuth'
import { useFarm } from '../../hooks/useFarm'
import { useLanguage } from '../../hooks/useLanguage'
import { getManilaToday } from '../../lib/dates'
import type { AppNotification, Breeding, Caretaker, HealthAssessment, Sow, Task } from '../../lib/types'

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
  const [sows, setSows] = useState<Sow[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [healthAssessments, setHealthAssessments] = useState<HealthAssessment[]>([])
  // Each assigned sow's group (Awaiting Check, After Farrowing…) — extra.
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showInvite, setShowInvite] = useState(false)
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [taskModalFor, setTaskModalFor] = useState<Caretaker | null>(null)
  const [assignModalFor, setAssignModalFor] = useState<Caretaker | null>(null)
  const [assignSowsModalFor, setAssignSowsModalFor] = useState<Caretaker | null>(null)
  const [reviewingLeaveFor, setReviewingLeaveFor] = useState<Caretaker | null>(null)
  const [detailFor, setDetailFor] = useState<Caretaker | null>(null)
  // Set only by the Team Member card's Overdue Tasks stat, so the modal
  // knows to auto-scroll — the regular "View Full Details" path leaves this
  // false, same as the existing `?caretakerId=` deep link from the
  // Dashboard.
  const [scrollToOverdueOnOpen, setScrollToOverdueOnOpen] = useState(false)
  // Set only by a task notification forwarded here (`?taskId=`) — the modal
  // scrolls to and highlights that task.
  const [focusTaskIdOnOpen, setFocusTaskIdOnOpen] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [caretakerList, sowList, taskList, notificationRes, assessmentList, breedingList] =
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
        ])
      setCaretakers(caretakerList)
      setSows(sowList)
      setTasks(taskList)
      setNotifications(notificationRes.notifications)
      setHealthAssessments(assessmentList)
      setBreedings(breedingList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('couldNotLoadCaretakers'))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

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
        setDetailFor(target)
      }
    } else {
      setScrollToOverdueOnOpen(false)
      setFocusTaskIdOnOpen(taskId)
      setDetailFor(target)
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
  }, [searchParams, setSearchParams, caretakers, status, t])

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

  function assignedSowCount(caretaker: Caretaker): number {
    return sows.filter((s) => !s.archived && s.assignedTo === caretaker.id).length
  }

  function activeTaskCount(caretaker: Caretaker): number {
    return tasks.filter((tsk) => tsk.assignedTo === caretaker.id && !tsk.completed).length
  }

  function completedTaskCount(caretaker: Caretaker): number {
    return tasks.filter((tsk) => tsk.assignedTo === caretaker.id && tsk.completed).length
  }

  // Same "overdue" definition as CaretakerDetailModal's own `isOverdue`, so
  // the count shown here always matches what the modal shows once opened.
  function overdueTaskCount(caretaker: Caretaker): number {
    const today = getManilaToday()
    return tasks.filter((tsk) => {
      if (tsk.assignedTo !== caretaker.id || tsk.completed) return false
      return new Date(`${tsk.dueDate}T00:00:00`) < today
    }).length
  }

  function handleInvited(caretaker: Caretaker) {
    setCaretakers((prev) => [caretaker, ...prev])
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

  function handleSowsAssigned(updated: Sow[]) {
    setSows((prev) => {
      const byId = new Map(updated.map((s) => [s.id, s]))
      return prev.map((s) => byId.get(s.id) ?? s)
    })
  }

  function handleTaskCreated(task: Task) {
    setTasks((prev) => [task, ...prev])
  }

  function handleTasksAssigned(updated: Task[]) {
    setTasks((prev) => {
      const byId = new Map(updated.map((tsk) => [tsk.id, tsk]))
      return prev.map((tsk) => byId.get(tsk.id) ?? tsk)
    })
  }

  function handleTaskChanged(updated: Task) {
    setTasks((prev) => prev.map((tsk) => (tsk.id === updated.id ? updated : tsk)))
  }

  function handleTaskDeleted(id: string) {
    setTasks((prev) => prev.filter((tsk) => tsk.id !== id))
  }

  async function handleRemove() {
    if (!removingId) return
    const id = removingId
    setBusyId(id)
    try {
      await caretakerApi.remove(id)
      setCaretakers((prev) => prev.filter((c) => c.id !== id))
      if (detailFor?.id === id) setDetailFor(null)
      toast.success(t('caretakerRemovedMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotRemoveCaretaker'))
    } finally {
      setBusyId(null)
      setRemovingId(null)
    }
  }

  function handleLeaveApproved(id: string) {
    setCaretakers((prev) => prev.filter((c) => c.id !== id))
    setReviewingLeaveFor(null)
    if (detailFor?.id === id) setDetailFor(null)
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
          <Button size="sm" onClick={() => setShowInvite(true)}>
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
                    <div className="space-y-3">
                      {pending.map((caretaker) => (
                        <PendingInvitationCard
                          key={caretaker.id}
                          caretaker={caretaker}
                          busy={busyId === caretaker.id}
                          farmName={currentFarm?.name ?? ''}
                          onResend={() => void handleResend(caretaker)}
                          onCancel={() => setCancelingId(caretaker.id)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {leaveRequests.length > 0 && (
                  <section>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      {t('leaveRequestsTitle')}
                    </h3>
                    <div className="space-y-3">
                      {leaveRequests.map((caretaker) => (
                        <LeaveRequestCard
                          key={caretaker.id}
                          caretaker={caretaker}
                          assignedSowCount={assignedSowCount(caretaker)}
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
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(360px,480px))]">
                  {active.map((caretaker) => (
                    <TeamMemberCard
                      key={caretaker.id}
                      caretaker={caretaker}
                      assignedSows={sows.filter(
                        (s) => !s.archived && s.assignedTo === caretaker.id,
                      )}
                      breedings={breedings}
                      activeTaskCount={activeTaskCount(caretaker)}
                      overdueTaskCount={overdueTaskCount(caretaker)}
                      completedTaskCount={completedTaskCount(caretaker)}
                      busy={busyId === caretaker.id}
                      onAssignSows={() => setAssignSowsModalFor(caretaker)}
                      onRemove={() => setRemovingId(caretaker.id)}
                      onAssignTask={() => setAssignModalFor(caretaker)}
                      onCreateTask={() => setTaskModalFor(caretaker)}
                      onReviewLeaveRequest={() => setReviewingLeaveFor(caretaker)}
                      onViewDetails={() => {
                        setScrollToOverdueOnOpen(false)
                        setDetailFor(caretaker)
                      }}
                      onViewOverdueTasks={() => {
                        setScrollToOverdueOnOpen(true)
                        setDetailFor(caretaker)
                      }}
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

      {/* Declared before taskModalFor/assignModalFor/assignSowsModalFor below: all
          share the same Modal z-index, so a modal opened FROM this detail view
          (Assign Task / New Task / Assign Sow) must come later in the DOM to
          stack above it, rather than behind it. */}
      {detailFor && (
        <CaretakerDetailModal
          caretaker={detailFor}
          sows={sows}
          breedings={breedings}
          tasks={tasks}
          onClose={() => {
            setDetailFor(null)
            setFocusTaskIdOnOpen(null)
          }}
          onTaskChanged={handleTaskChanged}
          onTaskDeleted={handleTaskDeleted}
          onAssignSows={() => setAssignSowsModalFor(detailFor)}
          onAssignTask={() => setAssignModalFor(detailFor)}
          onCreateTask={() => setTaskModalFor(detailFor)}
          onRemove={() => setRemovingId(detailFor.id)}
          onCaretakerUpdated={(updated) => {
            setCaretakers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
            setDetailFor(updated)
          }}
          initialScrollToOverdue={scrollToOverdueOnOpen}
          initialFocusTaskId={focusTaskIdOnOpen}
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
          }}
        />
      )}

      {assignSowsModalFor && (
        <AssignSowsModal
          caretaker={assignSowsModalFor}
          sows={sows}
          caretakers={caretakers}
          onClose={() => setAssignSowsModalFor(null)}
          onAssigned={handleSowsAssigned}
        />
      )}

      {reviewingLeaveFor && (
        <LeaveRequestReviewModal
          caretaker={reviewingLeaveFor}
          assignedSowCount={assignedSowCount(reviewingLeaveFor)}
          activeTaskCount={activeTaskCount(reviewingLeaveFor)}
          onClose={() => setReviewingLeaveFor(null)}
          onApproved={handleLeaveApproved}
          onDeclined={handleLeaveDeclined}
        />
      )}

      {cancelingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('cancelInvitationTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('cancelInvitationBody')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setCancelingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleCancelInvite()}
                disabled={busyId === cancelingId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {removingId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="size-5 text-red-600" />
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-neutral-900">
                  {t('removeCaretakerTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-500">
                  {t('removeCaretakerBody')}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setRemovingId(null)}
                className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleRemove()}
                disabled={busyId === removingId}
                className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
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
