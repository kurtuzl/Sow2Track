import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleHelp, Info, LifeBuoy, Lock, Mail, Phone, ShieldCheck, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { AuthLink } from './AuthLink'
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../../lib/support'

const CLOSE_MS = 180

/** "Can't get in? Get help" — a link that opens the help window. */
export function LoginHelpBox() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="mt-3.5 text-center">
        <button
          type="button"
          data-testid="login-help"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12.5px] font-semibold text-emerald-700 transition-colors hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
        >
          <LifeBuoy className="size-[15px]" aria-hidden="true" />
          {t('loginHelpLink')}
        </button>
      </div>
      {open && <LoginHelpModal onClose={() => setOpen(false)} />}
    </>
  )
}

/** One thing that went wrong, and what a caretaker or the owner does about it. */
function Situation({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-3.5 py-3">
      <span className="grid size-[30px] flex-shrink-0 place-items-center rounded-[9px] bg-emerald-50 text-emerald-600 [&>svg]:size-[15px]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[13px] font-semibold text-neutral-900">{title}</h3>
        {children}
      </div>
    </div>
  )
}

function ForRole({ role, text }: { role: 'owner' | 'caretaker'; text: string }) {
  const { t } = useLanguage()
  return (
    <p className="mt-1.5 grid grid-cols-[66px_1fr] gap-2 text-[12px] leading-normal text-neutral-600">
      <span
        className={`pt-px text-[10px] font-bold uppercase tracking-wider ${role === 'owner' ? 'text-emerald-700' : 'text-blue-700'}`}
      >
        {t(role === 'owner' ? 'roleOwnerWord' : 'roleCaretakerWord')}
      </span>
      {text}
    </p>
  )
}

/** The team's email or phone with a Copy button. */
function ContactChip({ icon, value }: { icon: ReactNode; value: string }) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Copy isn't allowed here; the text is still there to select.
    }
  }
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl bg-emerald-50 py-1.5 pl-3 pr-1.5 text-[12px] font-semibold text-emerald-800 [&>svg]:size-4 [&>svg]:flex-shrink-0">
      {icon}
      <span className="min-w-0 flex-1 select-all truncate">{value}</span>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex-shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-sm transition-colors hover:bg-emerald-100"
      >
        {copied ? t('loginHelpCopied') : t('loginHelpCopy')}
      </button>
    </div>
  )
}

/** The help window: what happened → what to do, the team's contact, and the rules. */
function LoginHelpModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage()
  const [closing, setClosing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function close() {
    if (closing) return
    setClosing(true)
    timer.current = setTimeout(onClose, CLOSE_MS)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      if (timer.current) clearTimeout(timer.current)
    }
    // close() only reads state through setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4 backdrop-blur-sm ${closing ? 'auth-fade-out' : 'auth-fade-in'}`}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-help-title"
        onClick={(event) => event.stopPropagation()}
        className={`max-h-[calc(100vh-2rem)] w-full max-w-[456px] overflow-y-auto rounded-[22px] bg-white px-[18px] py-4 shadow-2xl ${closing ? 'auth-pop-out' : 'auth-pop-in'}`}
      >
        <div className="flex items-center gap-3">
          <span className="grid size-[38px] flex-shrink-0 place-items-center rounded-[11px] bg-emerald-50 text-emerald-600">
            <LifeBuoy className="size-[19px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="login-help-title" className="text-[15px] font-bold text-neutral-900">
              {t('loginHelpTitle')}
            </h2>
            <p className="text-[11.5px] text-neutral-500">{t('loginHelpSub')}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={t('close')}
            className="flex size-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-neutral-100 text-neutral-600 transition-colors hover:bg-neutral-200 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-3.5 flex items-center gap-2 rounded-xl border border-neutral-100 bg-neutral-50 px-3 py-2.5 text-[12px] font-medium leading-snug text-neutral-600">
          <Info className="size-[15px] flex-shrink-0 text-emerald-600" aria-hidden="true" />
          {t('loginHelpCaretakerApp')}
        </p>

        <div className="mt-3 divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-100">
          <Situation icon={<Mail />} title={t('loginHelpNoEmailTitle')}>
            <p className="mt-1 text-[12px] leading-normal text-neutral-600">{t('loginHelpNoEmail')}</p>
          </Situation>
          <Situation icon={<CircleHelp />} title={t('loginHelpForgotEmailTitle')}>
            <ForRole role="caretaker" text={t('loginHelpForgotEmailCaretaker')} />
            <ForRole role="owner" text={t('loginHelpForgotEmailOwner')} />
          </Situation>
          <Situation icon={<Lock />} title={t('loginHelpLostEmailTitle')}>
            <ForRole role="caretaker" text={t('loginHelpLostEmailCaretaker')} />
            <ForRole role="owner" text={t('loginHelpLostEmailOwner')} />
          </Situation>
        </div>

        <h3 className="mb-1.5 mt-3 px-0.5 text-[10.5px] font-bold uppercase tracking-wider text-neutral-500">
          {t('loginHelpTeam')}
        </h3>
        <div className="space-y-1.5">
          <ContactChip icon={<Mail />} value={SUPPORT_EMAIL} />
          <ContactChip icon={<Phone />} value={SUPPORT_PHONE} />
        </div>

        <p className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-center text-[11px] text-neutral-500">
          <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
          {t('loginHelpNeverPassword')}
          <AuthLink to="/account-rules" onClick={close} className="font-semibold text-emerald-700 hover:underline">
            {t('accountRulesLink')}
          </AuthLink>
        </p>
      </div>
    </div>
  )
}
