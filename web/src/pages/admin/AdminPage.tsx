import { useCallback, useEffect, useMemo, useState } from 'react'
import { Inbox, LogOut, Search } from 'lucide-react'
import { toast } from 'sonner'
import { BrandMark } from '../../components/BrandMark'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TextArea } from '../../components/ui/TextArea'
import { AccountDetailsModal } from '../../components/admin/AccountDetailsModal'
import { RoleBadge, StatusBadge, VerifiedMark } from '../../components/admin/AccountBadges'
import { ACTION_LABEL, CONFIRM_LABEL, when } from '../../components/admin/adminText'
import { useAuth } from '../../hooks/useAuth'
import {
  closeHelpRequest,
  listAdminAccounts,
  listAdminActions,
  listHelpRequests,
  type AdminAccount,
  type AdminLogEntry,
  type HelpRequest,
} from '../../lib/api/admin'
import type { UserRole } from '../../lib/types'

type Tab = 'requests' | 'accounts' | 'log'
type RoleFilter = 'all' | UserRole
type StatusFilter = 'all' | 'active' | 'disabled' | 'notVerified'

const SELECT =
  'rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-800 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

/**
 * Sow2Track Admin — the team's account help desk (account recovery, step 3).
 * Starts from Requests (sent from the login page): find the person, confirm
 * it's them with a code the app checks, and help them back in. Never farm
 * records, never passwords; every action is in the action log.
 */
export function AdminPage() {
  const { user, signOutUser } = useAuth()
  const [tab, setTab] = useState<Tab>('requests')
  // The red count on Requests.
  const [pendingCount, setPendingCount] = useState(0)

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BrandMark size={36} rounded="xl" subtitle="Admin · account help" />
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-neutral-600 sm:inline">{user?.displayName ?? user?.email}</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-4 sm:px-6" aria-label="Admin">
          {(
            [
              ['requests', 'Requests'],
              ['accounts', 'Accounts'],
              ['log', 'Action log'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-current={tab === key ? 'page' : undefined}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === key
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              {label}
              {key === 'requests' && pendingCount > 0 && (
                <span data-testid="admin-requests-count" className="ml-1.5 rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {tab === 'requests' ? (
          <RequestsView onCount={setPendingCount} />
        ) : tab === 'accounts' ? (
          <AccountsView />
        ) : (
          <ActionLogView />
        )}
      </main>
    </div>
  )
}

/** "Request help from the team" — sent from the login page. Newest first,
 *  each with the Owner account it most likely is. */
function RequestsView({ onCount }: { onCount: (n: number) => void }) {
  const [status, setStatus] = useState<'pending' | 'done'>('pending')
  const [requests, setRequests] = useState<HelpRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [opened, setOpened] = useState<HelpRequest | null>(null)
  const [closing, setClosing] = useState<HelpRequest | null>(null)
  const [closeNote, setCloseNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    listHelpRequests(status)
      .then((r) => {
        if (!alive) return
        setRequests(r.requests)
        onCount(r.pendingCount)
        setError(null)
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load requests.')
      })
    return () => {
      alive = false
    }
  }, [status, reloadTick, onCount])

  const reload = useCallback(() => setReloadTick((n) => n + 1), [])

  async function close() {
    if (!closing) return
    setBusy(true)
    try {
      await closeHelpRequest(closing.id, closeNote, closing.likely?.uid)
      toast.success('Request closed.')
      setClosing(null)
      setCloseNote('')
      reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not close the request.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Requests</h1>
          <p className="mt-1 text-sm text-neutral-500">People who can't get in. Confirm it's them, then help.</p>
        </div>
        <div className="inline-flex rounded-lg bg-neutral-200/60 p-0.5 text-[13px] font-semibold" role="radiogroup" aria-label="Show">
          {(
            [
              ['pending', 'Pending'],
              ['done', 'Done'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={status === key}
              onClick={() => {
                setRequests(null)
                setStatus(key)
              }}
              className={`rounded-md px-3 py-1 ${status === key ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {requests === null && !error && <p className="text-sm text-neutral-500">Loading…</p>}
      {requests !== null && requests.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-neutral-300 bg-white px-4 py-10 text-center">
          <Inbox className="size-6 text-neutral-400" aria-hidden="true" />
          <p className="text-sm text-neutral-500">
            {status === 'pending' ? 'No one is waiting for help.' : 'No requests done yet.'}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {requests?.map((r) => (
          <article
            key={r.id}
            data-testid="admin-request"
            className="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-4"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-neutral-900">{r.name}</p>
              <p className="mt-0.5 text-sm text-neutral-600">
                {r.message ? `“${r.message}” · ` : ''}
                {r.farmName || 'No farm name'} · {when(r.createdAt)}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                Reply to: {r.contactEmail}
                {r.oldEmail && <> · Used before: {r.oldEmail}</>}
              </p>
              {r.status === 'done' && (
                <p className="mt-1 text-xs text-emerald-700">
                  Done {when(r.doneAt)} · {r.doneByName ?? 'Team'}
                  {r.doneNote && <> · “{r.doneNote}”</>}
                </p>
              )}
            </div>
            <div
              className={`max-w-xs rounded-xl px-3 py-2 text-[12.5px] ${
                !r.likely
                  ? 'bg-neutral-50 text-neutral-600'
                  : r.likely.phoneSaved || r.likely.recoveryEmailSaved
                    ? 'bg-emerald-50 text-neutral-800'
                    : 'bg-red-50 text-red-800'
              }`}
            >
              <p className="text-[10.5px] font-bold uppercase tracking-wider">Likely account</p>
              {r.likely ? (
                <>
                  <p>
                    {r.likely.displayName} · {r.likely.email}
                  </p>
                  <p className="text-neutral-500">
                    {r.likely.farms.join(', ') || '—'} ·{' '}
                    {r.likely.recoveryEmailSaved
                      ? 'recovery email saved'
                      : r.likely.phoneSaved
                        ? 'phone saved (no recovery email)'
                        : 'no phone, no recovery email saved'}
                  </p>
                </>
              ) : (
                <p>None found — search in Accounts.</p>
              )}
            </div>
            {r.status === 'pending' && (
              <div className="flex gap-2">
                {r.likely && (
                  <Button size="sm" onClick={() => setOpened(r)} data-testid="admin-request-open">
                    Open
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => setClosing(r)}>
                  Close…
                </Button>
              </div>
            )}
          </article>
        ))}
      </div>

      {opened?.likely && (
        <AccountDetailsModal
          uid={opened.likely.uid}
          request={opened}
          onClose={() => {
            setOpened(null)
            reload()
          }}
          onChanged={reload}
        />
      )}

      {closing && (
        <ConfirmDialog
          icon={Inbox}
          tone="emerald"
          title="Close this request?"
          message={`For when it's solved another way, or it isn't really ${closing.name}. It moves to Done.`}
          confirmLabel="Close request"
          cancelLabel="Cancel"
          busy={busy}
          confirmDisabled={!closeNote.trim()}
          onConfirm={() => void close()}
          onCancel={() => {
            setClosing(null)
            setCloseNote('')
          }}
        >
          <TextArea
            label="How was it solved? (saved in the action log)"
            rows={2}
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            placeholder="e.g. The reset email was in Spam — they're in now."
            className="mt-3 text-left"
          />
        </ConfirmDialog>
      )}
    </section>
  )
}

function AccountsView() {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<RoleFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openUid, setOpenUid] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let alive = true
    const timer = window.setTimeout(() => {
      listAdminAccounts(query.trim())
        .then((list) => {
          if (!alive) return
          setAccounts(list)
          setError(null)
        })
        .catch((e: unknown) => {
          if (alive) setError(e instanceof Error ? e.message : 'Could not load accounts.')
        })
    }, 300)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [query, reloadTick])

  const reload = useCallback(() => setReloadTick((n) => n + 1), [])

  const shown = useMemo(
    () =>
      (accounts ?? []).filter(
        (a) =>
          (role === 'all' || a.role === role) &&
          (status === 'all' ||
            (status === 'active' && !a.disabled) ||
            (status === 'disabled' && a.disabled) ||
            (status === 'notVerified' && a.emailVerified === false)),
      ),
    [accounts, role, status],
  )

  return (
    <section>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-neutral-900">Accounts</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Find the person, check it's really them, then help them back in. Farm records and passwords are never shown.
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone or farm…"
            className="block w-full rounded-xl border border-neutral-300 bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </label>
        <div className="flex gap-2">
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as RoleFilter)} className={SELECT}>
            <option value="all">All roles</option>
            <option value="Owner">Owners</option>
            <option value="Caretaker">Caretakers</option>
            <option value="Admin">Team</option>
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={SELECT}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="notVerified">Email not verified</option>
          </select>
        </div>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Login email</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Farm</th>
              <th className="px-4 py-3 font-medium">Last sign-in</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {accounts === null && !error && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {accounts !== null && shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-500">
                  No accounts match.
                </td>
              </tr>
            )}
            {shown.map((a) => (
              <tr
                key={a.uid}
                onClick={() => setOpenUid(a.uid)}
                className="cursor-pointer hover:bg-emerald-50/50"
                data-testid="admin-account-row"
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenUid(a.uid)
                    }}
                    className="font-medium text-neutral-900 hover:text-emerald-700 hover:underline"
                  >
                    {a.displayName}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <RoleBadge role={a.role} />
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 text-neutral-700">
                    <span className="max-w-[220px] truncate" title={a.email}>
                      {a.email}
                    </span>
                    <VerifiedMark verified={a.emailVerified} />
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-700">{a.phone ?? '—'}</td>
                <td className="px-4 py-3 text-neutral-700">
                  <span className="block max-w-[160px] truncate" title={a.farms.join(', ')}>
                    {a.farms.length ? a.farms.join(', ') : '—'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-neutral-600">{when(a.lastSignInAt)}</td>
                <td className="px-4 py-3">
                  <StatusBadge disabled={a.disabled} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {openUid && <AccountDetailsModal uid={openUid} onClose={() => setOpenUid(null)} onChanged={reload} />}
    </section>
  )
}

function ActionLogView() {
  const [entries, setEntries] = useState<AdminLogEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listAdminActions()
      .then((list) => {
        if (alive) setEntries(list)
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load the action log.')
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <section>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-neutral-900">Action log</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Every team action: who, what, when and why. It can't be edited or deleted.
        </p>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Team member</th>
              <th className="px-4 py-3 font-medium">Account</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {entries === null && !error && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {entries !== null && entries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                  No actions yet.
                </td>
              </tr>
            )}
            {entries?.map((e) => (
              <tr key={e.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 text-neutral-600">{when(e.createdAt)}</td>
                <td className="px-4 py-3 text-neutral-700">{e.adminName ?? '—'}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-neutral-900">{e.targetName ?? 'Removed account'}</div>
                  {e.targetEmail && <div className="text-xs text-neutral-500">{e.targetEmail}</div>}
                </td>
                <td className="px-4 py-3 font-medium text-neutral-900">{ACTION_LABEL[e.action]}</td>
                <td className="px-4 py-3 text-xs text-neutral-600">
                  {e.details.newEmail && (
                    <div className="break-all">
                      {e.details.oldEmail} → {e.details.newEmail}
                    </div>
                  )}
                  {e.details.confirmedBy && (
                    <div>
                      Confirmed: {CONFIRM_LABEL[e.details.confirmedBy]}
                      {e.details.confirmedWith && ` (${e.details.confirmedWith})`}
                    </div>
                  )}
                  {e.details.sentTo && <div>Code for {e.details.sentTo}</div>}
                  {e.details.requestName && (
                    <div>
                      Request from {e.details.requestName}
                      {e.details.contactEmail && ` (${e.details.contactEmail})`}
                    </div>
                  )}
                  {e.reason && <div>“{e.reason}”</div>}
                  {!e.details.newEmail && !e.details.sentTo && !e.details.requestName && !e.reason && '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
