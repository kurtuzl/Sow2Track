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
