import type { UserRole } from '../types'
import { apiRequest } from './client'

interface CreateProfilePayload {
  uid: string
  email: string
  displayName: string
  role: UserRole
}

/** Language preference — Phase 2. Matches the Figma prototype's two options;
 *  does not yet translate the rest of the app (Phase 3). */
export type Language = 'en' | 'tl'

/** Matches the Figma prototype's `NotificationSettings` shape (AppContext.tsx)
 *  — `taskOverdueTiming`/`sowAttentionTiming` are omitted because the
 *  prototype's own UI never lets the user change them (fixed "Immediately"). */
export interface NotificationSettings {
  farrowingReminders: boolean
  taskReminders: boolean
  sowAttentionAlerts: boolean
  caretakerActivity: boolean
  farrowingPrepDays: number
  taskReminderDays: number
}

export interface MyProfile {
  uid: string
  email: string | null
  displayName: string | null
  role: UserRole | null
  language: Language
  notificationSettings: NotificationSettings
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
