import { useState, type FormEvent } from 'react'
import { Lock, Mail, Phone, User } from 'lucide-react'
import { FarmIcon } from '../../components/icons/FarmIcon'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthShell } from '../../components/auth/AuthShell'
import { AuthLink } from '../../components/auth/AuthLink'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { isEmail, passwordStrength, shakeClass } from '../../lib/authValidation'
import { isPhoneNumber } from '../../lib/support'
import { firstName } from '../../lib/goodbye'
import { setSigningIn } from '../../lib/sessionMoments'

const STRENGTH = {
  1: { label: 'authStrengthWeak', bar: 'bg-red-500', text: 'text-red-700' },
  2: { label: 'authStrengthFair', bar: 'bg-amber-500', text: 'text-amber-700' },
  3: { label: 'authStrengthStrong', bar: 'bg-emerald-600', text: 'text-emerald-700' },
} as const

export function SignUpPage() {
  const { signUp } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState('')
  const [farmName, setFarmName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [phone, setPhone] = useState('')
  const [showPhone, setShowPhone] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState(false)
  const [tried, setTried] = useState(false)
  const [shake, setShake] = useState(0)

  const problems = {
    name: !displayName.trim() ? t('authEnterName') : undefined,
    farm: !farmName.trim() ? t('authEnterFarm') : undefined,
    email: !email.trim() ? t('authEnterEmail') : !isEmail(email) ? t('authEnterValidEmail') : undefined,
    phone: phone.trim() !== '' && !isPhoneNumber(phone) ? t('phoneInvalid') : undefined,
    password: password.length < 6 ? t('authPasswordShort') : undefined,
    confirm: !confirm || confirm !== password ? t('authPasswordMismatch') : undefined,
  }
  // Shown after a try — except a wrong phone or a mismatch, which show as
  // soon as they're typed.
  const shown = {
    name: tried ? problems.name : undefined,
    farm: tried ? problems.farm : undefined,
    email: tried ? problems.email : undefined,
    phone: problems.phone,
    password: tried ? problems.password : undefined,
    confirm: tried || (confirm.length > 0 && confirm !== password) ? problems.confirm : undefined,
  }
  const strength = STRENGTH[passwordStrength(password)]
  const level = passwordStrength(password)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (Object.values(problems).some(Boolean)) {
      setShake((n) => n + 1)
      return
    }

    setSubmitting(true)
    // Stay on this page until "Your farm is ready" opens (not the signed-in redirect).
    setSigningIn(true)
    try {
      await signUp({
        displayName: displayName.trim(),
        farmName: farmName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
      })
      setSubmitting(false)
      setCreated(true)
      await new Promise((resolve) => setTimeout(resolve, 450))
      navigate('/welcome', { replace: true, state: { name: firstName(displayName), farm: farmName.trim() } })
    } catch (error) {
      toast.error(friendlyAuthError(error, t))
      setSubmitting(false)
    } finally {
      setSigningIn(false)
    }
  }

  return (
    <AuthShell
      title={t('authCreateTitle')}
      subtitle={t('authCreateSubtitle')}
      back={{ label: t('authSignIn'), to: '/login' }}
      wide
    >
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={shakeClass(shown.name, shake)}>
            <TextField
              label={t('authFullName')}
              name="name"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Juan Dela Cruz"
              leadingIcon={<User />}
              error={shown.name}
            />
          </div>
          <div className={shakeClass(shown.farm, shake)}>
            <TextField
              label={t('authFarmName')}
              name="farm-name"
              autoComplete="organization"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder={t('authFarmPlaceholder')}
              leadingIcon={<FarmIcon />}
              error={shown.farm}
            />
          </div>
          <div className={`sm:col-span-2 ${shakeClass(shown.email, shake)}`}>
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
              error={shown.email}
            />
          </div>
          <div className={shakeClass(shown.password, shake)}>
            <TextField
              label={t('authPassword')}
              type="password"
              name="new-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('authPasswordPlaceholder')}
              leadingIcon={<Lock />}
              error={shown.password}
            />
            {/* The strength bar appears once you type, like the mockup. */}
            {password && !shown.password && (
              <div className="mt-1.5 flex items-center gap-1" data-testid="password-strength">
                <div className="grid flex-1 grid-cols-3 gap-1" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <span key={n} className={`h-1 rounded-sm transition-colors duration-[250ms] ${password && n <= level ? strength.bar : 'bg-neutral-200'}`} />
                  ))}
                </div>
                <span className={`ml-1.5 min-w-[42px] text-right text-[10.5px] font-semibold ${password ? strength.text : 'text-neutral-500'}`}>
                  {password ? t(strength.label) : ''}
                </span>
              </div>
            )}
          </div>
          <div className={shakeClass(shown.confirm, shake)}>
            <TextField
              label={t('authConfirmPassword')}
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="••••••••"
              leadingIcon={<Lock />}
              error={shown.confirm}
            />
          </div>
          {/* The phone is optional: a link opens its field (same as the phone app). */}
          <div className="sm:col-span-2">
            {showPhone ? (
              <div className={`auth-fade-in ${shakeClass(shown.phone, shake)}`}>
                <TextField
                  label={
                    <>
                      {t('authPhone')} <span className="font-normal text-neutral-500">{t('authOptional')}</span>
                    </>
                  }
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0917 123 4567"
                  leadingIcon={<Phone />}
                  error={shown.phone}
                  hint={t('authPhoneHintShort')}
                  autoFocus
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowPhone(true)}
                className="-ml-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1 py-[3px] text-[12px] font-semibold text-emerald-700 transition-colors hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
              >
                <Phone className="size-3.5" aria-hidden="true" />
                {t('authAddPhone')}
              </button>
            )}
          </div>
        </div>

        <Button type="submit" loading={submitting} spinnerOnly done={created} fullWidth className="!mt-3.5 h-[42px] !py-0">
          {t('authCreateAccount')}
        </Button>
        <p className="text-center text-[11.5px] text-neutral-500">
          {t('authAgreeBefore')}
          <AuthLink to="/account-rules" className="px-1 font-semibold text-emerald-700 hover:underline">
            {t('accountRulesLink')}
          </AuthLink>
        </p>
      </form>
    </AuthShell>
  )
}
