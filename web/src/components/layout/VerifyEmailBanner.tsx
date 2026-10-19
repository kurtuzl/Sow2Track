import { useEffect, useState } from 'react'
import { Check, Mail, MailCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import { Button } from '../ui/Button'

// ✕ hides the bar until tomorrow (this browser only; Settings → Account
// Settings always has the same buttons).
const HIDDEN_KEY = 'verifyEmailHiddenOn'
function hiddenToday(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === getTodayString()
  } catch {
    return false
  }
}

/** "Send link again" / "I've verified" — shared by the bar and Settings. */
function useVerifyActions() {
  const { t } = useLanguage()
  const { sendVerification, checkVerified } = useAuth()
  const [busy, setBusy] = useState(false)

  async function resend() {
    setBusy(true)
    try {
      await sendVerification()
      toast.success(t('verifyEmailSent'))
    } catch {
      toast.error(t('verifyEmailTooSoon'))
    } finally {
      setBusy(false)
    }
  }

  async function done() {
    setBusy(true)
    try {
      if (await checkVerified()) toast.success(t('verifyEmailThanks'))
      else toast.info(t('verifyEmailNotYet'))
    } finally {
      setBusy(false)
    }
  }

  return { busy, resend, done }
}

/** "Please verify your email" — until it's done, or hidden for today. A
 *  reminder, never a block: a verified email is what "Forgot password"
 *  relies on. Same as Mobile's `VerifyEmailGate`. */
export function VerifyEmailBanner() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { busy, resend, done } = useVerifyActions()
  const [hidden, setHidden] = useState(hiddenToday)
  const { checkVerified } = useAuth()
  const unverified = Boolean(user && !user.emailVerified)

  // Back from the email tab (where the link was opened): check again quietly
  // — verified, the bar and Settings' box go away by themselves (also when
  // the bar is hidden for today).
  useEffect(() => {
    if (!unverified) return
    const recheck = () => {
      if (document.visibilityState === 'visible') void checkVerified().catch(() => {})
    }
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)
    return () => {
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [unverified, checkVerified])

  if (!user || user.emailVerified || hidden) return null

  function hide() {
    setHidden(true)
    try {
      window.localStorage.setItem(HIDDEN_KEY, getTodayString())
    } catch {
      // Not remembered — it just shows again next time.
    }
  }

  return (
    <div
      data-testid="verify-email-banner"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-sm text-amber-900"
    >
      <MailCheck className="size-4 flex-shrink-0 text-amber-700" aria-hidden="true" />
      <p className="min-w-0 flex-1">{t('verifyEmailBanner', { email: user.email ?? '' })}</p>
      <button
        type="button"
        onClick={() => void resend()}
        disabled={busy}
        className="font-semibold text-amber-800 hover:underline disabled:opacity-50"
      >
        {t('verifyEmailResend')}
      </button>
      <button
        type="button"
        data-testid="verify-email-done"
        onClick={() => void done()}
        disabled={busy}
        className="rounded-lg border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
      >
        {t('verifyEmailDone')}
      </button>
      <button
        type="button"
        data-testid="verify-email-hide"
        onClick={hide}
        aria-label={t('verifyEmailHideToday')}
        title={t('verifyEmailHideToday')}
        className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

/** Settings → Account Settings, under the email: a soft box until verified —
 *  what's wrong, why it matters, and the bar's two buttons (always here,
 *  even when the bar is hidden). Nothing once verified (`EmailVerifiedTag`
 *  sits by the label instead). */
export function EmailVerificationStatus() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { busy, resend, done } = useVerifyActions()
  if (!user || user.emailVerified) return null

  return (
    <div data-testid="email-verification-status" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-start gap-2.5">
        <Mail className="mt-0.5 size-[18px] flex-shrink-0 text-amber-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">{t('emailNotVerifiedStatus')}</p>
          <p className="mt-0.5 text-sm text-amber-800">{t('verifyEmailWhy')}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void resend()} disabled={busy}>
          {t('verifyEmailResend')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void done()}
          disabled={busy}
          className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
        >
          {t('verifyEmailDone')}
        </Button>
      </div>
    </div>
  )
}

/** "✓ Verified" next to the Email label, once verified. */
export function EmailVerifiedTag() {
  const { t } = useLanguage()
  const { user } = useAuth()
  if (!user?.emailVerified) return null
  return (
    <span
      data-testid="email-verified-tag"
      className="ml-2 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"
    >
      <Check className="size-3" aria-hidden="true" />
      {t('emailVerifiedStatus')}
    </span>
  )
}
