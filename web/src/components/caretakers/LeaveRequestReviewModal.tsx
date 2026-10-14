import { useState } from 'react'
import { AlertCircle, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { caretakerApi } from '../../lib/api/caretakers'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker } from '../../lib/types'

type Step = 'review' | 'confirm_approve' | 'confirm_decline'

interface Props {
  caretaker: Caretaker
  assignedSowCount: number
  activeTaskCount: number
  onClose: () => void
  /** Approving removes the whole relationship (reuses `caretakerApi.remove`,
   *  the same as the Team Members "Remove" action) — the caller removes the
   *  caretaker from local state. */
  onApproved: (id: string) => void
  onDeclined: (updated: Caretaker) => void
}

/** Figma `Caretaker.tsx`'s Leave Request review modal — a 3-step flow
 *  (review → confirm_approve / confirm_decline) so Approve/Decline are never
 *  one accidental tap away. Approve reuses the existing `DELETE
 *  /api/caretakers/:id`; Decline calls the existing `POST
 *  /api/caretakers/:id/leave/decline` — no new backend behavior. The two
 *  confirm steps are small stand-alone dialogs (matching this page's own
 *  cancel/remove confirm dialogs) rather than the shared `Modal`, since
 *  Figma shows them without a header/close button. */
export function LeaveRequestReviewModal({
  caretaker,
  assignedSowCount,
  activeTaskCount,
  onClose,
  onApproved,
  onDeclined,
}: Props) {
  const { t } = useLanguage()
  const [step, setStep] = useState<Step>('review')
  const [submitting, setSubmitting] = useState(false)
  const hasRisk = assignedSowCount > 0 || activeTaskCount > 0

  async function handleApprove() {
    setSubmitting(true)
    try {
      await caretakerApi.remove(caretaker.id)
      toast.success(t('leaveRequestApprovedMessage'))
      onApproved(caretaker.id)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotApproveLeaveRequest'))
      setSubmitting(false)
    }
  }

  async function handleDecline() {
    setSubmitting(true)
    try {
      const updated = await caretakerApi.declineLeaveRequest(caretaker.id)
      toast.success(t('leaveRequestDeclinedMessage'))
      onDeclined(updated)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotDeclineLeaveRequest'))
      setSubmitting(false)
    }
  }

  if (step === 'confirm_approve') {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
          <div className="mb-5 flex items-start gap-3">
            <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100">
              <Check className="size-5 text-emerald-600" />
            </div>
            <div>
              <h3 className="mb-1 font-semibold text-neutral-900">
                {t('confirmApproveLeaveTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-neutral-500">
                {t('confirmApproveLeaveBody', { name: caretaker.name })}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep('review')}
              disabled={submitting}
              className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleApprove()}
              disabled={submitting}
              className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('approveButton')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'confirm_decline') {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
          <div className="mb-5 flex items-start gap-3">
            <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
              <X className="size-5 text-red-600" />
            </div>
            <div>
              <h3 className="mb-1 font-semibold text-neutral-900">
                {t('confirmDeclineLeaveTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-neutral-500">
                {t('confirmDeclineLeaveBody')}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep('review')}
              disabled={submitting}
              className="flex-1 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleDecline()}
              disabled={submitting}
              className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('declineButton')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Modal open onClose={onClose} title={t('leaveRequestModalTitle')}>
      <div className="space-y-5 p-6">
        <div className="flex items-center gap-3">
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-100">
            <span className="text-xl font-bold text-emerald-700">
              {caretaker.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <h3 className="text-lg font-bold text-neutral-900">{caretaker.name}</h3>
            <p className="text-sm text-neutral-500">{t('leaveRequestRoleLabel')}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div
            className={`rounded-2xl p-4 ${assignedSowCount > 0 ? 'border border-red-200 bg-red-50' : 'bg-neutral-50'}`}
          >
            <div
              className={`text-2xl font-bold ${assignedSowCount > 0 ? 'text-red-700' : 'text-neutral-900'}`}
            >
              {assignedSowCount}
            </div>
            <div
              className={`mt-1 text-sm ${assignedSowCount > 0 ? 'font-semibold text-red-600' : 'text-neutral-600'}`}
            >
              {t('assignedSowsLabel')}
            </div>
          </div>
          <div
            className={`rounded-2xl p-4 ${activeTaskCount > 0 ? 'border border-red-200 bg-red-50' : 'bg-neutral-50'}`}
          >
            <div
              className={`text-2xl font-bold ${activeTaskCount > 0 ? 'text-red-700' : 'text-neutral-900'}`}
            >
              {activeTaskCount}
            </div>
            <div
              className={`mt-1 text-sm ${activeTaskCount > 0 ? 'font-semibold text-red-600' : 'text-neutral-600'}`}
            >
              {t('activeTasksLabel')}
            </div>
          </div>
        </div>

        {hasRisk && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4">
            <AlertCircle className="mt-0.5 size-4 flex-shrink-0 text-red-600" />
            <p className="text-xs leading-relaxed text-red-800">
              <span className="font-semibold">{t('warningLabel')}</span>{' '}
              {t('leaveRequestAssignmentsWarning', {
                name: caretaker.name,
                sows: assignedSowCount,
                tasks: activeTaskCount,
              })}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs leading-relaxed text-amber-800">
            {t('leaveRequestApproveNotice', { name: caretaker.name })}
          </p>
        </div>

        <ModalFooter>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep('confirm_decline')}
              className="flex-1 rounded-2xl border border-neutral-300 py-3.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('declineButton')}
            </button>
            <button
              type="button"
              onClick={() => setStep('confirm_approve')}
              className="flex-1 rounded-2xl bg-emerald-600 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              {t('approveButton')}
            </button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
