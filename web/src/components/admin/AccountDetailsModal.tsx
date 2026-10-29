import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Ban, ChevronDown, CircleCheck, Copy, KeyRound, LogOut, Mail, Phone, type LucideIcon } from 'lucide-react'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { AuthContext } from '../../context/auth-context'
import {
  adminChangeEmail,
  adminDisable,
  adminEnable,
  adminSignOut,
  checkAdminCode,
  getAdminAccount,
  issueAdminCode,
  recordResetLink,
  type AdminAccountDetails,
  type AdminSharer,
  type ConfirmMethod,
  type HelpRequest,
} from '../../lib/api/admin'
import { ACTION_LABEL, day, when } from './adminText'
import { RoleBadge, StatusBadge, VerifiedMark } from './AccountBadges'

type QuickAction = 'resetLink' | 'signOut' | 'disable' | 'enable'

const QUICK: Record<
  QuickAction,
  { icon: LucideIcon; tone: 'red' | 'amber' | 'emerald' | 'blue'; title: string; confirm: string; needsReason: boolean }
> = {
  resetLink: { icon: KeyRound, tone: 'emerald', title: 'Send a password reset link?', confirm: 'Send link', needsReason: false },
  signOut: { icon: LogOut, tone: 'amber', title: 'Sign out on every device?', confirm: 'Sign out', needsReason: false },
  disable: { icon: Ban, tone: 'red', title: 'Disable this account?', confirm: 'Disable', needsReason: true },
  enable: { icon: CircleCheck, tone: 'emerald', title: 'Enable this account?', confirm: 'Enable', needsReason: false },
}

function quickMessage(kind: QuickAction, a: AdminAccountDetails): string {
  switch (kind) {
    case 'resetLink':
      return `A link to set a new password goes to ${a.email}. Nothing else changes.`
    case 'signOut':
      return `${a.displayName} is signed out on every phone and browser (within the hour). Their data stays.`
    case 'disable':
      return `${a.displayName} can't log in until enabled again, and is signed out everywhere. Nothing is deleted.`
    case 'enable':
      return `${a.displayName} can log in again.`
  }
}

interface Props {
  uid: string
  onClose: () => void
  /** After any action, so the list shows the new status. */
  onChanged: () => void
  /** Opened from a help request: its new email fills in the change, and the
   *  request is done once the email is changed. */
  request?: HelpRequest | null
}

/** Copy to the clipboard, with a short "Copied". */
async function copyText(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`${what} copied.`)
  } catch {
    toast.error('Copy is blocked here — select the text instead.')
  }
}

/** One account: login facts, farms (names and sizes only), the help
 *  actions, and the team's past actions on it. */
export function AccountDetailsModal({ uid, onClose, onChanged, request = null }: Props) {
  const sendReset = useContext(AuthContext)?.sendReset
  const [account, setAccount] = useState<AdminAccountDetails | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pending, setPending] = useState<QuickAction | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [changingEmail, setChangingEmail] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  // "More" closes on a click outside it.
  useEffect(() => {
    if (!moreOpen) return
    const onDown = (event: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [moreOpen])

  const load = useCallback(() => {
    getAdminAccount(uid)
      .then((a) => {
        setAccount(a)
        setLoadError(null)
      })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : 'Could not load the account.'))
  }, [uid])

  useEffect(load, [load])

  const afterAction = (message: string) => {
    toast.success(message)
    setPending(null)
    setReason('')
    load()
    onChanged()
  }

  async function runQuick() {
    if (!account || !pending) return
    setBusy(true)
    try {
      if (pending === 'resetLink') {
        if (!sendReset) throw new Error('Not signed in.')
        await sendReset(account.email)
        await recordResetLink(account.uid, reason)
        afterAction(`Reset link sent to ${account.email}.`)
      } else if (pending === 'signOut') {
        await adminSignOut(account.uid, reason)
        afterAction(`${account.displayName} will be signed out everywhere within the hour.`)
      } else if (pending === 'disable') {
        await adminDisable(account.uid, reason)
        afterAction(`${account.displayName}'s account is disabled.`)
      } else {
        await adminEnable(account.uid, reason)
        afterAction(`${account.displayName}'s account is enabled.`)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const isTeam = account?.role === 'Admin'

  return (
    <Modal open onClose={onClose} title={account?.displayName ?? 'Account'} size="2xl">
      <div className="space-y-5 p-6" data-testid="admin-account-details">
        {loadError && <p className="text-sm text-red-600">{loadError}</p>}
        {!account && !loadError && <p className="text-sm text-neutral-500">Loading…</p>}

        {account && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <RoleBadge role={account.role} />
              <StatusBadge disabled={account.disabled} />
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-neutral-500">Login email</dt>
              <dd className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-neutral-900">
                <span className="break-all">{account.email}</span>
                <VerifiedMark verified={account.emailVerified} withText />
              </dd>
              <dt className="text-neutral-500">Phone</dt>
              <dd className="text-neutral-900">{account.phone ?? '—'}</dd>
              {account.role === 'Owner' && (
                <>
                  <dt className="text-neutral-500">Recovery email</dt>
                  <dd className="break-all text-neutral-900">{account.recoveryEmail ?? '—'}</dd>
                </>
              )}
              {!isTeam && (
                <>
                  <dt className="text-neutral-500">{account.role === 'Owner' ? 'Farm(s)' : 'Works on'}</dt>
                  <dd className="text-neutral-900">
                    {account.farmDetails.length === 0
                      ? '—'
                      : account.farmDetails.map((f) => (
                          <div key={f.name}>
                            <span className="font-medium">{f.name}</span>
                            {account.role === 'Owner' ? (
                              <span className="text-neutral-500">
                                {' '}
                                · {f.sows} sows · {f.caretakers} caretaker{f.caretakers === 1 ? '' : 's'}
                                {f.caretakerNames && f.caretakerNames.length > 0 && ` (${f.caretakerNames.join(', ')})`}
                              </span>
                            ) : (
                              f.ownerName && <span className="text-neutral-500"> · Owner: {f.ownerName}</span>
                            )}
                          </div>
                        ))}
                  </dd>
                </>
              )}
              <dt className="text-neutral-500">Created</dt>
              <dd className="text-neutral-900">{day(account.createdAt)}</dd>
              <dt className="text-neutral-500">Last sign-in</dt>
              <dd className="text-neutral-900">{when(account.lastSignInAt)}</dd>
            </dl>

            {request && (
              <div data-testid="admin-from-request" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
                <p className="font-semibold text-emerald-900">From a help request · {when(request.createdAt)}</p>
                {request.message && <p className="mt-1 text-emerald-900">“{request.message}”</p>}
                <p className="mt-1 text-emerald-800">
                  Reply to: <span className="font-medium">{request.contactEmail}</span>
                  {request.oldEmail && <> · Used before: {request.oldEmail}</>}
                </p>
              </div>
            )}

            {isTeam ? (
              <p className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
                This is a Sow2Track team account. No actions here.
              </p>
            ) : account.role === 'Caretaker' ? (
              <p data-testid="admin-caretaker-note" className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
                Their farm owner helps them: a caretaker who can't open their email is removed by the owner and invited
                again with their new email.
              </p>
            ) : (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-neutral-900">Help this person</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setChangingEmail(true)} data-testid="admin-change-email">
                    <Mail className="size-4" aria-hidden="true" />
                    Confirm &amp; change login email
                  </Button>
                  <div ref={moreRef} className="relative">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setMoreOpen((v) => !v)}
                      aria-expanded={moreOpen}
                      data-testid="admin-more"
                    >
                      More
                      <ChevronDown className="size-4" aria-hidden="true" />
                    </Button>
                    {moreOpen && (
                      <div className="absolute left-0 top-full z-10 mt-1 w-64 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setMoreOpen(false)
                            setPending('signOut')
                          }}
                          className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-neutral-50"
                        >
                          <LogOut className="mt-0.5 size-4 text-neutral-500" aria-hidden="true" />
                          <span>
                            Sign out everywhere
                            <span className="block text-xs text-neutral-500">Lost or stolen phone</span>
                          </span>
                        </button>
                        {account.disabled ? (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false)
                              setPending('enable')
                            }}
                            className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-neutral-50"
                          >
                            <CircleCheck className="mt-0.5 size-4 text-emerald-600" aria-hidden="true" />
                            <span>Enable account</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false)
                              setPending('disable')
                            }}
                            className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-700 hover:bg-red-50"
                          >
                            <Ban className="mt-0.5 size-4" aria-hidden="true" />
                            <span>
                              Disable account
                              <span className="block text-xs text-neutral-500">Someone else is getting in</span>
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs text-neutral-500">
                  Forgot their password? They send the reset link themselves from “Forgot password”.
                </p>
              </div>
            )}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-neutral-900">Team actions on this account</h3>
              {account.actions.length === 0 ? (
                <p className="text-sm text-neutral-500">None yet.</p>
              ) : (
                <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 text-sm">
                  {account.actions.map((a) => (
                    <li key={a.id} className="px-4 py-2.5">
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <span className="font-medium text-neutral-900">{ACTION_LABEL[a.action]}</span>
                        <span className="text-xs text-neutral-500">
                          {when(a.createdAt)} · {a.adminName ?? 'Team'}
                        </span>
                      </div>
                      {a.details.newEmail && (
                        <p className="break-all text-xs text-neutral-600">
                          {a.details.oldEmail} → {a.details.newEmail}
                        </p>
                      )}
                      {a.reason && <p className="text-xs text-neutral-600">“{a.reason}”</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {account && pending && (
        <ConfirmDialog
          icon={QUICK[pending].icon}
          tone={QUICK[pending].tone}
          title={QUICK[pending].title}
          message={quickMessage(pending, account)}
          confirmLabel={QUICK[pending].confirm}
          cancelLabel="Cancel"
          busy={busy}
          confirmDisabled={QUICK[pending].needsReason && !reason.trim()}
          onConfirm={() => void runQuick()}
          onCancel={() => {
            setPending(null)
            setReason('')
          }}
        >
          <TextArea
            label={QUICK[pending].needsReason ? 'Why? (saved in the action log)' : 'Note (optional, saved in the action log)'}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-3 text-left"
          />
        </ConfirmDialog>
      )}

      {account && changingEmail && (
        <ChangeEmailModal
          account={account}
          request={request}
          onClose={() => setChangingEmail(false)}
          onDone={(newEmail) => {
            setChangingEmail(false)
            afterAction(`Login email changed. A setup link was sent to ${newEmail}.`)
          }}
        />
      )}
    </Modal>
  )
}

/** Amber note: someone else can open the place the team confirms with. */
function SharedWarning({
  testId,
  what,
  sharers,
  advice,
}: {
  testId: string
  what: string
  sharers: AdminSharer[]
  advice: string
}) {
  const names = sharers.map((s) => `${s.role} ${s.name ?? '(no name)'}`).join(', ')
  return (
    <p data-testid={testId} className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <span className="font-semibold">Heads up:</span> this {what} of {names}. {advice}
    </p>
  )
}

/** Owners only: confirm it's really them, then move the same account (farm
 *  and records stay) to an email they can open, and send a setup link there
 *  so they pick their own password.
 *  Confirm with a code: the app makes it, the team emails it by hand to the
 *  recovery email SAVED on the account, the Owner sends it back, and the app
 *  checks it — the change stays locked until then. No recovery email: a call
 *  to the phone SAVED on the account, with notes. */
function ChangeEmailModal({
  account,
  request,
  onClose,
  onDone,
}: {
  account: AdminAccountDetails
  request: HelpRequest | null
  onClose: () => void
  onDone: (newEmail: string) => void
}) {
  const sendReset = useContext(AuthContext)?.sendReset
  const canCode = Boolean(account.recoveryEmail)
  const canCall = Boolean(account.phone)
  const [method, setMethod] = useState<ConfirmMethod>(canCode ? 'recoveryEmailCode' : 'phoneCall')
  // The code: shown once, valid 15 minutes.
  const [issued, setIssued] = useState<{ code: string; sentTo: string; expiresAt: string } | null>(null)
  const [typedCode, setTypedCode] = useState('')
  const [codeOk, setCodeOk] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [notes, setNotes] = useState('')
  const [newEmail, setNewEmail] = useState(request?.contactEmail ?? '')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)
  // After the change: the notice to send by hand.
  const [changedTo, setChangedTo] = useState<string | null>(null)

  const typed = newEmail.trim().toLowerCase()
  const sameAsNow = typed !== '' && typed === account.email.trim().toLowerCase()
  const mismatch = again.trim() !== '' && again.trim().toLowerCase() !== typed
  const confirmed = method === 'recoveryEmailCode' ? codeOk : notes.trim() !== ''
  const ready = confirmed && typed !== '' && !sameAsNow && again.trim().toLowerCase() === typed
  const emailSharers = account.sharedWith?.recoveryEmail ?? []
  const phoneSharers = account.sharedWith?.phone ?? []
  const firstName = account.displayName.split(' ')[0] || account.displayName

  const codeMessage = issued
    ? `Hi ${firstName}, this is the Sow2Track team. You asked for help getting into your account. ` +
      `Your code is ${issued.code}. Reply to this email with the code to confirm it's you. ` +
      `We will never ask for your password.`
    : ''
  const noticeTo = [account.email, account.recoveryEmail].filter(Boolean).join(', ')
  const noticeMessage = changedTo
    ? `Hi ${firstName}, your Sow2Track login email was changed to ${changedTo} at your request. ` +
      `A link to set your password was sent there. If this wasn't you, reply to this email right away.`
    : ''

  async function makeCode() {
    setWorking(true)
    setCodeError(null)
    setCodeOk(false)
    setTypedCode('')
    try {
      setIssued(await issueAdminCode(account.uid))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not make a code.')
    } finally {
      setWorking(false)
    }
  }

  async function checkCode() {
    setWorking(true)
    setCodeError(null)
    try {
      await checkAdminCode(account.uid, typedCode.trim())
      setCodeOk(true)
      if (!notes.trim()) setNotes('Code confirmed by reply from the saved recovery email.')
    } catch (error) {
      setCodeError(error instanceof Error ? error.message : "That code isn't right.")
    } finally {
      setWorking(false)
    }
  }

  async function submit() {
    setSaving(true)
    try {
      await adminChangeEmail(account.uid, {
        newEmail: typed,
        confirmedBy: method,
        notes: notes.trim() || 'Code confirmed.',
        ...(request ? { requestId: request.id } : {}),
      })
      // The setup link: the Owner sets their own password at the new email.
      try {
        await sendReset?.(typed)
      } catch {
        toast.error(`Email changed, but the setup link didn't send. They can use "Forgot password" at ${typed}.`)
      }
      setChangedTo(typed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change the email.')
    } finally {
      setSaving(false)
    }
  }

  const step = (n: number, title: string, done = false) => (
    <div className="mb-2 flex items-center gap-2">
      <span
        className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
          done ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700'
        }`}
      >
        {done ? '✓' : n}
      </span>
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
    </div>
  )

  if (changedTo) {
    return (
      <Modal open onClose={() => onDone(changedTo)} title="Login email changed" size="lg">
        <div className="space-y-4 p-6" data-testid="admin-email-changed">
          <ul className="space-y-1.5 text-sm text-neutral-700">
            <li>✓ {account.displayName} now logs in with <span className="font-medium">{changedTo}</span></li>
            <li>✓ A setup link was sent there — they pick their own password</li>
            <li>✓ Signed out on every device, and written in the action log{request ? '; the request is done' : ''}</li>
          </ul>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm">
            <p className="font-semibold text-neutral-900">Now tell them — send this from the team's Outlook</p>
            <p className="mt-2 text-neutral-600">
              <span className="font-medium text-neutral-800">To:</span> {noticeTo}
            </p>
            <p className="text-neutral-600">
              <span className="font-medium text-neutral-800">Subject:</span> Your Sow2Track login email was changed
            </p>
            <p className="mt-2 whitespace-pre-line text-neutral-700">{noticeMessage}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void copyText(noticeTo, 'Email addresses')}>
                <Copy className="size-4" aria-hidden="true" />
                Copy email addresses
              </Button>
              <Button variant="outline" size="sm" onClick={() => void copyText(noticeMessage, 'Message')}>
                <Copy className="size-4" aria-hidden="true" />
                Copy message
              </Button>
            </div>
          </div>
          <ModalFooter>
            <div className="flex justify-end">
              <Button onClick={() => onDone(changedTo)}>Done</Button>
            </div>
          </ModalFooter>
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} title={`Change ${account.displayName}'s login email`} size="lg">
      <div className="space-y-5 p-6" data-testid="admin-change-email-form">
        <p className="text-sm text-neutral-600">
          Only when the Owner can't open <span className="font-medium">{account.email}</span> any more. It's the same
          account, so the farm and all its records stay.
        </p>

        {!canCode && !canCall ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            This account has no phone or recovery email saved, so it can't be confirmed that it's really the Owner.
            Don't change the email.
          </p>
        ) : (
          <>
            <section>
              {step(1, "Confirm it's them", confirmed)}
              <p className="mb-2 text-xs text-neutral-500">
                Only what's saved on the account — never an email or number given in the request.
              </p>
              {canCode && canCall && (
                <div className="mb-3 inline-flex rounded-lg bg-neutral-100 p-0.5 text-[13px] font-semibold">
                  {(
                    [
                      ['recoveryEmailCode', 'Code to recovery email'],
                      ['phoneCall', 'Call the saved phone'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMethod(key)}
                      aria-pressed={method === key}
                      className={`rounded-md px-3 py-1 ${method === key ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {method === 'recoveryEmailCode' ? (
                <div className="space-y-3" data-testid="admin-code-steps">
                  <div className="rounded-xl border border-neutral-200 px-3 py-2 text-sm">
                    <span className="text-neutral-500">Saved recovery email · </span>
                    <span className="font-medium">{account.recoveryEmail}</span>
                  </div>
                  {emailSharers.length > 0 && (
                    <SharedWarning
                      testId="admin-shared-email"
                      what="recovery email is also the login"
                      sharers={emailSharers}
                      advice="Make sure it's really the Owner replying — ask something only they know, or use the call."
                    />
                  )}
                  {!issued ? (
                    <Button size="sm" onClick={() => void makeCode()} loading={working} data-testid="admin-make-code">
                      Make a code
                    </Button>
                  ) : (
                    <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/50 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Code</span>
                        <span className="text-xs text-neutral-500">
                          valid until {new Date(issued.expiresAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                        </span>
                      </div>
                      <p data-testid="admin-code" className="mt-1 font-mono text-3xl font-bold tracking-[.3em] text-neutral-900">
                        {issued.code}
                      </p>
                      <p className="mt-3 text-xs font-semibold text-neutral-700">
                        Send this from the team's Outlook to {issued.sentTo}
                      </p>
                      <p className="mt-1 rounded-xl bg-white p-3 text-[13px] leading-relaxed text-neutral-700 ring-1 ring-neutral-200">
                        <span className="font-medium">Subject:</span> Your Sow2Track code
                        <br />
                        {codeMessage}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => void copyText(issued.sentTo, 'Email address')}>
                          <Copy className="size-4" aria-hidden="true" />
                          Copy email address
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => void copyText(codeMessage, 'Message')}>
                          <Copy className="size-4" aria-hidden="true" />
                          Copy message
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void makeCode()} disabled={working}>
                          Make a new code
                        </Button>
                      </div>
                    </div>
                  )}
                  {issued && (
                    <div>
                      <label htmlFor="admin-code-input" className="mb-1 block text-sm font-medium text-neutral-700">
                        The code they sent back
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="admin-code-input"
                          inputMode="numeric"
                          maxLength={6}
                          value={typedCode}
                          disabled={codeOk}
                          onChange={(e) => {
                            setTypedCode(e.target.value.replace(/\D/g, ''))
                            setCodeError(null)
                          }}
                          placeholder="6 digits"
                          className="w-40 rounded-xl border border-neutral-300 px-3 py-2.5 font-mono text-lg tracking-[.2em] focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        {!codeOk && (
                          <Button
                            onClick={() => void checkCode()}
                            disabled={typedCode.length !== 6 || working}
                            loading={working}
                            data-testid="admin-check-code"
                          >
                            Check
                          </Button>
                        )}
                      </div>
                      {codeOk && (
                        <p data-testid="admin-code-ok" className="mt-2 text-sm font-semibold text-emerald-700">
                          ✓ Code correct — checked by the app
                        </p>
                      )}
                      {codeError && <p className="mt-2 text-sm text-red-600">{codeError}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2" data-testid="admin-call-steps">
                  <p className="flex items-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-sm">
                    <Phone className="size-4 text-neutral-500" aria-hidden="true" />
                    <span className="text-neutral-500">Saved phone · </span>
                    <span className="font-medium">{account.phone}</span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    Call this number. Change the email only if the Owner answers and asks for it.
                  </p>
                  {phoneSharers.length > 0 && (
                    <SharedWarning
                      testId="admin-shared-phone"
                      what="number is also saved on"
                      sharers={phoneSharers}
                      advice="Ask something only the Owner knows, or use the code instead."
                    />
                  )}
                </div>
              )}
            </section>

            <TextArea
              label={method === 'phoneCall' ? 'Notes (what happened on the call)' : 'Notes (saved in the action log)'}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                method === 'phoneCall'
                  ? 'e.g. Called the saved phone at 3 PM, Owner answered and asked for the change'
                  : 'e.g. Old Yahoo closed. Code confirmed by reply.'
              }
            />

            <section className={confirmed ? '' : 'pointer-events-none opacity-50'} aria-disabled={!confirmed}>
              {step(2, 'Move to the new email')}
              {request && (
                <p className="mb-2 text-xs text-neutral-500">Filled in from the request — check it with them.</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="New login email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  autoComplete="off"
                  error={sameAsNow ? 'That is already their login email.' : undefined}
                />
                <TextField
                  label="Type it again"
                  type="email"
                  value={again}
                  onChange={(e) => setAgain(e.target.value)}
                  autoComplete="off"
                  error={mismatch ? "The two emails don't match." : undefined}
                />
              </div>
              {!confirmed && <p className="mt-2 text-xs text-neutral-400">Locked until step 1 is done.</p>}
            </section>
          </>
        )}

        <ModalFooter>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={() => void submit()}
              disabled={!ready || (!canCode && !canCall)}
              loading={saving}
              data-testid="admin-change-email-submit"
            >
              Change &amp; send setup link
            </Button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
