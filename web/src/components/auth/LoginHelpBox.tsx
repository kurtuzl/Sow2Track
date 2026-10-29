import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, CircleCheck, CircleHelp, Info, LifeBuoy, Lock, Mail, Send, ShieldCheck, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { AuthLink } from './AuthLink'
import { SUPPORT_EMAIL } from '../../lib/support'
import { sendHelpRequest } from '../../lib/api/admin'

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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const INPUT =
  'mt-1 block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

/** "Request help from the team": an Owner who can't get in sends their name,
 *  farm, the email they used and an email they can open now. It lands in
 *  the team's Admin page (Requests). Never a password. */
function HelpRequestForm({ onBack }: { onBack: () => void }) {
  const { t } = useLanguage()
  const [name, setName] = useState('')
  const [farmName, setFarmName] = useState('')
  const [oldEmail, setOldEmail] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [message, setMessage] = useState('')
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const problems = {
    name: name.trim().length < 2 ? t('helpReqNeedName') : null,
    contact: !EMAIL_RE.test(contactEmail.trim()) ? t('helpReqNeedEmail') : null,
    old: oldEmail.trim() && !EMAIL_RE.test(oldEmail.trim()) ? t('helpReqBadOldEmail') : null,
  }

  async function send() {
    setTried(true)
    if (problems.name || problems.contact || problems.old) return
    setSending(true)
    setError(null)
    try {
      await sendHelpRequest({
        name: name.trim(),
        farmName: farmName.trim(),
        oldEmail: oldEmail.trim(),
        contactEmail: contactEmail.trim(),
        message: message.trim(),
      })
      setSentTo(contactEmail.trim())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }

  if (sentTo) {
    return (
      <div data-testid="help-request-sent" className="py-2 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <CircleCheck className="size-6" aria-hidden="true" />
        </span>
        <h3 className="mt-3 text-[16px] font-bold text-neutral-900">{t('helpReqSentTitle')}</h3>
        <p className="mt-1 text-[13px] text-neutral-600">{t('helpReqSentBody', { email: sentTo })}</p>
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">{t('helpReqNotUs')}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 w-full rounded-xl border border-neutral-300 py-2 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50"
        >
          {t('helpReqBack')}
        </button>
      </div>
    )
  }

  const err = (msg: string | null) =>
    tried && msg ? <span className="mt-1 block text-[11.5px] font-normal text-red-600">{msg}</span> : null

  return (
    <form
      data-testid="help-request-form"
      className="space-y-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
    >
      <label className="block text-[12.5px] font-medium text-neutral-700">
        {t('helpReqName')}
        <input id="help-req-name" className={INPUT} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        {err(problems.name)}
      </label>
      <label className="block text-[12.5px] font-medium text-neutral-700">
        {t('helpReqFarm')}
        <input id="help-req-farm" className={INPUT} value={farmName} onChange={(e) => setFarmName(e.target.value)} />
      </label>
      <label className="block text-[12.5px] font-medium text-neutral-700">
        {t('helpReqOldEmail')}
        <input id="help-req-old" type="email" className={INPUT} value={oldEmail} onChange={(e) => setOldEmail(e.target.value)} />
        {err(problems.old)}
      </label>
      <label className="block text-[12.5px] font-medium text-neutral-700">
        {t('helpReqContactEmail')}
        <input
          id="help-req-contact"
          type="email"
          className={INPUT}
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          autoComplete="email"
        />
        <span className="mt-1 block text-[11px] font-normal text-neutral-500">{t('helpReqContactHint')}</span>
        {err(problems.contact)}
      </label>
      <label className="block text-[12.5px] font-medium text-neutral-700">
        {t('helpReqWhat')}
        <textarea
          id="help-req-what"
          rows={2}
          className={INPUT}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('helpReqWhatPlaceholder')}
        />
      </label>
      <p className="rounded-xl bg-neutral-50 px-3 py-2 text-[11.5px] leading-normal text-neutral-600">{t('helpReqHow')}</p>
      {error && <p className="text-[12px] text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        data-testid="help-request-send"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
      >
        <Send className="size-4" aria-hidden="true" />
        {t('helpReqSend')}
      </button>
    </form>
  )
}

/** The help window: what happened → what to do, the team's contact, and the rules. */
function LoginHelpModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage()
  const [closing, setClosing] = useState(false)
  // The help, or the "Request help from the team" form.
  const [asking, setAsking] = useState(false)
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
          {asking ? (
            <button
              type="button"
              onClick={() => setAsking(false)}
              aria-label={t('helpReqBack')}
              className="grid size-[38px] flex-shrink-0 place-items-center rounded-[11px] bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
            >
              <ArrowLeft className="size-[18px]" aria-hidden="true" />
            </button>
          ) : (
            <span className="grid size-[38px] flex-shrink-0 place-items-center rounded-[11px] bg-emerald-50 text-emerald-600">
              <LifeBuoy className="size-[19px]" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id="login-help-title" className="text-[15px] font-bold text-neutral-900">
              {asking ? t('helpReqTitle') : t('loginHelpTitle')}
            </h2>
            {!asking && <p className="text-[11.5px] text-neutral-500">{t('loginHelpSub')}</p>}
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

        {asking ? (
          <div className="mt-3.5">
            <HelpRequestForm onBack={() => setAsking(false)} />
          </div>
        ) : (
        <>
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
            <button
              type="button"
              data-testid="login-help-request"
              onClick={() => setAsking(true)}
              className="ml-[74px] mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {t('helpReqButton')}
            </button>
          </Situation>
        </div>

        <h3 className="mb-1.5 mt-3 px-0.5 text-[10.5px] font-bold uppercase tracking-wider text-neutral-500">
          {t('loginHelpTeam')}
        </h3>
        <div className="space-y-1.5">
          <ContactChip icon={<Mail />} value={SUPPORT_EMAIL} />
        </div>

        <p className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-center text-[11px] text-neutral-500">
          <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
          {t('loginHelpNeverPassword')}
          <AuthLink to="/account-rules" onClick={close} className="font-semibold text-emerald-700 hover:underline">
            {t('accountRulesLink')}
          </AuthLink>
        </p>
        </>
        )}
      </div>
    </div>
  )
}
