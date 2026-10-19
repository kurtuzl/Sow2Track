import { CircleAlert, CircleCheck } from 'lucide-react'
import type { UserRole } from '../../lib/types'

const ROLE_STYLE: Record<UserRole, string> = {
  Owner: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Caretaker: 'bg-blue-50 text-blue-700 ring-blue-200',
  Admin: 'bg-neutral-100 text-neutral-700 ring-neutral-200',
}

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${ROLE_STYLE[role]}`}>
      {role === 'Admin' ? 'Team' : role}
    </span>
  )
}

export function StatusBadge({ disabled }: { disabled: boolean }) {
  return disabled ? (
    <span className="inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
      Disabled
    </span>
  ) : (
    <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
      Active
    </span>
  )
}

/** ✓ verified / ⚠ not verified (nothing when unknown). */
export function VerifiedMark({ verified, withText = false }: { verified: boolean | null; withText?: boolean }) {
  if (verified === null) return null
  return verified ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700" title="Email verified">
      <CircleCheck className="size-3.5" aria-hidden="true" />
      {withText ? 'verified' : <span className="sr-only">Email verified</span>}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700" title="Email not verified">
      <CircleAlert className="size-3.5" aria-hidden="true" />
      {withText ? 'not verified' : <span className="sr-only">Email not verified</span>}
    </span>
  )
}
