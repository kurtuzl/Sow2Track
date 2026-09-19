import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '../../components/BrandMark'
import { LanguageToggle } from '../../components/auth/LanguageToggle'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'

export function SignUpPage() {
  const { signUp } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const passwordMismatch = confirm.length > 0 && confirm !== password

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (password.length < 6) {
      toast.error('Password should be at least 6 characters.')
      return
    }
    if (passwordMismatch) {
      toast.error('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await signUp({ displayName: displayName.trim(), email: email.trim(), password })
      toast.success('Account created. Welcome to Sow2Track!')
      navigate('/sows', { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col overflow-y-auto bg-gradient-to-b from-emerald-50 to-white">
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="flex items-center gap-1.5 text-neutral-600 transition-colors hover:text-neutral-900"
        >
          <ArrowLeft className="size-5" />
          <span className="text-sm font-medium">Back</span>
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-center px-6 py-8">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-4 flex justify-center">
            <LanguageToggle />
          </div>
          <div className="mb-8 text-center">
            <BrandMark
              size={96}
              rounded="2xl"
              withWordmark={false}
              className="mx-auto mb-4"
            />
            <h1 className="text-2xl font-bold text-neutral-900">{t('authCreateAccount')}</h1>
            <p className="mt-2 text-neutral-600">Start tracking with Sow2Track</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <TextField
              label="Full Name"
              name="name"
              autoComplete="name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="John Doe"
            />
            <TextField
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@farm.com"
            />
            <TextField
              label={t('authPassword')}
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
            <TextField
              label="Confirm Password"
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={passwordMismatch ? 'Passwords do not match.' : undefined}
              placeholder="••••••••"
            />
            <Button type="submit" loading={submitting} fullWidth>
              {t('authCreateAccount')}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-neutral-600">
            {t('authAlreadyHaveAccount')}
            <Link to="/login" className="font-medium text-emerald-600 hover:text-emerald-700">
              {t('authSignIn')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
