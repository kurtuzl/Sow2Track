import { useCallback, useEffect, useMemo, useState } from 'react'
import { Mail, PiggyBank, Plus, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { InviteCaretakerModal } from '../../components/caretakers/InviteCaretakerModal'
import { CreateCaretakerTaskModal } from '../../components/caretakers/CreateCaretakerTaskModal'
import { AssignTaskModal } from '../../components/caretakers/AssignTaskModal'
import { AssignSowsModal } from '../../components/caretakers/AssignSowsModal'
import { caretakerApi } from '../../lib/api/caretakers'
import { sowApi } from '../../lib/api/sows'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker, Sow } from '../../lib/types'

/**
 * Owner-side Caretaker management (Figma `CaretakerManagement` screen, Owner
 * half only). The Caretaker-side experience — caretaker dashboards, leave
 * requests, etc. — is a separate, later phase and has no route or UI here.
 *
 * Sow assignment (`Sow.assignedTo`, Phase 3) and task assignment
 * (`Task.assignedTo`) are both handled here — see `AssignSowsModal` /
 * `CreateCaretakerTaskModal` / `AssignTaskModal`. Unlike task assignment, sow
 * assignment is only offered on *active* caretakers (the backend rejects a
 * pending/declined caretaker), since accepting an invitation is real now.
 */
export function CaretakersPage() {
  const { t } = useLanguage()
  const [caretakers, setCaretakers] = useState<Caretaker[]>([])
  const [sows, setSows] = useState<Sow[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [showInvite, setShowInvite] = useState(false)
  const [resendingId, setResendingId] = useState<string | null>(null)
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [taskModalFor, setTaskModalFor] = useState<Caretaker | null>(null)
  const [assignModalFor, setAssignModalFor] = useState<Caretaker | null>(null)
  const [assignSowsModalFor, setAssignSowsModalFor] = useState<Caretaker | null>(null)

  const loadData = useCallback(async () => {
    try {
      const [caretakerList, sowList] = await Promise.all([caretakerApi.list(), sowApi.list()])
      setCaretakers(caretakerList)
      setSows(sowList)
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

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const pending = useMemo(() => caretakers.filter((c) => c.status === 'pending'), [caretakers])
  const active = useMemo(() => caretakers.filter((c) => c.status === 'active'), [caretakers])

  function handleInvited(caretaker: Caretaker) {
    setCaretakers((prev) => [caretaker, ...prev])
  }

  async function handleResend(id: string) {
    setResendingId(id)
    try {
      const updated = await caretakerApi.resend(id)
      setCaretakers((prev) => prev.map((c) => (c.id === id ? updated : c)))
      toast.success(t('invitationResentMessage'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotResendInvitation'))
    } finally {
      setResendingId(null)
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

  async function handleToggleFarrowingAccess(caretaker: Caretaker) {
    setBusyId(caretaker.id)
    try {
      const updated = await caretakerApi.updateFarrowingAccess(
        caretaker.id,
        !caretaker.farrowingAccess,
      )
      setCaretakers((prev) => prev.map((c) => (c.id === caretaker.id ? updated : c)))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateFarrowingAccess'))
    } finally {
      setBusyId(null)
    }
  }

  function handleSowsAssigned(updated: Sow[]) {
    setSows((prev) => {
      const byId = new Map(updated.map((s) => [s.id, s]))
      return prev.map((s) => byId.get(s.id) ?? s)
    })
  }

  function assignedSowCount(caretaker: Caretaker): number {
    return sows.filter((s) => !s.archived && s.assignedTo === caretaker.id).length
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
    }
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
            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t('pendingInvitationsTitle')}
              </h2>
              {pending.length === 0 ? (
                <div className="rounded-2xl border border-neutral-100 bg-white p-6 text-center text-sm text-neutral-400 shadow-sm">
                  {t('noPendingInvitations')}
                </div>
              ) : (
                <div className="rounded-2xl border border-neutral-100 bg-white shadow-sm">
                  {pending.map((caretaker, idx) => (
                    <div
                      key={caretaker.id}
                      className={`flex flex-wrap items-center gap-3 p-4 ${
                        idx !== pending.length - 1 ? 'border-b border-neutral-100' : ''
                      }`}
                    >
                      <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-50">
                        <Mail className="size-5 text-amber-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-medium text-neutral-900">
                            {caretaker.email}
                          </span>
                          <span className="flex-shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            {t('pendingStatusLabel')}
                          </span>
                        </div>
                        {caretaker.invitedAt && (
                          <div className="mt-0.5 text-xs text-neutral-500">
                            {t('invitedLabel', { date: formatDate(caretaker.invitedAt) })}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTaskModalFor(caretaker)}
                          className="flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                        >
                          <Plus className="size-3.5" />
                          {t('createTask')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignModalFor(caretaker)}
                          className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                        >
                          <ShieldCheck className="size-3.5" />
                          {t('assignTask')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResend(caretaker.id)}
                          disabled={resendingId === caretaker.id}
                          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {t('resendInvitation')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelingId(caretaker.id)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t('teamMembersTitle')}
              </h2>
              {active.length === 0 ? (
                <div className="rounded-2xl border border-neutral-100 bg-white p-6 text-center text-sm text-neutral-400 shadow-sm">
                  {t('noActiveCaretakers')}
                </div>
              ) : (
                <div className="rounded-2xl border border-neutral-100 bg-white shadow-sm">
                  {active.map((caretaker, idx) => (
                    <div
                      key={caretaker.id}
                      className={`flex flex-wrap items-center gap-3 p-4 ${
                        idx !== active.length - 1 ? 'border-b border-neutral-100' : ''
                      }`}
                    >
                      <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
                        <Users className="size-5 text-emerald-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-medium text-neutral-900">
                            {caretaker.email}
                          </span>
                          <span className="flex-shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            {t('activeStatusLabel')}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleFarrowingAccess(caretaker)}
                            disabled={busyId === caretaker.id}
                            role="switch"
                            aria-checked={caretaker.farrowingAccess}
                            className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                              caretaker.farrowingAccess ? 'bg-emerald-600' : 'bg-neutral-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                                caretaker.farrowingAccess ? 'translate-x-4' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span className="text-xs text-neutral-500">
                            {t('farrowingAccessLabel')}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-neutral-500">
                          {t('assignedSowsCount', { n: assignedSowCount(caretaker) })}
                        </div>
                      </div>
                      <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTaskModalFor(caretaker)}
                          className="flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                        >
                          <Plus className="size-3.5" />
                          {t('createTask')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignModalFor(caretaker)}
                          className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                        >
                          <ShieldCheck className="size-3.5" />
                          {t('assignTask')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignSowsModalFor(caretaker)}
                          className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                        >
                          <PiggyBank className="size-3.5" />
                          {t('assignSows')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemovingId(caretaker.id)}
                          title={t('delete')}
                          className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {showInvite && (
        <InviteCaretakerModal onClose={() => setShowInvite(false)} onInvited={handleInvited} />
      )}

      {taskModalFor && (
        <CreateCaretakerTaskModal
          caretaker={taskModalFor}
          sows={sows}
          onClose={() => setTaskModalFor(null)}
          onCreated={() => setTaskModalFor(null)}
        />
      )}

      {assignModalFor && (
        <AssignTaskModal
          caretaker={assignModalFor}
          onClose={() => setAssignModalFor(null)}
          onAssigned={() => setAssignModalFor(null)}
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
