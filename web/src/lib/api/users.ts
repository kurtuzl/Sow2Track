import type { UserRole } from '../types'
import { apiRequest } from './client'

interface CreateProfilePayload {
  uid: string
  email: string
  displayName: string
  role: UserRole
  /** Owner sign-up: the name of their first farm (else "Main Farm"). */
  farmName?: string
}

/** Language preference — Phase 2. Matches the Figma prototype's two options;
 *  does not yet translate the rest of the app (Phase 3). */
export type Language = 'en' | 'tl'

/** Matches the Figma prototype's `NotificationSettings` shape (AppContext.tsx)
 *  — `taskOverdueTiming`/`sowAttentionTiming` are omitted because the
 *  prototype's own UI never lets the user change them (fixed "Immediately").
 *
 *  `taskReminderDays` is frozen/legacy (Phase 2) — no longer read by current
 *  Task Reminder logic, kept only so old stored values aren't destroyed.
 *  Task Reminder timing is `taskReminderMinutes` (Phase 4G): one of
 *  0/15/30/60/120, defaulting to 15 ("15 minutes before") for any account
 *  that has never saved this field. Requirement 20 removed the old "1 day
 *  before" (1440) option — the backend normalizes a stored 1440 back to 15
 *  on read, so no client-side handling of that value is needed here. */
export interface NotificationSettings {
  farrowingReminders: boolean
  taskReminders: boolean
  sowAttentionAlerts: boolean
  caretakerActivity: boolean
  /** Day 18 / Day 38 heat check reminders (on unless turned off). */
  heatCheckReminders?: boolean
  /** The hour (0–23, Philippine time) they go out; default 6. */
  heatCheckReminderHour?: number
  farrowingPrepDays: number
  taskReminderDays: number
  taskReminderMinutes: number
}

export interface MyProfile {
  uid: string
  email: string | null
  displayName: string | null
  role: UserRole | null
  language: Language
  /** Optional, contact only (never a login). */
  phone?: string | null
  /** Owners only, optional: used only to confirm it's them if locked out. */
  recoveryEmail?: string | null
  /** The guided tour: when it was first finished/skipped; null = show it once by itself. */
  tourSeen?: { web: string | null; phone: string | null }
  notificationSettings: NotificationSettings
}

/** The guided tour was finished or skipped here: don't show it by itself again. */
export function markTourSeen(platform: 'web' | 'phone'): Promise<{ success: boolean }> {
  return apiRequest('/api/users/me/tour-seen', { method: 'POST', body: { platform } })
}

/** GET /api/users/me — the caller's own profile, including Phase 2
 *  Preferences (`language`/`notificationSettings`), which live only in
 *  Firestore (not Firebase Auth), so this is the only way to read them. */
export function getMyProfile(): Promise<{ success: boolean; user: MyProfile }> {
  return apiRequest('/api/users/me')
}

/**
 * Creates the Firestore profile document via the backend
 * (POST /api/users/profile). Called right after sign-up so the backend's
 * role middleware can resolve the user.
 */
export function createUserProfile(payload: CreateProfilePayload): Promise<{ success: boolean; message: string }> {
  return apiRequest('/api/users/profile', {
    method: 'POST',
    body: payload,
  })
}

/**
 * Persists the Firestore side of a profile change (PATCH /api/users/me).
 * `displayName` — call alongside the Firebase Auth `updateProfile` call so
 * both stay in sync (see `AuthProvider.updateDisplayName`).
 * `email` — Firestore's copy of the email is denormalised; Firebase Auth is
 * the actual source of truth. `verifyBeforeUpdateEmail` doesn't change the
 * Auth email until the user clicks the verification link in their inbox, so
 * this is called opportunistically on every load/login (see
 * `AuthProvider`'s `onAuthStateChanged` handler) rather than right when the
 * change is requested.
 */
export function updateMyProfile(
  patch: {
    displayName?: string
    email?: string
    language?: Language
    notificationSettings?: NotificationSettings
    /** "" clears it. */
    phone?: string
    recoveryEmail?: string
  },
): Promise<{
  success: boolean
  displayName?: string
  email?: string
  language?: Language
  notificationSettings?: NotificationSettings
}> {
  return apiRequest('/api/users/me', {
    method: 'PATCH',
    body: patch,
  })
}

/** What deleting this account removes (Settings → Delete account). */
export interface DeletePreviewFarm {
  id: string
  name: string
  // Owner: what each of their farms holds.
  sows?: number
  boars?: number
  breedings?: number
  healthChecks?: number
  tasks?: number
  caretakers?: number
  // Caretaker: the farm they're on, and what goes back to its Owner.
  farmName?: string
  status?: string
  openTasks?: number
  farrowings?: number
}

export function getDeletePreview(): Promise<{
  success: boolean
  role: 'Owner' | 'Caretaker'
  farms: DeletePreviewFarm[]
}> {
  return apiRequest('/api/users/me/delete-preview')
}

/** Deletes this account — the password must have been entered just now. */
export function deleteMyAccount(): Promise<{ success: boolean }> {
  return apiRequest('/api/users/me', { method: 'DELETE' })
}
