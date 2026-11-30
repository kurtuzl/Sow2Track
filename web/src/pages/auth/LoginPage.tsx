import { useCallback, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Lock, Mail, Smartphone } from 'lucide-react'
import { AuthShell } from '../../components/auth/AuthShell'
import { AuthLink } from '../../components/auth/AuthLink'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { getMyProfile } from '../../lib/api/users'
import { isEmail, shakeClass } from '../../lib/authValidation'
import { firstName } from '../../lib/goodbye'
import { setSigningIn, welcomeBackWithGreen } from '../../lib/sessionMoments'
import { LazyDemoOverlay } from '../../components/demo/LazyDemoOverlay'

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
  // Try the demo: the practice farm over this page.
  const [demoOpen, setDemoOpen] = useState(false)
  const closeDemo = useCallback(() => setDemoOpen(false), [])
  const demoToSignUp = useCallback(() => {
    setDemoOpen(false)
    navigate('/signup')
  }, [navigate])

  const emailError = !tried ? undefined : !email.trim() ? t('authEnterEmail') : !isEmail(email) ? t('authEnterValidEmail') : undefined
  const [signInError, setSignInError] = useState<string>()
  const [signedIn, setSignedIn] = useState(false)
  const passwordError = tried && !password ? t('authEnterPassword') : signInError

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    setSignInError(undefined)
    if (!isEmail(email) || !password) {
      setShake((n) => n + 1)
      return
    }
    setSubmitting(true)
    setSigningIn(true)
    try {
      await signIn(email.trim(), password)
      // The website is the Owner's: a caretaker account is signed back out
      // (caretakers use the Android app). Same rule as the phone's role check.
      const profile = await getMyProfile()
        .then(({ user }) => user)
        .catch(() => null)
      if (profile?.role === 'Caretaker') {
        await signOutUser()
        setShake((n) => n + 1)
        toast.error(t('webCaretakerBlocked'), { id: 'web-caretaker-blocked' })
        setSubmitting(false)
        return
      }
      // A check in the button, then "Welcome back, Juan!" on the green while
      // the Dashboard opens underneath.
      setSubmitting(false)
      setSignedIn(true)
      await new Promise((resolve) => setTimeout(resolve, 450))
      await welcomeBackWithGreen(firstName(profile?.displayName), () => navigate(from, { replace: true }))
    } catch (error) {
      // Wrong email or password: the password field turns red and shakes.
      setSignInError(friendlyAuthError(error, t))
      setShake((n) => n + 1)
      setSubmitting(false)
    } finally {
      setSigningIn(false)
    }
  }

  function watchCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false)
  }

  return (
    <AuthShell title={t('authWelcomeBack')} subtitle={t('authSignInSubtitle')}>
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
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
            valid={isEmail(email)}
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
            onChange={(e) => {
              setPassword(e.target.value)
              setSignInError(undefined)
            }}
            onKeyUp={watchCapsLock}
            placeholder="••••••••"
            leadingIcon={<Lock />}
            error={passwordError}
            hint={capsLock ? t('authCapsLock') : undefined}
            labelAccessory={
              <AuthLink
                to="/forgot-password"
                className="text-[12px] font-semibold text-emerald-700 transition-colors hover:text-emerald-800 hover:underline hover:underline-offset-2"
              >
                {t('authForgotPassword')}
              </AuthLink>
            }
          />
        </div>
        <Button type="submit" loading={submitting} spinnerOnly done={signedIn} fullWidth className="!mt-3.5 h-[42px] !py-0">
          {t('authSignIn')}
        </Button>

        <p className="text-center text-[12.5px] text-neutral-500">
          {t('authNewOwner')}{' '}
          <AuthLink to="/signup" className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline hover:underline-offset-2">
            {t('authCreateAnAccount')}
          </AuthLink>
        </p>
        {/* See the app on a practice farm, without an account. */}
        <div className="!mb-2.5 !mt-3 flex items-center gap-2.5 text-[11.5px] text-neutral-400">
          <span className="h-px flex-1 bg-[#ECECEC]" />
          {t('authOr')}
          <span className="h-px flex-1 bg-[#ECECEC]" />
        </div>
        <button
          type="button"
          onClick={() => setDemoOpen(true)}
          className="demo-glow relative !mt-0 flex h-[42px] w-full items-center justify-center gap-2 rounded-[11px] border-[1.5px] border-emerald-300 bg-emerald-50 text-[14px] font-semibold text-emerald-800"
        >
          <span className="flex size-[22px] items-center justify-center rounded-full bg-emerald-600">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
              <path d="M7 4v16l13-8z" />
            </svg>
          </span>
          {t('authTryDemo')}
          <span className="text-[12px] font-medium text-emerald-700">· {t('authNoAccountNeeded')}</span>
        </button>
        <p className="!mt-3.5 flex items-start gap-2 rounded-[11px] bg-neutral-50 px-3 py-[9px] text-[11.5px] leading-[1.45] text-neutral-600">
          <Smartphone className="mt-px size-3.5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
          {t('authCaretakerNote')}
        </p>
      </form>
      {demoOpen && <LazyDemoOverlay guest onExit={closeDemo} onCreate={demoToSignUp} />}
    </AuthShell>
  )
}
