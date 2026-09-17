import type { UserRole } from '../types'
import { apiRequest } from './client'

interface CreateProfilePayload {
  uid: string
  email: string
  displayName: string
  role: UserRole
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
  patch: { displayName?: string; email?: string },
): Promise<{ success: boolean; displayName?: string; email?: string }> {
  return apiRequest('/api/users/me', {
    method: 'PATCH',
    body: patch,
  })
}
