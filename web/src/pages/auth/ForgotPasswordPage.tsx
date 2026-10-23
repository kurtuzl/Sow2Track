import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Mail, RotateCcw } from 'lucide-react'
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
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  // Why no link was sent (not registered, a caretaker's, too many tries …).
  const [problem, setProblem] = useState<string | null>(null)
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current)
    }
  }, [])

  function startCooldown() {
    setCooldown(RESEND_COOLDOWN_SECONDS)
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
      setSent(true)
      toast.success(t('authResetSent'))
      startCooldown()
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
        subtitle={t('authResetSentTo', { email: email.trim() })}
        cardClassName="text-center"
      >
        <p data-testid="reset-check-spam" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t('authCheckSpam')}
        </p>
        <Button fullWidth onClick={() => navigate('/login')}>
          {t('authBackToLogin')}
        </Button>
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={cooldown > 0 || resending}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw className={`size-4 ${resending ? 'animate-spin' : ''}`} />
          {resending
            ? t('authSending')
            : cooldown > 0
              ? t('authResendIn', { seconds: cooldown })
              : t('authResendLink')}
        </button>
        <LoginHelpBox />
      </AuthShell>
    )
  }

  return (
    <AuthShell title={t('authResetPassword')} subtitle={t('authResetPasswordSubtitle')}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField
          label={t('emailLabel')}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setProblem(null)
          }}
          placeholder="you@farm.com"
          leadingIcon={<Mail />}
          error={problem ?? undefined}
        />
        <Button type="submit" loading={submitting} fullWidth>
          {t('authSendResetLink')}
        </Button>
      </form>

      <Link
        to="/login"
        className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('authBackToLogin')}
      </Link>

      <LoginHelpBox />
    </AuthShell>
  )
}
