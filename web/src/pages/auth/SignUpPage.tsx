import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthShell } from '../../components/auth/AuthShell'
import { BrandMark } from '../../components/BrandMark'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { isPhoneNumber } from '../../lib/support'

export function SignUpPage() {
  const { signUp } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const passwordMismatch = confirm.length > 0 && confirm !== password
  const phoneInvalid = phone.trim() !== '' && !isPhoneNumber(phone)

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
    if (phoneInvalid) {
      toast.error(t('phoneInvalid'))
      return
    }

    setSubmitting(true)
    try {
      await signUp({ displayName: displayName.trim(), email: email.trim(), password, phone: phone.trim() })
      toast.success('Account created. Welcome to Sow2Track!')
      navigate('/dashboard', { replace: true })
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
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t('authCreateAccount')}</h1>
        <p className="mt-0.5 text-sm text-neutral-500">Start tracking with Sow2Track</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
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
          label={t('phoneOptionalLabel')}
          type="tel"
          name="phone"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0917 123 4567"
          hint={phoneInvalid ? undefined : t('signupPhoneHint')}
          error={phoneInvalid ? t('phoneInvalid') : undefined}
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
        <p className="text-xs text-neutral-500">
          {t('signupSafetyLine')}{' '}
          <Link to="/account-rules" className="font-medium text-emerald-700 hover:underline">
            {t('accountRulesLink')}
          </Link>
        </p>
        <Button type="submit" loading={submitting} fullWidth className="mt-1">
          {t('authCreateAccount')}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-neutral-500">
        {t('authAlreadyHaveAccount')}
        <Link to="/login" className="font-semibold text-emerald-600 hover:text-emerald-700">
          {t('authSignIn')}
        </Link>
      </p>
    </AuthShell>
  )
}
