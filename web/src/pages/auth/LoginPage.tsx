import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthShell } from '../../components/auth/AuthShell'
import { BrandMark } from '../../components/BrandMark'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'

interface LocationState {
  from?: { pathname: string }
}

export function LoginPage() {
  const { signIn } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as LocationState | null)?.from?.pathname ?? '/sows'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
      toast.success(t('welcomeBack'))
      navigate(from, { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <div className="mb-4 text-center">
        <BrandMark
          size={56}
          rounded="2xl"
          withWordmark={false}
          className="mx-auto mb-2"
        />
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t('authWelcomeBack')}</h1>
        <p className="mt-0.5 text-sm text-neutral-500">{t('authSignInSubtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <TextField
          label={t('authEmailOrUsername')}
          type="text"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@farm.com or username"
        />
        <TextField
          label={t('authPassword')}
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          labelAccessory={
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-emerald-600 transition-colors hover:text-emerald-700"
            >
              {t('authForgotPassword')}
            </Link>
          }
        />
        <Button type="submit" loading={submitting} fullWidth className="mt-1">
          {t('authSignIn')}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-neutral-500">
        {t('authNoAccount')}
        <Link
          to="/signup"
          className="font-semibold text-emerald-600 hover:text-emerald-700"
        >
          {t('authSignUp')}
        </Link>
      </p>
    </AuthShell>
  )
}
