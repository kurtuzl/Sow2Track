import type { AdminActionKind, ConfirmMethod } from '../../lib/api/admin'

// The Admin page is the Sow2Track team's own tool, so its words are English
// only (the farm app stays bilingual).

export const ACTION_LABEL: Record<AdminActionKind, string> = {
  sendResetLink: 'Sent password reset link',
  signOutEverywhere: 'Signed out everywhere',
  disable: 'Disabled account',
  enable: 'Enabled account',
  changeLoginEmail: 'Changed login email',
  issueCode: 'Made a code',
  closeRequest: 'Closed a request',
}

export const CONFIRM_LABEL: Record<ConfirmMethod, string> = {
  phoneCall: 'Called the phone saved on the account',
  recoveryEmailCode: 'Code sent to the saved recovery email (checked by the app)',
}

/** "Today, 3:10 PM", "Oct 19, 2026, 3:10 PM", or "—". */
export function when(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (date.toDateString() === new Date().toDateString()) return `Today, ${time}`
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return `${day}, ${time}`
}

/** "Oct 19, 2026", or "—". */
export function day(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
