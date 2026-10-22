import { Link } from 'react-router-dom'
import { LifeBuoy } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { SUPPORT_EMAIL } from '../../lib/support'

/** "Still can't get in?" — the Web is for Owners: the Sow2Track team helps
 *  an Owner (after calling their saved phone). Caretakers sign in on the
 *  Android app, so they only get a pointer there. */
export function LoginHelpBox() {
  const { t } = useLanguage()
  const [before, after] = t('loginHelpOwner', { email: '\u0000' }).split('\u0000')
  const [emailUser, emailDomain] = SUPPORT_EMAIL.split('@')

  return (
    <section
      id="login-help"
      data-testid="login-help"
      className="mt-5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-left text-sm text-neutral-700"
    >
      <h2 className="mb-1.5 flex items-center gap-1.5 font-semibold text-neutral-900">
        <LifeBuoy className="size-4 text-emerald-600" aria-hidden="true" />
        {t('loginHelpTitle')}
      </h2>
      <p>
        {before}
        {/* Kept whole: it may only wrap right after the @. */}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-emerald-700 hover:underline">
          <span className="whitespace-nowrap">{emailUser}@</span>
          <wbr />
          <span className="whitespace-nowrap">{emailDomain}</span>
        </a>
        {after}
      </p>
      <p className="mt-2 text-xs text-neutral-600">{t('loginHelpCaretakerApp')}</p>
      <p className="mt-1.5 text-xs text-neutral-500">
        {t('loginHelpLimit')}{' '}
        <Link to="/account-rules" className="font-medium text-emerald-700 hover:underline">
          {t('accountRulesLink')}
        </Link>
      </p>
    </section>
  )
}
