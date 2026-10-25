import { useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { AuthShell } from '../../components/auth/AuthShell'
import { useLanguage } from '../../hooks/useLanguage'

const RULES = [
  'accountRule1',
  'accountRule2',
  'accountRule3',
  'accountRule4',
  'accountRule5',
  'accountRule6',
  'accountRule7',
  'accountRule8',
] as const

/** The account rules every user agrees to, like other apps' terms: what
 *  the team can help with, and what each person is responsible for. */
export function AccountRulesPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()

  return (
    <AuthShell
      title={t('accountRulesTitle')}
      subtitle={t('accountRulesSub')}
      back={{ label: t('back'), onClick: () => (window.history.length > 1 ? navigate(-1) : navigate('/login')) }}
      showLogo={false}
      icon={<ShieldCheck aria-hidden="true" />}
      showAboutNav={false}
    >
      <ol className="space-y-3 text-[12px] leading-normal text-neutral-700">
        {RULES.map((key, i) => (
          <li key={key} className="flex gap-3">
            <span className="flex size-5 flex-shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10.5px] font-bold text-white">
              {i + 1}
            </span>
            <span>{t(key)}</span>
          </li>
        ))}
      </ol>
    </AuthShell>
  )
}
