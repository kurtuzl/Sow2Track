import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Lock, Mail } from 'lucide-react'
import { AuthShell } from '../../components/auth/AuthShell'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { getMyProfile } from '../../lib/api/users'
import { isEmail, shakeClass } from '../../lib/authValidation'

interface LocationState {
  from?: { pathname: string }
}

export function LoginPage() {
  const { signIn, signOutUser } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as LocationState | null)?.from?.pathname ?? '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [tried, setTried] = useState(false)
  const [shake, setShake] = useState(0)
  const [capsLock, setCapsLock] = useState(false)

  const emailError = !tried ? undefined : !email.trim() ? t('authEnterEmail') : !isEmail(email) ? t('authEnterValidEmail') : undefined
  const passwordError = tried && !password ? t('authEnterPassword') : undefined

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (!isEmail(email) || !password) {
      setShake((n) => n + 1)
      return
    }
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
      // The website is the Owner's: a caretaker account is signed back out
      // (caretakers use the Android app). Same rule as the phone's role check.
      const role = await getMyProfile()
        .then(({ user }) => user.role)
        .catch(() => null)
      if (role === 'Caretaker') {
        await signOutUser()
        setShake((n) => n + 1)
        toast.error(t('webCaretakerBlocked'), { id: 'web-caretaker-blocked' })
        return
      }
      toast.success(t('welcomeBack'))
      navigate(from, { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error, t))
    } finally {
      setSubmitting(false)
    }
  }

  function watchCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false)
  }

  return (
    <AuthShell title={t('authWelcomeBack')} subtitle={t('authSignInSubtitle')}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className={shakeClass(emailError, shake)}>
          <TextField
            label={t('emailLabel')}
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@farm.com"
            leadingIcon={<Mail />}
            error={emailError}
          />
        </div>
        <div className={shakeClass(passwordError, shake)}>
          <TextField
            label={t('authPassword')}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyUp={watchCapsLock}
            placeholder="••••••••"
            leadingIcon={<Lock />}
            error={passwordError}
            hint={capsLock ? t('authCapsLock') : undefined}
            labelAccessory={
              <Link
                to="/forgot-password"
                className="text-[13px] font-medium text-emerald-700 transition-colors hover:text-emerald-800 hover:underline hover:underline-offset-2"
              >
                {t('authForgotPassword')}
              </Link>
            }
          />
        </div>
        <Button type="submit" loading={submitting} fullWidth className="mt-2">
          {submitting ? t('authSigningIn') : t('authSignIn')}
        </Button>

        <div className="pt-1 text-center text-sm text-neutral-600">
          {t('authNewOwner')}{' '}
          <Link to="/signup" className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline hover:underline-offset-2">
            {t('authCreateAnAccount')}
          </Link>
          <p className="mt-1 text-[13px] text-neutral-600">{t('authCaretakerNote')}</p>
        </div>
      </form>
    </AuthShell>
  )
}
