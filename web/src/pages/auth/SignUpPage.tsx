import { useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthShell } from '../../components/auth/AuthShell'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError } from '../../lib/authErrors'
import { isEmail, passwordStrength, shakeClass } from '../../lib/authValidation'
import { isPhoneNumber } from '../../lib/support'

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
  const [submitting, setSubmitting] = useState(false)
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
    try {
      await signUp({
        displayName: displayName.trim(),
        farmName: farmName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
      })
      toast.success(t('authAccountCreated'))
      navigate('/dashboard', { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error, t))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell title={t('authCreateTitle')} subtitle={t('authCreateSubtitle')}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className={shakeClass(shown.name, shake)}>
            <TextField
              label={t('authFullName')}
              name="name"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Juan Dela Cruz"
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
              error={shown.farm}
            />
          </div>
          <div className={shakeClass(shown.email, shake)}>
            <TextField
              label={t('emailLabel')}
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@farm.com"
              error={shown.email}
            />
          </div>
          <div className={shakeClass(shown.phone, shake)}>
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
              error={shown.phone}
            />
          </div>
          <p className="-mt-2 text-xs text-neutral-600 sm:col-span-2">{t('authPhoneHintShort')}</p>
          <div className={shakeClass(shown.password, shake)}>
            <TextField
              label={t('authPassword')}
              type="password"
              name="new-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              error={shown.password}
              hint={password ? undefined : t('authPasswordHint')}
            />
            {password && !shown.password && (
              <div className="auth-fade-in mt-2 flex items-center gap-2" data-testid="password-strength">
                <div className="grid flex-1 grid-cols-3 gap-1" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <span key={n} className={`h-1 rounded-full transition-colors duration-300 ${n <= level ? strength.bar : 'bg-neutral-200'}`} />
                  ))}
                </div>
                <span className={`text-xs font-semibold ${strength.text}`}>{t(strength.label)}</span>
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
              error={shown.confirm}
            />
          </div>
        </div>

        <p className="text-xs text-neutral-600">
          {t('authAgreeBefore')}
          <Link to="/account-rules" className="font-medium text-emerald-700 hover:underline">
            {t('accountRulesLink')}
          </Link>
          {t('authAgreeAfter')}
        </p>
        <Button type="submit" loading={submitting} fullWidth>
          {t('authCreateAccount')}
        </Button>
      </form>

      <Link
        to="/login"
        className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('authHaveAccount')} {t('authSignIn')}
      </Link>
    </AuthShell>
  )
}
