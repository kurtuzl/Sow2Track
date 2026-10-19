import { useCallback, useEffect, useMemo, useState } from 'react'
import { LogOut, Search } from 'lucide-react'
import { BrandMark } from '../../components/BrandMark'
import { AccountDetailsModal } from '../../components/admin/AccountDetailsModal'
import { RoleBadge, StatusBadge, VerifiedMark } from '../../components/admin/AccountBadges'
import { ACTION_LABEL, CONFIRM_LABEL, when } from '../../components/admin/adminText'
import { useAuth } from '../../hooks/useAuth'
import {
  listAdminAccounts,
  listAdminActions,
  type AdminAccount,
  type AdminLogEntry,
} from '../../lib/api/admin'
import type { UserRole } from '../../lib/types'

type Tab = 'accounts' | 'log'
type RoleFilter = 'all' | UserRole
type StatusFilter = 'all' | 'active' | 'disabled' | 'notVerified'

const SELECT =
  'rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-800 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

/**
 * Sow2Track Admin — the team's account help desk (account recovery, step 3).
 * Find a person, see their login facts, and help them back in. Never farm
 * records, never passwords; every action is in the action log.
 */
export function AdminPage() {
  const { user, signOutUser } = useAuth()
  const [tab, setTab] = useState<Tab>('accounts')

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
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {tab === 'accounts' ? <AccountsView /> : <ActionLogView />}
      </main>
    </div>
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
                  {e.reason && <div>“{e.reason}”</div>}
                  {!e.details.newEmail && !e.reason && '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
