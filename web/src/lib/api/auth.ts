import { apiRequest } from './client'

interface RegisterPayload {
  email: string
  password: string
  displayName: string
}

interface RegisterResponse {
  success: boolean
  message: string
  user: { uid: string; email: string; displayName: string | null }
}

/**
 * Creates the Firebase Auth user through the backend (POST /api/auth/register),
 * which uses the Admin SDK. The client then signs in normally to obtain a
 * session and ID token.
 */
export function registerUser(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: payload,
    auth: false,
  })
}

/** What Forgot Password should do with this email (POST /api/auth/reset-check):
 *  'ok' (send the link), 'not-registered', 'caretaker' or 'disabled'. A device
 *  may check only a few times a minute (429, code "too-many"). */
export type ResetCheckStatus = 'ok' | 'not-registered' | 'caretaker' | 'disabled'

export function checkResetEmail(email: string): Promise<{ success: boolean; status: ResetCheckStatus }> {
  return apiRequest('/api/auth/reset-check', { method: 'POST', body: { email }, auth: false })
}
