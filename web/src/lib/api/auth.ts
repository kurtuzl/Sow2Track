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
