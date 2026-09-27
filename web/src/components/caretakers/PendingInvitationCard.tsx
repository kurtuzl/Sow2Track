import { Clock, Mail, RefreshCw, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate } from '../../lib/dates'
import type { Caretaker } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  busy: boolean
  /** The currently-selected farm's actual name (from `useFarm()`), not
   *  caretaker data — an invitation carries no farm name of its own. Empty
   *  until the farm context has loaded; the line is hidden rather than
   *  showing a hardcoded placeholder. */
  farmName: string
  onResend: () => void
  onCancel: () => void
}

/** Figma `Caretaker.tsx`'s Pending Invitations card. Issue 11 — Create
 *  Task/Assign Task were removed: a pending invitation is not an active
 *  caretaker and must not be assignable (the backend's
 *  `assertCaretakerInFarm`/`isCaretakerAssignable` now reject it too — this
 *  is UI parity with that rule, not the only enforcement of it). Only
 *  Resend/Cancel remain, matching Figma. */
export function PendingInvitationCard({
  caretaker,
  busy,
  farmName,
  onResend,
  onCancel,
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

      {farmName && (
        <div className="mb-1.5 text-xs text-neutral-400">
          {t('invitedToFarmLabel', { farmName })}
        </div>
      )}

      {caretaker.invitedAt && (
        <div className="mb-3 flex items-center gap-1.5 text-xs text-neutral-400">
          <Clock className="size-3.5" />
          {t('invitedLabel', { date: formatDate(caretaker.invitedAt) })}
        </div>
      )}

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
