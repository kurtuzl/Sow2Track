import { Clock, Mail, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate } from '../../lib/dates'
import type { Caretaker } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  busy: boolean
  onResend: () => void
  onCancel: () => void
  onCreateTask: () => void
  onAssignTask: () => void
}

/** Figma `Caretaker.tsx`'s Pending Invitations card. Resend/Cancel match
 *  Figma exactly; Create Task/Assign Task are kept from the pre-redesign
 *  page (not in Figma's pending card, but existing working functionality —
 *  `Task.assignedTo` isn't gated to active caretakers, see `Caretaker` doc
 *  comment — so removing them would be a functional regression, not a UI
 *  fix). */
export function PendingInvitationCard({
  caretaker,
  busy,
  onResend,
  onCancel,
  onCreateTask,
  onAssignTask,
}: Props) {
  const { t } = useLanguage()

  return (
    <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-3">
        <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100">
          <Mail className="size-5 text-amber-600" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-neutral-900">{caretaker.email}</h3>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-amber-400" />
            <span className="text-xs font-medium text-amber-700">{t('invitationPendingLabel')}</span>
          </div>
        </div>
      </div>

      {caretaker.invitedAt && (
        <div className="mb-3 flex items-center gap-1.5 text-xs text-neutral-400">
          <Clock className="size-3.5" />
          {t('invitedLabel', { date: formatDate(caretaker.invitedAt) })}
        </div>
      )}

      <div className="mb-2 flex gap-2">
        <button
          type="button"
          onClick={onCreateTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="size-3.5" />
          {t('createTask')}
        </button>
        <button
          type="button"
          onClick={onAssignTask}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ShieldCheck className="size-3.5" />
          {t('assignTask')}
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onResend}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className="size-3.5" />
          {t('resendInvitation')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <X className="size-3.5" />
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}
