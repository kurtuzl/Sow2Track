import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { AuthShell } from '../../components/auth/AuthShell'
import { useLanguage } from '../../hooks/useLanguage'

const RULES = [
  'accountRule1',
  'accountRule2',
  'accountRule3',
  'accountRule4',
  'accountRule5',
  'accountRule6',
] as const

/** The account rules every user agrees to, like other apps' terms: what
 *  the team can help with, and what each person is responsible for. */
export function AccountRulesPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()

  return (
    <AuthShell>
      <div className="mb-4 text-center">
        <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-2xl bg-emerald-100">
          <ShieldCheck className="size-7 text-emerald-600" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t('accountRulesTitle')}</h1>
        <p className="mt-1 text-sm leading-relaxed text-neutral-500">{t('accountRulesIntro')}</p>
      </div>

      <ol className="space-y-2.5 text-sm text-neutral-700">
        {RULES.map((key, i) => (
          <li key={key} className="flex gap-3">
            <span className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-700">
              {i + 1}
            </span>
            <span className="pt-0.5">{t(key)}</span>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/login'))}
        className="mt-5 flex w-full items-center justify-center gap-2 text-sm text-neutral-600 transition-colors hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </button>
    </AuthShell>
  )
}
