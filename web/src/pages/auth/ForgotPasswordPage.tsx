import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Mail } from 'lucide-react'
import { AuthShell } from '../../components/auth/AuthShell'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'

export function ForgotPasswordPage() {
  const { sendReset } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await sendReset(email.trim())
      setSent(true)
      toast.success('Password reset email sent.')
    } catch (error) {
      toast.error(friendlyAuthError(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <AuthShell cardClassName="text-center">
        <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full bg-emerald-100">
          <Mail className="size-8 text-emerald-600" />
        </div>
        <h1 className="mb-3 text-2xl font-bold text-neutral-900">Check Your Email</h1>
        <p className="mb-8 text-sm leading-relaxed text-neutral-500">
          If an account exists with that email, we&apos;ve sent a password reset link.
        </p>
        <Button fullWidth onClick={() => navigate('/login')}>
          Back to Sign In
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <div className="mb-8 text-center">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl bg-emerald-100">
          <Mail className="size-7 text-emerald-600" />
        </div>
        <h1 className="text-2xl font-bold text-neutral-900">{t('authResetPassword')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500">
          Enter your email address and we&apos;ll send you a reset link.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
        className="mt-4 flex w-full items-center justify-center gap-2 text-sm text-neutral-600 transition-colors hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" />
        Back to Sign In
      </Link>
    </AuthShell>
  )
}
