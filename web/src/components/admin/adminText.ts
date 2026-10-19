import type { AdminActionKind, IdentityCheck } from '../../lib/api/admin'

// The Admin page is the Sow2Track team's own tool, so its words are English
// only (the farm app stays bilingual).

export const ACTION_LABEL: Record<AdminActionKind, string> = {
  sendResetLink: 'Sent password reset link',
  signOutEverywhere: 'Signed out everywhere',
  disable: 'Disabled account',
  enable: 'Enabled account',
  changeLoginEmail: 'Changed login email',
}

export const CHECK_LABEL: Record<IdentityCheck, string> = {
  farmName: 'Answered the farm name correctly',
  sowCount: 'Knew roughly how many sows',
  caretakerName: 'Named one of their caretakers',
  phoneCall: 'Confirmed by a call to the phone on file',
  recoveryEmailReply: 'Confirmed by a reply from the recovery email',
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
