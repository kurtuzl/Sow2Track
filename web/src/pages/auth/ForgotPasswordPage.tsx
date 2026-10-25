import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Mail, MailCheck, RotateCcw } from 'lucide-react'
import { AuthShell } from '../../components/auth/AuthShell'
import { LoginHelpBox } from '../../components/auth/LoginHelpBox'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { isEmail } from '../../lib/authValidation'
import { checkResetEmail } from '../../lib/api/auth'
import { ApiError } from '../../lib/api/client'
import { SUPPORT_EMAIL } from '../../lib/support'

// Short cooldown after a (re)send so the resend action can't be spammed —
// same concept and duration as Mobile's forgot_password_screen.dart.
const RESEND_COOLDOWN_SECONDS = 30

export function ForgotPasswordPage() {
  const { sendReset } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  // "Check your email" is its own step (so the cards slide to it, like the
  // mockup): the address it went to comes along with it.
  const sentTo = (useLocation().state as { sentTo?: string } | null)?.sentTo
  const sent = !!sentTo
  const [email, setEmail] = useState(sentTo ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(sentTo ? RESEND_COOLDOWN_SECONDS : 0)
  // Why no link was sent (not registered, a caretaker's, too many tries …).
  const [problem, setProblem] = useState<string | null>(null)
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function startCooldown() {
    setCooldown(RESEND_COOLDOWN_SECONDS)
    countDown()
  }

  function countDown() {
    if (cooldownRef.current) clearInterval(cooldownRef.current)
    cooldownRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  // Arriving at "Check your email": the resend wait starts counting.
  useEffect(() => {
    if (sentTo) countDown()
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current)
    }
    // Only when this step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setProblem(null)
    if (!isEmail(email)) {
      setProblem(t('aeInvalidEmail'))
      return
    }
    setSubmitting(true)
    try {
      // Only a registered Owner's email gets a link here (the website is the
      // Owner's; caretakers reset in the Android app).
      const { status } = await checkResetEmail(email.trim())
      if (status !== 'ok') {
        setProblem(
          t(status === 'not-registered' ? 'rcNotRegistered' : status === 'caretaker' ? 'rcCaretakerWeb' : 'aeDisabled', {
            email: SUPPORT_EMAIL,
          }),
        )
        return
      }
      await sendReset(email.trim())
      toast.success(t('authResetSent'))
      navigate('/forgot-password', { state: { sentTo: email.trim() } })
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) setProblem(t('rcTooMany'))
      else toast.error(friendlyAuthError(error, t))
    } finally {
      setSubmitting(false)
    }
  }

  // Reuses the exact same Firebase password-reset call as the initial
  // send — no new auth mechanism, just calling it again for the same email.
  async function handleResend() {
    if (cooldown > 0 || resending) return
    setResending(true)
    try {
      await sendReset(email.trim())
      toast.success(t('authResetSentAgain'))
      startCooldown()
    } catch (error) {
      toast.error(friendlyAuthError(error, t))
    } finally {
      setResending(false)
    }
  }

  if (sent) {
    return (
      <AuthShell
        title={t('authCheckEmailTitle')}
        subtitle={t('authResetSentShort')}
        cardClassName="text-center"
        back={{ label: t('authSignIn'), to: '/login' }}
        showLogo={false}
        icon={<MailCheck aria-hidden="true" />}
        showAboutNav={false}
      >
        {/* Where it went, what to do, then Back to Sign in; resend is a quiet link. */}
        <span className="mb-0.5 mt-2 inline-block max-w-full truncate rounded-full bg-emerald-50 px-3 py-1.5 text-[12.5px] font-semibold text-emerald-700">
          {email.trim()}
        </span>
        <p data-testid="reset-check-spam" className="mt-2 text-[12px] leading-normal text-neutral-600">
          {t('authResetSentBody')}
        </p>
        <Button fullWidth className="mt-3.5 h-[42px] !py-0" onClick={() => navigate('/login')}>
          {t('authBackToLogin')}
        </Button>
        <p className="mt-3 text-[12px] text-neutral-500">
          {cooldown > 0 ? (
            t('authResendLinkIn', { time: `0:${String(cooldown).padStart(2, '0')}` })
          ) : (
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resending}
              className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 font-semibold text-emerald-700 transition-colors hover:text-emerald-800 disabled:opacity-60"
            >
              <RotateCcw className={`size-3.5 ${resending ? 'animate-spin' : ''}`} aria-hidden="true" />
              {resending ? t('authSending') : t('authResendLink')}
            </button>
          )}
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={t('authResetPassword')}
      subtitle={t('authResetPasswordSubtitle')}
      back={{ label: t('authSignIn'), to: '/login' }}
      showLogo={false}
      icon={<Mail aria-hidden="true" />}
    >
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <TextField
          label={t('emailLabel')}
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setProblem(null)
          }}
          placeholder="you@farm.com"
          leadingIcon={<Mail />}
          valid={isEmail(email)}
          error={problem ?? undefined}
        />
        <Button type="submit" loading={submitting} spinnerOnly fullWidth className="h-[42px] !py-0">
          {t('authSendResetLink')}
        </Button>
      </form>

      <LoginHelpBox />
    </AuthShell>
  )
}
