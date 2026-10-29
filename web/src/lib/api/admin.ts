import type { UserRole } from '../types'
import { apiRequest } from './client'

/**
 * Sow2Track Admin (account recovery, step 3) — the team's account help desk.
 * Account facts and help actions only; never farm records or passwords.
 * Every action is written to the server's action log.
 */

export interface AdminAccount {
  uid: string
  displayName: string
  email: string
  role: UserRole
  phone: string | null
  /** Owners only. */
  recoveryEmail?: string | null
  farms: string[]
  createdAt: string
  /** null: unknown. */
  emailVerified: boolean | null
  disabled: boolean
  lastSignInAt: string | null
}

export type AdminActionKind =
  | 'sendResetLink'
  | 'signOutEverywhere'
  | 'disable'
  | 'enable'
  | 'changeLoginEmail'
  | 'issueCode'
  | 'closeRequest'

export interface AdminAction {
  id: string
  action: AdminActionKind
  details: {
    oldEmail?: string
    newEmail?: string
    email?: string
    confirmedBy?: ConfirmMethod
    /** The saved phone / recovery email that was used. */
    confirmedWith?: string
    /** issueCode: the saved recovery email the code went to. */
    sentTo?: string
    /** closeRequest: who asked, and their reply email. */
    requestName?: string
    contactEmail?: string
  }
  reason: string
  createdAt: string
  adminName: string | null
}

export interface AdminLogEntry extends AdminAction {
  targetUid: string
  targetName: string | null
  targetEmail: string | null
  targetRole: UserRole | null
}

export interface AdminAccountDetails extends AdminAccount {
  /** Names and sizes only — for checking an Owner's identity answers. */
  farmDetails: {
    name: string
    sows?: number
    caretakers?: number
    caretakerNames?: string[]
    ownerName?: string | null
  }[]
  actions: AdminAction[]
  /** Owners: other accounts that log in with this recovery email, or saved
   *  the same phone — whoever answers there might not be the Owner. */
  sharedWith?: {
    recoveryEmail: AdminSharer[]
    phone: AdminSharer[]
  }
}

export interface AdminSharer {
  name: string | null
  role: string
}

/** How the team confirms an Owner is really them: something only the
 *  Owner has, SAVED on the account (farm questions don't count — a
 *  caretaker knows those too). */
export type ConfirmMethod = 'phoneCall' | 'recoveryEmailCode'

export async function listAdminAccounts(q: string): Promise<AdminAccount[]> {
  const res = await apiRequest<{ accounts: AdminAccount[] }>(
    `/api/admin/accounts?q=${encodeURIComponent(q)}`,
  )
  return res.accounts
}

export async function getAdminAccount(uid: string): Promise<AdminAccountDetails> {
  const res = await apiRequest<{ account: AdminAccountDetails }>(
    `/api/admin/accounts/${encodeURIComponent(uid)}`,
  )
  return res.account
}

const post = (uid: string, path: string, body: unknown = {}) =>
  apiRequest(`/api/admin/accounts/${encodeURIComponent(uid)}/${path}`, { method: 'POST', body })

/** Records a reset link the page just sent (Firebase sends the email). */
export const recordResetLink = (uid: string, reason: string) => post(uid, 'reset-link', { reason })
export const adminSignOut = (uid: string, reason: string) => post(uid, 'sign-out', { reason })
export const adminDisable = (uid: string, reason: string) => post(uid, 'disable', { reason })
export const adminEnable = (uid: string, reason: string) => post(uid, 'enable', { reason })
export const adminChangeEmail = (
  uid: string,
  body: { newEmail: string; confirmedBy: ConfirmMethod; notes: string; requestId?: string },
) => post(uid, 'change-email', body)

/** A one-time code for an Owner: the team emails it by hand to the saved
 *  recovery email; the Owner sends it back; the app checks it. */
export async function issueAdminCode(uid: string): Promise<{ code: string; sentTo: string; expiresAt: string }> {
  return apiRequest(`/api/admin/accounts/${encodeURIComponent(uid)}/code`, { method: 'POST', body: {} })
}
export const checkAdminCode = (uid: string, code: string) => post(uid, 'code/check', { code })

/** "Request help from the team" — sent from the login page. */
export interface HelpRequest {
  id: string
  name: string
  farmName: string
  oldEmail: string | null
  contactEmail: string
  message: string
  status: 'pending' | 'done'
  createdAt: string
  doneAt: string | null
  doneByName: string | null
  doneNote: string
  /** The Owner account it most likely is (email used, farm name, or name). */
  likely: {
    uid: string
    displayName: string
    email: string
    farms: string[]
    phoneSaved: boolean
    recoveryEmailSaved: boolean
  } | null
}

export async function listHelpRequests(
  status: 'pending' | 'done',
): Promise<{ requests: HelpRequest[]; pendingCount: number }> {
  return apiRequest(`/api/admin/requests?status=${status}`)
}
export const closeHelpRequest = (id: string, note: string, targetUid?: string) =>
  apiRequest(`/api/admin/requests/${encodeURIComponent(id)}/close`, { method: 'POST', body: { note, targetUid } })

/** Login page: no login (the person can't get in). */
export const sendHelpRequest = (body: {
  name: string
  farmName: string
  oldEmail: string
  contactEmail: string
  message: string
}) => apiRequest('/api/help-requests', { method: 'POST', body, auth: false })

export async function listAdminActions(): Promise<AdminLogEntry[]> {
  const res = await apiRequest<{ actions: AdminLogEntry[] }>('/api/admin/actions')
  return res.actions
}
