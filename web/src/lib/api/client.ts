import { auth } from '../firebase'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:5000'

export class ApiError extends Error {
  status: number
  /** Optional machine-readable sub-reason for the error, when the backend's
   *  response body includes one (e.g. "active-elsewhere") — lets a caller
   *  distinguish between different causes of the same status code without
   *  matching on the human-readable `message` text. Undefined when the
   *  backend didn't send one. */
  reason?: string
  /** The whole response body (details next to `reason`). */
  body?: unknown

  constructor(message: string, status: number, reason?: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.reason = reason
    this.body = body
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  /** Attach the current user's Firebase ID token as a Bearer header. */
  auth?: boolean
}

/**
 * The Owner's currently-selected farm. Kept in sync by <FarmProvider>; every
 * authenticated request carries it as `X-Farm-Id` so the backend scopes data to
 * that farm. `null` until farms have loaded (the backend then falls back to the
 * owner's default/selected farm).
 */
let activeFarmId: string | null = null

export function setActiveFarmId(farmId: string | null): void {
  activeFarmId = farmId
}

export function getActiveFarmId(): string | null {
  return activeFarmId
}

/**
 * Thin wrapper around fetch for the Sow2Track backend. Keeps the ID-token
 * handling in one place so it stays compatible with the backend's
 * `verifyToken` middleware (Authorization: Bearer <idToken>).
 */
export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, auth: withAuth = true }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {}

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (withAuth) {
    const user = auth.currentUser
    if (!user) {
      throw new ApiError('You must be signed in to do that.', 401)
    }
    headers.Authorization = `Bearer ${await user.getIdToken()}`
    if (activeFarmId) {
      headers['X-Farm-Id'] = activeFarmId
    }
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(
      `Cannot reach the API at ${API_BASE_URL}. Is the backend running?`,
      0,
    )
  }

  const text = await response.text()
  const data = text ? (JSON.parse(text) as unknown) : null

  if (!response.ok) {
    const message =
      (data as { message?: string } | null)?.message ??
      `Request failed with status ${response.status}`
    const reason = (data as { reason?: string } | null)?.reason
    throw new ApiError(message, response.status, reason, data)
  }

  return data as T
}
