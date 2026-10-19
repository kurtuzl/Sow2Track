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
    setSubmitting(true)
    try {
      await sendReset(email.trim())
      setSent(true)
      toast.success('Password reset email sent.')
      startCooldown()
    } catch (error) {
      toast.error(friendlyAuthError(error))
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
      toast.success('Reset email sent again.')
      startCooldown()
    } catch (error) {
      toast.error(friendlyAuthError(error))
    } finally {
      setResending(false)
    }
  }

  if (sent) {
    return (
      <AuthShell cardClassName="text-center">
        <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-emerald-100">
          <Mail className="size-7 text-emerald-600" />
        </div>
        <h1 className="mb-1.5 text-2xl font-bold tracking-tight text-neutral-900">Check Your Email</h1>
        <p className="mb-4 text-sm leading-relaxed text-neutral-500">
          If an account exists with that email, we&apos;ve sent a password reset link.
        </p>
        <p data-testid="reset-check-spam" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t('authCheckSpam')}
        </p>
        <Button fullWidth onClick={() => navigate('/login')}>
          Back to Sign In
        </Button>
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={cooldown > 0 || resending}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw className={`size-4 ${resending ? 'animate-spin' : ''}`} />
          {resending
            ? 'Sending...'
            : cooldown > 0
              ? `Resend available in ${cooldown}s`
              : 'Resend Reset Link'}
        </button>
        <LoginHelpBox />
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <div className="mb-4 text-center">
        <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-2xl bg-emerald-100">
          <Mail className="size-7 text-emerald-600" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t('authResetPassword')}</h1>
        <p className="mt-1 text-sm leading-relaxed text-neutral-500">
          Enter your email address and we&apos;ll send you a reset link.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <TextField
          label="Email Address"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <Button type="submit" loading={submitting} fullWidth>
          {t('authSendResetLink')}
        </Button>
      </form>

      <Link
        to="/login"
        className="mt-3 flex w-full items-center justify-center gap-2 text-sm text-neutral-600 transition-colors hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" />
        Back to Sign In
      </Link>

      <LoginHelpBox />
    </AuthShell>
  )
}
