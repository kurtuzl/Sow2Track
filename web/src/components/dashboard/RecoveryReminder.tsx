import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { getMyProfile } from '../../lib/api/users'
import { useLanguage } from '../../hooks/useLanguage'
import { AccountSettingsModal } from '../settings/AccountSettingsModal'

const LATER_KEY = 'sow2track.recoveryReminderLater'
const LATER_DAYS = 30

/** "Later" was tapped less than 30 days ago (this browser). */
function laterStillOn(): boolean {
  try {
    const at = Number(localStorage.getItem(LATER_KEY) ?? 0)
    return at > 0 && Date.now() - at < LATER_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

/** An Owner with no phone and no recovery email: if they ever lose their
 *  email, the Sow2Track team has no way to confirm it's them. A gentle
 *  reminder (still optional) — "Later" hides it for 30 days. */
export function RecoveryReminder() {
  const { t } = useLanguage()
  const [show, setShow] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (laterStillOn()) return
    let alive = true
    getMyProfile()
      .then(({ user }) => {
        if (alive && user.role === 'Owner' && !user.phone && !user.recoveryEmail) setShow(true)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [editing])

  if (!show) return null
  return (
    <>
      <div
        data-testid="recovery-reminder"
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"
      >
        <span className="grid size-9 flex-shrink-0 place-items-center rounded-xl bg-white text-amber-700">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-amber-900">{t('recoveryReminderTitle')}</p>
          <p className="text-amber-800">{t('recoveryReminderBody')}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          {t('recoveryReminderAdd')}
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.setItem(LATER_KEY, String(Date.now()))
            } catch {
              // Can't remember "Later" here — it just shows again next time.
            }
            setShow(false)
          }}
          className="rounded-xl px-2 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
        >
          {t('recoveryReminderLater')}
        </button>
      </div>
      {editing && (
        <AccountSettingsModal
          onClose={() => {
            setEditing(false)
            setShow(false)
          }}
        />
      )}
    </>
  )
}
