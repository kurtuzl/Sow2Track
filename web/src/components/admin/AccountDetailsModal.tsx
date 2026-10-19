import { useCallback, useContext, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Ban, CircleCheck, KeyRound, LogOut, Mail, type LucideIcon } from 'lucide-react'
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
  getAdminAccount,
  recordResetLink,
  type AdminAccountDetails,
  type ConfirmMethod,
} from '../../lib/api/admin'
import { ACTION_LABEL, CONFIRM_LABEL, day, when } from './adminText'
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
}

/** One account: login facts, farms (names and sizes only), the help
 *  actions, and the team's past actions on it. */
export function AccountDetailsModal({ uid, onClose, onChanged }: Props) {
  const sendReset = useContext(AuthContext)?.sendReset
  const [account, setAccount] = useState<AdminAccountDetails | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pending, setPending] = useState<QuickAction | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [changingEmail, setChangingEmail] = useState(false)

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

            {isTeam ? (
              <p className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
                This is a Sow2Track team account. No actions here.
              </p>
            ) : (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-neutral-900">Help this person</h3>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPending('resetLink')}>
                    <KeyRound className="size-4" aria-hidden="true" />
                    Send password reset link
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setPending('signOut')}>
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out everywhere
                  </Button>
                  {account.disabled ? (
                    <Button variant="outline" size="sm" onClick={() => setPending('enable')}>
                      <CircleCheck className="size-4" aria-hidden="true" />
                      Enable account
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="!border-red-300 !text-red-700 hover:!bg-red-50"
                      onClick={() => setPending('disable')}
                    >
                      <Ban className="size-4" aria-hidden="true" />
                      Disable account
                    </Button>
                  )}
                  {account.role === 'Owner' && (
                    <Button variant="outline" size="sm" onClick={() => setChangingEmail(true)}>
                      <Mail className="size-4" aria-hidden="true" />
                      Change login email…
                    </Button>
                  )}
                </div>
                {account.role === 'Caretaker' && (
                  <p className="mt-2 text-xs text-neutral-500">
                    A caretaker who can't open their email: their farm owner removes them and invites their new email.
                  </p>
                )}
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

/** Owners only: after confirming it's really them — a call to the phone
 *  SAVED on the account, or a code to the SAVED recovery email — move the
 *  same account (farm and records stay) to an email they can open, then send
 *  a setup link there so they pick their own password. */
function ChangeEmailModal({
  account,
  onClose,
  onDone,
}: {
  account: AdminAccountDetails
  onClose: () => void
  onDone: (newEmail: string) => void
}) {
  const sendReset = useContext(AuthContext)?.sendReset
  const [confirmedBy, setConfirmedBy] = useState<ConfirmMethod | null>(null)
  const [notes, setNotes] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)

  const typed = newEmail.trim().toLowerCase()
  const mismatch = again.trim() !== '' && again.trim().toLowerCase() !== typed
  const ready = confirmedBy !== null && notes.trim() !== '' && typed !== '' && again.trim().toLowerCase() === typed
  const saved: Record<ConfirmMethod, string | null | undefined> = {
    phoneCall: account.phone,
    recoveryEmailCode: account.recoveryEmail,
  }
  const canConfirm = Boolean(account.phone || account.recoveryEmail)

  async function submit() {
    setSaving(true)
    try {
      if (!confirmedBy) return
      await adminChangeEmail(account.uid, { newEmail: typed, confirmedBy, notes: notes.trim() })
      // The setup link: the Owner sets their own password at the new email.
      try {
        await sendReset?.(typed)
      } catch {
        toast.error(`Email changed, but the setup link didn't send. Use "Send password reset link".`)
      }
      onDone(typed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change the email.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={`Change ${account.displayName}'s login email`} size="lg">
      <div className="space-y-4 p-6">
        <p className="text-sm text-neutral-600">
          Only when the Owner can't open <span className="font-medium">{account.email}</span> any more. It's the same
          account, so the farm and all its records stay.
        </p>

        {!canConfirm ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            This account has no phone or recovery email saved, so it can't be confirmed that it's really the Owner.
            Don't change the email.
          </p>
        ) : (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-neutral-700">How did you confirm it's really them?</legend>
            <p className="mb-2 text-xs text-neutral-500">
              Only use what's saved on the account — never a number or email the person gives you now.
            </p>
            <div className="space-y-1.5">
              {(Object.keys(CONFIRM_LABEL) as ConfirmMethod[]).map((m) => (
                <label
                  key={m}
                  className={`flex items-start gap-2 text-sm ${saved[m] ? 'cursor-pointer text-neutral-800' : 'text-neutral-400'}`}
                >
                  <input
                    type="radio"
                    name="confirmedBy"
                    disabled={!saved[m]}
                    checked={confirmedBy === m}
                    onChange={() => setConfirmedBy(m)}
                    className="mt-0.5 size-4 border-neutral-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    {CONFIRM_LABEL[m]}
                    <span className="block text-xs text-neutral-500">{saved[m] ?? 'Not saved on this account'}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <TextArea
          label="Notes (how you confirmed it)"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Called the saved phone at 3 PM, Owner answered and asked for the change"
        />
        <TextField
          label="New login email"
          type="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          autoComplete="off"
        />
        <TextField
          label="Type it again"
          type="email"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          autoComplete="off"
          error={mismatch ? "The two emails don't match." : undefined}
        />

        <p className="text-xs text-neutral-500">
          After: email the old login email{account.recoveryEmail ? ' and the recovery email' : ''} from the team inbox
          that the login email was changed.
        </p>

        <ModalFooter>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={!ready || !canConfirm} loading={saving}>
              Change &amp; send setup link
            </Button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
